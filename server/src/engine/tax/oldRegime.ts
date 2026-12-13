import { EngineValidationError } from "../shared/errors";
import { formatINR } from "../shared/formatINR";
import { roundHalfUp, roundToNearestTen } from "../shared/rounding";
import { calculateHraExemption } from "./hra";
import { calculateSlabTax } from "./slabs";
import { aggregateIncomeHeads } from "./taxableIncome";
import { calculateSpecialRateTax } from "./specialRates";
import { calculateSurcharge } from "./surcharge";
import { calculateTaxSettlement } from "./settlement";
import {
  TaxInput,
  TaxYearRules,
  RegimeResult,
  TaxStep,
  TaxWarning,
  TaxSlabRule,
} from "./types";

/**
 * Pure Old Tax Regime calculator.
 * Supports statutory deductions (80C, 80CCD(1B), 80CCD(2), 80D, 80E, 80G, 80TTA/TTB,
 * 24(b) Home Loan, HRA) with individual caps, age-based slabs, and Section 87A rebate.
 */
export function calculateOldRegime(
  input: TaxInput,
  rules: TaxYearRules
): RegimeResult {
  const {
    ageGroup,
    residentialStatus = "resident",
    deductions,
    tdsPaid = 0,
    advanceTaxPaid = 0,
    includeSurcharge = false,
  } = input;

  const validAgeGroups = ["below60", "senior", "superSenior"] as const;
  if (!validAgeGroups.includes(ageGroup)) {
    throw new EngineValidationError(
      `Invalid ageGroup: ${ageGroup}. Must be one of: below60, senior, superSenior`,
      "INVALID_AGE_GROUP",
      "ageGroup"
    );
  }

  const heads = aggregateIncomeHeads(input);
  const salaryIncome = heads.salaryIncome;
  const otherIncome = heads.ordinaryOtherIncome;

  const warnings: TaxWarning[] = [];
  const steps: TaxStep[] = [];
  const deductionsApplied: Record<string, number> = {};

  // 1. Gross Income
  const grossIncome = heads.grossTotalIncome;
  steps.push({
    stepKey: "tax.step.grossIncome",
    value: grossIncome,
    formattedValue: formatINR(grossIncome),
    descriptionParams: { salary: salaryIncome, other: otherIncome },
  });

  // 2. Standard Deduction (applies to salary only)
  const standardDeductionCap = rules.oldRegime.standardDeduction;
  const standardDeductionApplied = Math.min(standardDeductionCap, salaryIncome);

  if (salaryIncome === 0 && otherIncome > 0) {
    warnings.push({
      code: "OTHER_INCOME_NO_STANDARD_DEDUCTION",
      params: { otherIncome },
    });
  }

  steps.push({
    stepKey: "tax.step.standardDeduction",
    value: standardDeductionApplied,
    formattedValue: formatINR(standardDeductionApplied),
    descriptionParams: { limit: standardDeductionCap },
  });

  // 3. Itemized Deductions & Individual Caps
  const limits = rules.oldRegime.deductionLimits;

  const applyDeduction = (
    key: string,
    sectionName: string,
    enteredAmt: number | undefined,
    cap: number
  ) => {
    if (enteredAmt === undefined || enteredAmt <= 0) {
      deductionsApplied[key] = 0;
      return 0;
    }
    if (
      typeof enteredAmt !== "number" ||
      Number.isNaN(enteredAmt) ||
      !Number.isFinite(enteredAmt)
    ) {
      throw new EngineValidationError(
        `Deduction ${sectionName} must be a valid number, got: ${enteredAmt}`,
        "INVALID_DEDUCTION_AMOUNT",
        key
      );
    }

    const applied = Math.min(enteredAmt, cap);
    deductionsApplied[key] = applied;

    if (enteredAmt > cap) {
      warnings.push({
        code: "DEDUCTION_CAPPED",
        params: {
          section: sectionName,
          entered: enteredAmt,
          allowed: cap,
        },
      });
    }

    return applied;
  };

  applyDeduction("sec80C", "80C", deductions?.sec80C, limits.sec80C);
  applyDeduction("sec80CCD1B", "80CCD(1B)", deductions?.sec80CCD1B, limits.sec80CCD1B);

  const employerNpsCapPct = rules.oldRegime.employerNpsPercentCap ?? 10;
  const employerNpsCap = salaryIncome > 0 ? Math.round((salaryIncome * employerNpsCapPct) / 100) : 0;
  applyDeduction("sec80CCD2", "80CCD(2)", deductions?.sec80CCD2, employerNpsCap);

  const self80DCap =
    ageGroup === "senior" || ageGroup === "superSenior"
      ? limits.sec80D_selfFamily.senior
      : limits.sec80D_selfFamily.normal;
  applyDeduction("sec80D_selfFamily", "80D (Self & Family)", deductions?.sec80D_selfFamily, self80DCap);

  const parents80DCap = deductions?.parentsAreSenior
    ? limits.sec80D_parents.senior
    : limits.sec80D_parents.normal;
  applyDeduction("sec80D_parents", "80D (Parents)", deductions?.sec80D_parents, parents80DCap);

  applyDeduction(
    "homeLoanInterest",
    "24(b) Home Loan Interest",
    deductions?.homeLoanInterest,
    limits.homeLoanInterestSelfOccupied
  );

  // Education loan interest u/s 80E (no upper statutory rupee cap)
  if (deductions?.sec80E && deductions.sec80E > 0) {
    deductionsApplied["sec80E"] = Math.round(deductions.sec80E);
  } else {
    deductionsApplied["sec80E"] = 0;
  }

  // Donations u/s 80G (capped at 10% of adjusted gross total income for standard eligible claims)
  const adjustedGtiCap = Math.max(0, Math.round(heads.totalOrdinaryIncome * 0.1));
  applyDeduction("sec80G", "80G", deductions?.sec80G, adjustedGtiCap);

  // Savings bank interest u/s 80TTA / 80TTB
  const ttaTtbCap =
    ageGroup === "senior" || ageGroup === "superSenior"
      ? limits.sec80TTB ?? 50000
      : limits.sec80TTA ?? 10000;
  applyDeduction(
    "sec80TTA_TTB",
    ageGroup === "below60" ? "80TTA" : "80TTB",
    deductions?.sec80TTA_TTB,
    ttaTtbCap
  );

  // HRA Exemption
  let hraExemption = 0;
  if (deductions?.hra) {
    hraExemption = calculateHraExemption(deductions.hra, rules);
    deductionsApplied["hraExemption"] = hraExemption;
  } else {
    deductionsApplied["hraExemption"] = 0;
  }

  const totalOldDeductions =
    (deductionsApplied.sec80C || 0) +
    (deductionsApplied.sec80CCD1B || 0) +
    (deductionsApplied.sec80CCD2 || 0) +
    (deductionsApplied.sec80D_selfFamily || 0) +
    (deductionsApplied.sec80D_parents || 0) +
    (deductionsApplied.homeLoanInterest || 0) +
    (deductionsApplied.sec80E || 0) +
    (deductionsApplied.sec80G || 0) +
    (deductionsApplied.sec80TTA_TTB || 0) +
    (deductionsApplied.hraExemption || 0);

  steps.push({
    stepKey: "tax.step.deductions",
    value: totalOldDeductions,
    formattedValue: formatINR(totalOldDeductions),
  });

  // 4. Taxable Income
  let ordinaryTaxableIncome = Math.max(
    0,
    heads.totalOrdinaryIncome - standardDeductionApplied - totalOldDeductions
  );
  let taxableIncome = ordinaryTaxableIncome + heads.stcgSpecialIncome + heads.ltcgSpecialIncome;

  if (rules.roundingToNearestTen) {
    ordinaryTaxableIncome = roundToNearestTen(ordinaryTaxableIncome);
    taxableIncome = roundToNearestTen(taxableIncome);
  }

  steps.push({
    stepKey: "tax.step.taxableIncome",
    value: taxableIncome,
    formattedValue: formatINR(taxableIncome),
  });

  // 5. Slab Tax by Age Group + Special-Rate Capital Gains
  let slabs: TaxSlabRule[];
  if (ageGroup === "senior") {
    slabs = rules.oldRegime.slabsByAge.senior;
  } else if (ageGroup === "superSenior") {
    slabs = rules.oldRegime.slabsByAge.superSenior;
  } else {
    slabs = rules.oldRegime.slabsByAge.below60;
  }

  const { totalTax: slabTax, breakdown: slabBreakdown } =
    calculateSlabTax(ordinaryTaxableIncome, slabs);

  const special = calculateSpecialRateTax(
    heads.stcgSpecialIncome,
    heads.ltcgSpecialIncome,
    rules.specialRates
  );
  const taxBeforeRebate = slabTax + special.totalSpecialTax;

  steps.push({
    stepKey: "tax.step.slabTax",
    value: taxBeforeRebate,
    formattedValue: formatINR(taxBeforeRebate),
  });

  // 6. Rebate u/s 87A (Resident individuals only)
  const rebateConfig = rules.oldRegime.rebate;
  let rebateApplied = 0;
  let taxAfterRebate = taxBeforeRebate;

  if (residentialStatus === "resident" && ordinaryTaxableIncome <= rebateConfig.incomeLimit) {
    rebateApplied = Math.min(slabTax, rebateConfig.maxRebate);
    taxAfterRebate = Math.max(0, taxBeforeRebate - rebateApplied);
    if (rebateApplied > 0) {
      warnings.push({
        code: "REBATE_APPLIED",
        params: { amount: rebateApplied, limit: rebateConfig.incomeLimit },
      });
    }
  }

  steps.push({
    stepKey: "tax.step.rebate",
    value: rebateApplied,
    formattedValue: formatINR(rebateApplied),
  });

  steps.push({
    stepKey: "tax.step.taxAfterRebate",
    value: taxAfterRebate,
    formattedValue: formatINR(taxAfterRebate),
  });

  // 7. Surcharge (when enabled) or High-Income Notice
  let surcharge = 0;
  if (taxableIncome > 5000000) {
    if (includeSurcharge) {
      const sc = calculateSurcharge(
        taxableIncome,
        taxAfterRebate,
        "old",
        rules.surchargeSlabs?.oldRegime
      );
      surcharge = sc.surcharge;
    } else {
      warnings.push({
        code: "SURCHARGE_NOT_INCLUDED",
        params: { threshold: 5000000 },
      });
    }
  }

  // 8. Health & Education Cess (4%)
  const taxPlusSurcharge = taxAfterRebate + surcharge;
  const cess = roundHalfUp((taxPlusSurcharge * rules.cess) / 100);
  steps.push({
    stepKey: "tax.step.cess",
    value: cess,
    formattedValue: formatINR(cess),
    descriptionParams: { rate: rules.cess },
  });

  // 9. Total Tax Liability
  let totalTax = taxPlusSurcharge + cess;
  if (rules.roundingToNearestTen) {
    totalTax = roundToNearestTen(totalTax);
  }

  steps.push({
    stepKey: "tax.step.totalTax",
    value: totalTax,
    formattedValue: formatINR(totalTax),
  });

  const settlement = calculateTaxSettlement(totalTax, tdsPaid, advanceTaxPaid);
  const effectiveRatePercent =
    grossIncome > 0
      ? Number(((totalTax / grossIncome) * 100).toFixed(2))
      : 0;
  const monthlyTax = roundHalfUp(totalTax / 12);

  return {
    regime: "old",
    grossIncome,
    standardDeductionApplied,
    deductionsApplied,
    taxableIncome,
    slabBreakdown,
    taxBeforeRebate,
    specialRateTax: special.totalSpecialTax,
    rebateApplied,
    marginalReliefApplied: 0,
    taxAfterRebate,
    surcharge,
    cess,
    totalTax,
    tdsPaid: settlement.tdsPaid,
    advanceTaxPaid: settlement.advanceTaxPaid,
    netTaxPayable: settlement.netTaxPayable,
    refundDue: settlement.refundDue,
    effectiveRatePercent,
    monthlyTax,
    steps,
    warnings,
  };
}
