import { EngineValidationError } from "../shared/errors";
import { TaxInput } from "./types";

export interface AggregatedIncomeHeads {
  salaryIncome: number;
  ordinaryOtherIncome: number;
  stcgSpecialIncome: number;
  ltcgSpecialIncome: number;
  totalOrdinaryIncome: number;
  grossTotalIncome: number;
}

function validateNonNegative(val: unknown, field: string): number {
  if (val === undefined) return 0;
  if (typeof val !== "number" || Number.isNaN(val) || !Number.isFinite(val) || val < 0) {
    throw new EngineValidationError(
      `${field} must be a non-negative finite number, got: ${val}`,
      "INVALID_INCOME_VALUE",
      field
    );
  }
  return val;
}

/**
 * Pure multi-head income aggregator.
 * Supports legacy (salaryIncome + otherIncome) as well as detailed 9-head breakdowns.
 */
export function aggregateIncomeHeads(input: TaxInput): AggregatedIncomeHeads {
  const baseSalary = validateNonNegative(input.salaryIncome, "salaryIncome");
  const baseOther = validateNonNegative(input.otherIncome ?? 0, "otherIncome");
  const h = input.incomeHeads;

  if (!h) {
    return {
      salaryIncome: baseSalary,
      ordinaryOtherIncome: baseOther,
      stcgSpecialIncome: 0,
      ltcgSpecialIncome: 0,
      totalOrdinaryIncome: baseSalary + baseOther,
      grossTotalIncome: baseSalary + baseOther,
    };
  }

  const salaryHead = validateNonNegative(h.salary, "incomeHeads.salary");
  const houseProp = validateNonNegative(h.houseProperty, "incomeHeads.houseProperty");
  const business = validateNonNegative(h.business, "incomeHeads.business");
  const professional = validateNonNegative(h.professional, "incomeHeads.professional");
  const stcgSpecialIncome = validateNonNegative(h.capitalGainsStcg, "incomeHeads.capitalGainsStcg");
  const ltcgSpecialIncome = validateNonNegative(h.capitalGainsLtcg, "incomeHeads.capitalGainsLtcg");
  const interest = validateNonNegative(h.interest, "incomeHeads.interest");
  const dividend = validateNonNegative(h.dividend, "incomeHeads.dividend");
  const otherHead = validateNonNegative(h.other, "incomeHeads.other");
  const foreign = validateNonNegative(h.foreign, "incomeHeads.foreign");

  const effectiveSalary = salaryHead > 0 ? salaryHead : baseSalary;
  const ordinaryOtherIncome =
    baseOther + houseProp + business + professional + interest + dividend + otherHead + foreign;
  const totalOrdinaryIncome = effectiveSalary + ordinaryOtherIncome;
  const grossTotalIncome = totalOrdinaryIncome + stcgSpecialIncome + ltcgSpecialIncome;

  return {
    salaryIncome: effectiveSalary,
    ordinaryOtherIncome,
    stcgSpecialIncome,
    ltcgSpecialIncome,
    totalOrdinaryIncome,
    grossTotalIncome,
  };
}
