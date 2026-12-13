import { RulesService } from "./rules.service";
import { compareRegimes } from "../engine/tax/compare";
import { AgeGroup, ComparisonResult, ResidentialStatus, TaxInput } from "../engine/tax/types";
import { NotFoundException } from "../utils/app-error";

export interface OptimizeTaxInput {
  taxYear?: string;
  ageGroup?: AgeGroup;
  residentialStatus?: ResidentialStatus;
  salaryIncome: number;
  otherIncome?: number;
  sec80C?: number;
  sec80CCD1B?: number;
  sec80CCD2?: number;
  sec80D_selfFamily?: number;
  sec80D_parents?: number;
  parentsAreSenior?: boolean;
  homeLoanInterest?: number;
  hraExemption?: number; // direct HRA amount for quick what-if simulation
  hraBasicSalary?: number;
  hraReceived?: number;
  hraRentPaid?: number;
  hraIsMetro?: boolean;
  sec80E?: number;
  sec80G?: number;
  sec80TTA_TTB?: number;
  tdsPaid?: number;
  advanceTaxPaid?: number;
}

export interface OptimizerRecommendation {
  id: string;
  title: string;
  category: "Tax Deduction" | "Tax Exemption" | "General Financial Suggestion";
  appliesInNewRegime: boolean;
  reason: string;
  currentFinancialSituation: string;
  suggestedAction: string;
  eligibilityConditions: string;
  applicableLimit: string;
  currentValue: number;
  suggestedValue: number;
  additionalContribution: number;
  estimatedTaxImpact: number;
  assumptions: string[];
  reference: string;
}

export interface ScenarioSimulationRow {
  id: string;
  label: string;
  description: string;
  newRegimeTax: number;
  oldRegimeTax: number;
  bestRegime: "new" | "old" | "same";
  bestTax: number;
  savingsVsBaseline: number;
}

export class TaxOptimizerService {
  private static normalizeTaxInput(input: OptimizeTaxInput): TaxInput {
    const deductions: TaxInput["deductions"] = {
      sec80C: Math.max(0, Number(input.sec80C) || 0),
      sec80CCD1B: Math.max(0, Number(input.sec80CCD1B) || 0),
      sec80CCD2: Math.max(0, Number(input.sec80CCD2) || 0),
      sec80D_selfFamily: Math.max(0, Number(input.sec80D_selfFamily) || 0),
      sec80D_parents: Math.max(0, Number(input.sec80D_parents) || 0),
      parentsAreSenior: Boolean(input.parentsAreSenior),
      homeLoanInterest: Math.max(0, Number(input.homeLoanInterest) || 0),
      sec80E: Math.max(0, Number(input.sec80E) || 0),
      sec80G: Math.max(0, Number(input.sec80G) || 0),
      sec80TTA_TTB: Math.max(0, Number(input.sec80TTA_TTB) || 0),
    };

    const hraDirect = Math.max(0, Number(input.hraExemption) || 0);
    if (input.hraRentPaid && input.hraBasicSalary) {
      deductions.hra = {
        basicSalary: Math.max(0, Number(input.hraBasicSalary) || 0),
        hraReceived: Math.max(0, Number(input.hraReceived) || hraDirect),
        rentPaid: Math.max(0, Number(input.hraRentPaid) || 0),
        isMetro: input.hraIsMetro !== false,
      };
    } else if (hraDirect > 0) {
      // Represent known HRA exemption accurately for Old Regime simulation
      deductions.hra = {
        basicSalary: Math.max(hraDirect * 2, input.salaryIncome * 0.4),
        hraReceived: hraDirect,
        rentPaid: hraDirect + Math.round(Math.max(hraDirect * 2, input.salaryIncome * 0.4) * 0.1),
        isMetro: true,
      };
    }

    return {
      taxYear: input.taxYear || "2026-27",
      ageGroup: input.ageGroup || "below60",
      residentialStatus: input.residentialStatus || "resident",
      salaryIncome: Math.max(0, Number(input.salaryIncome) || 0),
      otherIncome: Math.max(0, Number(input.otherIncome) || 0),
      tdsPaid: Math.max(0, Number(input.tdsPaid) || 0),
      advanceTaxPaid: Math.max(0, Number(input.advanceTaxPaid) || 0),
      deductions,
    };
  }

