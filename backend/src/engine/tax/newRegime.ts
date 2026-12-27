import { formatINR } from "../shared/formatINR";
import { roundHalfUp, roundToNearestTen } from "../shared/rounding";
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
} from "./types";

/**
 * Pure New Tax Regime calculator (Section 115BAC).
 * Slabs, limits, and thresholds come entirely from the rules object.
 * Supports multi-head income, employer NPS (80CCD(2)), special-rate capital gains,
 * optional surcharge with marginal relief, and TDS/advance tax settlement.
 */
export function calculateNewRegime(
  input: TaxInput,
  rules: TaxYearRules
): RegimeResult {
  const {
    residentialStatus = "resident",
    deductions,
    tdsPaid = 0,
    advanceTaxPaid = 0,
    includeSurcharge = false,
  } = input;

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
  const standardDeductionCap = rules.newRegime.standardDeduction;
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

  // 3. Employer NPS 80CCD(2) (Allowed under New Regime up to 14% of salary)
  let sec80CCD2Applied = 0;
  if (deductions?.sec80CCD2 && deductions.sec80CCD2 > 0 && salaryIncome > 0) {
    const capPct = rules.newRegime.employerNpsPercentCap ?? 14;
    const capAmt = Math.round((salaryIncome * capPct) / 100);
    sec80CCD2Applied = Math.min(deductions.sec80CCD2, capAmt);
    deductionsApplied["sec80CCD2"] = sec80CCD2Applied;
    if (deductions.sec80CCD2 > capAmt) {
      warnings.push({
        code: "DEDUCTION_CAPPED",
        params: { section: "80CCD(2)", entered: deductions.sec80CCD2, allowed: capAmt },
      });
    }
  }

  // 4. Taxable Income (ordinary slab income + special rate gains tracked separately for slab calc)
  let ordinaryTaxableIncome = Math.max(
    0,
    heads.totalOrdinaryIncome - standardDeductionApplied - sec80CCD2Applied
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

  // 5. Slab Tax Calculation on ordinary income + Special Rate Tax on Capital Gains
  const { totalTax: slabTax, breakdown: slabBreakdown } =
    calculateSlabTax(ordinaryTaxableIncome, rules.newRegime.slabs);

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

  // 6. Rebate u/s 87A and Marginal Relief (resident individuals only, on normal slab income)
  const rebateConfig = rules.newRegime.rebate;
  let rebateApplied = 0;
  let marginalReliefApplied = 0;
  let taxAfterRebate = taxBeforeRebate;

  if (residentialStatus === "resident") {
    if (ordinaryTaxableIncome <= rebateConfig.incomeLimit && heads.stcgSpecialIncome === 0 && heads.ltcgSpecialIncome === 0) {
      const maxAllowedRebate =
        typeof rebateConfig.maxRebate === "number"
          ? Math.min(slabTax, rebateConfig.maxRebate)
          : slabTax;
      rebateApplied = maxAllowedRebate;
      taxAfterRebate = Math.max(0, taxBeforeRebate - rebateApplied);
      if (rebateApplied > 0) {
        warnings.push({
          code: "REBATE_APPLIED",
          params: { amount: rebateApplied, limit: rebateConfig.incomeLimit },
        });
      }
    } else if (rebateConfig.marginalRelief && ordinaryTaxableIncome > rebateConfig.incomeLimit) {
      const excessIncome = ordinaryTaxableIncome - rebateConfig.incomeLimit;
      if (slabTax > excessIncome) {
        marginalReliefApplied = slabTax - excessIncome;
        taxAfterRebate = excessIncome + special.totalSpecialTax;
        warnings.push({
          code: "MARGINAL_RELIEF_APPLIED",
          params: { relief: marginalReliefApplied, excessIncome },
        });
      }
    }
  }

  steps.push({
    stepKey: "tax.step.rebate",
    value: rebateApplied,
    formattedValue: formatINR(rebateApplied),
  });

  if (marginalReliefApplied > 0) {
    steps.push({
      stepKey: "tax.step.marginalRelief",
      value: marginalReliefApplied,
      formattedValue: formatINR(marginalReliefApplied),
    });
  }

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
        "new",
        rules.surchargeSlabs?.newRegime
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
    regime: "new",
    grossIncome,
    standardDeductionApplied,
    deductionsApplied,
    taxableIncome,
    slabBreakdown,
    taxBeforeRebate,
    specialRateTax: special.totalSpecialTax,
    rebateApplied,
    marginalReliefApplied,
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