  public static async simulateOptimization(input: OptimizeTaxInput) {
    const taxYear = input.taxYear || "2026-27";
    const rules = await RulesService.getRulesForYear(taxYear);
    if (!rules) {
      throw new NotFoundException(`Rules not found for FY ${taxYear}`, "TAX_YEAR_NOT_FOUND");
    }

    const baseInput = this.normalizeTaxInput({ ...input, taxYear: rules.taxYear });
    const baseline: ComparisonResult = compareRegimes(baseInput, rules);
    const baselineBestTax = Math.min(baseline.newRegime.totalTax, baseline.oldRegime.totalTax);

    const limits = rules.oldRegime.deductionLimits;
    const isSenior = baseInput.ageGroup === "senior" || baseInput.ageGroup === "superSenior";
    const self80DCap = isSenior ? limits.sec80D_selfFamily.senior : limits.sec80D_selfFamily.normal;
    const parents80DCap = baseInput.deductions?.parentsAreSenior
      ? limits.sec80D_parents.senior
      : limits.sec80D_parents.normal;

    const recommendations: OptimizerRecommendation[] = [];
    const scenarios: ScenarioSimulationRow[] = [
      {
        id: "baseline",
        label: "Current Profile (Baseline)",
        description: "Tax outcome using your currently entered income and deductions.",
        newRegimeTax: baseline.newRegime.totalTax,
        oldRegimeTax: baseline.oldRegime.totalTax,
        bestRegime: baseline.recommended,
        bestTax: baselineBestTax,
        savingsVsBaseline: 0,
      },
    ];

    // 1. Employer NPS 80CCD(2) — Eligible under BOTH New (up to 14%) and Old (up to 10%)
    const current80CCD2 = baseInput.deductions?.sec80CCD2 || 0;
    const max80CCD2New =
      baseInput.salaryIncome > 0
        ? Math.round((baseInput.salaryIncome * (rules.newRegime.employerNpsPercentCap ?? 14)) / 100)
        : 0;
    if (baseInput.salaryIncome > 0 && current80CCD2 < max80CCD2New) {
      // Simulate conservative realistic employer contribution (up to 10% of salary / 50% of basic)
      const target80CCD2 = Math.min(max80CCD2New, Math.max(current80CCD2, Math.round(baseInput.salaryIncome * 0.05)));
      if (target80CCD2 > current80CCD2) {
        const simInput: TaxInput = {
          ...baseInput,
          deductions: { ...baseInput.deductions, sec80CCD2: target80CCD2 },
        };
        const simRes = compareRegimes(simInput, rules);
        const simBest = Math.min(simRes.newRegime.totalTax, simRes.oldRegime.totalTax);
        const impact = Math.max(0, baselineBestTax - simBest);
        scenarios.push({
          id: "employer-nps",
          label: "Structured Employer NPS (5% Salary u/s 80CCD(2))",
          description: "Employer contributes 5% of salary directly into Tier-I NPS.",
          newRegimeTax: simRes.newRegime.totalTax,
          oldRegimeTax: simRes.oldRegime.totalTax,
          bestRegime: simRes.recommended,
          bestTax: simBest,
          savingsVsBaseline: impact,
        });
        if (impact > 0) {
          recommendations.push({
            id: "rec-80ccd2",
            title: "Structure Salary with Employer NPS — Section 80CCD(2)",
            category: "Tax Deduction",
            appliesInNewRegime: true,
            reason:
              "Unlike Section 80C or 80D, employer contributions to NPS u/s 80CCD(2) are deductible under the New Tax Regime as well as the Old Tax Regime.",
            currentFinancialSituation: `Currently claiming ₹${current80CCD2.toLocaleString("en-IN")} u/s 80CCD(2) on ₹${baseInput.salaryIncome.toLocaleString("en-IN")} salary.`,
            suggestedAction: `If your employer offers corporate NPS restructuring, routing ₹${target80CCD2.toLocaleString("en-IN")} reduces taxable salary under both regimes.`,
            eligibilityConditions:
              "Requires corporate NPS arrangement through employer; only salaried employees qualify.",
            applicableLimit: `Up to ${rules.newRegime.employerNpsPercentCap ?? 14}% of (Basic + DA) under New Regime; ${rules.oldRegime.employerNpsPercentCap ?? 10}% under Old Regime.`,
            currentValue: current80CCD2,
            suggestedValue: target80CCD2,
            additionalContribution: target80CCD2 - current80CCD2,
            estimatedTaxImpact: impact,
            assumptions: [
              `Simulated 5% of gross salary (₹${target80CCD2.toLocaleString("en-IN")}) stays within basic-linked statutory cap.`,
              "NPS Tier-I withdrawals are restricted until retirement / age 60.",
            ],
            reference: "Section 80CCD(2) of the Income-tax Act",
          });
        }
      }
    }

    // 2. Section 80C remaining headroom (Old Regime comparison)
    const current80C = baseInput.deductions?.sec80C || 0;
    if (current80C < limits.sec80C) {
      const simInput: TaxInput = {
        ...baseInput,
        deductions: { ...baseInput.deductions, sec80C: limits.sec80C },
      };
      const simRes = compareRegimes(simInput, rules);
      const oldReduction = Math.max(0, baseline.oldRegime.totalTax - simRes.oldRegime.totalTax);
      const bestImpact = Math.max(
        0,
        baselineBestTax - Math.min(simRes.newRegime.totalTax, simRes.oldRegime.totalTax)
      );
      scenarios.push({
        id: "max-80c",
        label: "Full Section 80C Utilization (₹1.50L)",
        description: "Increases Section 80C deduction to statutory ₹1,50,000 cap (Old Regime).",
        newRegimeTax: simRes.newRegime.totalTax,
        oldRegimeTax: simRes.oldRegime.totalTax,
        bestRegime: simRes.recommended,
        bestTax: Math.min(simRes.newRegime.totalTax, simRes.oldRegime.totalTax),
        savingsVsBaseline: bestImpact,
      });

      if (oldReduction > 0) {
        recommendations.push({
          id: "rec-80c",
          title: "Claim Remaining Section 80C Limit (ELSS / PPF / EPF / Term Life)",
          category: "Tax Deduction",
          appliesInNewRegime: false,
          reason: `You have ₹${(limits.sec80C - current80C).toLocaleString("en-IN")} unused headroom under Section 80C (Old Regime).`,
          currentFinancialSituation: `Section 80C claimed: ₹${current80C.toLocaleString("en-IN")} out of ₹${limits.sec80C.toLocaleString("en-IN")}.`,
          suggestedAction: `Only if opting for Old Regime and matching your liquidity horizon, eligible payments up to ₹${limits.sec80C.toLocaleString("en-IN")} reduce Old Regime tax by ₹${oldReduction.toLocaleString("en-IN")}.`,
          eligibilityConditions:
            "Available strictly under the Old Tax Regime. Existing EPF, tuition fees, and housing principal count toward the ₹1.5L cap.",
          applicableLimit: `₹${limits.sec80C.toLocaleString("en-IN")} combined limit across 80C / 80CCC / 80CCD(1).`,
          currentValue: current80C,
          suggestedValue: limits.sec80C,
          additionalContribution: limits.sec80C - current80C,
          estimatedTaxImpact: bestImpact > 0 ? bestImpact : oldReduction,
          assumptions: [
            bestImpact === 0
              ? `Old Regime tax drops by ₹${oldReduction.toLocaleString("en-IN")}, though New Regime may still remain lower without other deductions.`
              : `Switching to / remaining in Old Regime saves ₹${bestImpact.toLocaleString("en-IN")} overall.`,
            "Only contribute if you actually have qualifying expenditure or emergency liquidity.",
          ],
          reference: "Section 80C & Section 80CCE of the Income-tax Act",
        });
      }
    }

    // 3. Section 80CCD(1B) Voluntary NPS (Old Regime)
    const current80CCD1B = baseInput.deductions?.sec80CCD1B || 0;
    if (current80CCD1B < limits.sec80CCD1B) {
      const simInput: TaxInput = {
        ...baseInput,
        deductions: { ...baseInput.deductions, sec80CCD1B: limits.sec80CCD1B },
      };
      const simRes = compareRegimes(simInput, rules);
      const oldReduction = Math.max(0, baseline.oldRegime.totalTax - simRes.oldRegime.totalTax);
      const bestImpact = Math.max(
        0,
        baselineBestTax - Math.min(simRes.newRegime.totalTax, simRes.oldRegime.totalTax)
      );
      if (oldReduction > 0) {
        recommendations.push({
          id: "rec-80ccd1b",
          title: "Voluntary NPS Contribution — Section 80CCD(1B)",
          category: "Tax Deduction",
          appliesInNewRegime: false,
          reason:
            "Section 80CCD(1B) allows an extra ₹50,000 deduction over and above the ₹1,50,000 Section 80C cap under the Old Regime.",
          currentFinancialSituation: `Claiming ₹${current80CCD1B.toLocaleString("en-IN")} out of ₹${limits.sec80CCD1B.toLocaleString("en-IN")}.`,
          suggestedAction: `Adding ₹${(limits.sec80CCD1B - current80CCD1B).toLocaleString("en-IN")} reduces Old Regime tax by ₹${oldReduction.toLocaleString("en-IN")}.`,
          eligibilityConditions: "Available under Old Tax Regime for individual NPS Tier-I contributions.",
          applicableLimit: `₹${limits.sec80CCD1B.toLocaleString("en-IN")} per financial year.`,
          currentValue: current80CCD1B,
          suggestedValue: limits.sec80CCD1B,
          additionalContribution: limits.sec80CCD1B - current80CCD1B,
          estimatedTaxImpact: bestImpact > 0 ? bestImpact : oldReduction,
          assumptions: [
            bestImpact === 0
              ? `Reduces Old Regime liability by ₹${oldReduction.toLocaleString("en-IN")}; evaluate alongside New Regime total tax.`
              : `Reduces overall optimal tax by ₹${bestImpact.toLocaleString("en-IN")}.`,
          ],
          reference: "Section 80CCD(1B) of the Income-tax Act",
        });
      }
    }

    // 4. Section 80D Health Insurance (Self + Parents, Old Regime)
    const currentSelf80D = baseInput.deductions?.sec80D_selfFamily || 0;
    const currentParents80D = baseInput.deductions?.sec80D_parents || 0;
    if (currentSelf80D < self80DCap || currentParents80D < parents80DCap) {
      const simInput: TaxInput = {
        ...baseInput,
        deductions: {
          ...baseInput.deductions,
          sec80D_selfFamily: self80DCap,
          sec80D_parents: parents80DCap,
        },
      };
      const simRes = compareRegimes(simInput, rules);
      const oldReduction = Math.max(0, baseline.oldRegime.totalTax - simRes.oldRegime.totalTax);
      const bestImpact = Math.max(
        0,
        baselineBestTax - Math.min(simRes.newRegime.totalTax, simRes.oldRegime.totalTax)
      );
      if (oldReduction > 0) {
        recommendations.push({
          id: "rec-80d",
          title: "Claim Health Insurance & Preventive Check-up — Section 80D",
          category: "Tax Deduction",
          appliesInNewRegime: false,
          reason:
            "Medical insurance premiums paid via non-cash modes (including ₹5,000 preventive check-up) qualify under Section 80D.",
          currentFinancialSituation: `Self/Family: ₹${currentSelf80D.toLocaleString("en-IN")}/${self80DCap.toLocaleString("en-IN")}; Parents: ₹${currentParents80D.toLocaleString("en-IN")}/${parents80DCap.toLocaleString("en-IN")}.`,
          suggestedAction: `Ensure existing family and parent health insurance policies are declared up to ₹${(self80DCap + parents80DCap).toLocaleString("en-IN")} total (Old Regime impact: ₹${oldReduction.toLocaleString("en-IN")}).`,
          eligibilityConditions:
            "Available under Old Tax Regime; policy premiums must be paid via non-cash modes.",
          applicableLimit: `₹${self80DCap.toLocaleString("en-IN")} self + ₹${parents80DCap.toLocaleString("en-IN")} parents.`,
          currentValue: currentSelf80D + currentParents80D,
          suggestedValue: self80DCap + parents80DCap,
          additionalContribution: self80DCap + parents80DCap - (currentSelf80D + currentParents80D),
          estimatedTaxImpact: bestImpact > 0 ? bestImpact : oldReduction,
          assumptions: [
            "Health cover should match medical risk needs, not merely tax reduction.",
          ],
          reference: "Section 80D of the Income-tax Act",
        });
      }
    }

    // 5. Combined Maximum Legal Optimization Scenario
    const combinedInput: TaxInput = {
      ...baseInput,
      deductions: {
        ...baseInput.deductions,
        sec80C: Math.max(current80C, limits.sec80C),
        sec80CCD1B: Math.max(current80CCD1B, limits.sec80CCD1B),
        sec80CCD2:
          baseInput.salaryIncome > 0
            ? Math.max(current80CCD2, Math.round(baseInput.salaryIncome * 0.05))
            : current80CCD2,
        sec80D_selfFamily: Math.max(currentSelf80D, self80DCap),
        sec80D_parents: Math.max(currentParents80D, parents80DCap),
      },
    };
    const optimized = compareRegimes(combinedInput, rules);
    const optimizedBestTax = Math.min(optimized.newRegime.totalTax, optimized.oldRegime.totalTax);
    const maxPotentialSavings = Math.max(0, baselineBestTax - optimizedBestTax);

    scenarios.push({
      id: "full-optimized",
      label: "Combined Legal Deductions Simulation",
      description: "Full 80C + 80CCD(1B) + 80D + 5% Employer NPS 80CCD(2) applied.",
      newRegimeTax: optimized.newRegime.totalTax,
      oldRegimeTax: optimized.oldRegime.totalTax,
      bestRegime: optimized.recommended,
      bestTax: optimizedBestTax,
      savingsVsBaseline: maxPotentialSavings,
    });

    return {
      financialYear: rules.taxYear,
      baseline,
      optimized,
      bestRegimeAfterOptimization: optimized.recommended,
      baselineBestTax,
      optimizedBestTax,
      maxPotentialSavings,
      scenarios,
      recommendations,
      disclaimer:
        "Deterministic scenario simulation only. TaxGenie does not advise making investments solely for tax saving; consult a qualified Chartered Accountant before filing.",
    };
  }
}
