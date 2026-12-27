/**
 * Pure calculation engine types for Indian Income Tax (New vs Old Regime).
 * Designed for strict TypeScript compliance and pure deterministic calculations.
 */

import type { GstRulesConfig } from "../gst/types";

export type AgeGroup = "below60" | "senior" | "superSenior";
export type ResidentialStatus = "resident" | "rnor" | "nonResident";

export interface TaxSlabRule {
  upTo: number | null;
  rate: number;
}

export interface SurchargeBracket {
  threshold: number;
  rate: number;
}

export interface HraRules {
  metroPercent: number;
  nonMetroPercent: number;
  rentMinusBasicPercent: number;
}

export interface DeductionLimits {
  sec80C: number;
  sec80CCD1B: number;
  sec80D_selfFamily: {
    normal: number;
    senior: number;
  };
  sec80D_parents: {
    normal: number;
    senior: number;
  };
  homeLoanInterestSelfOccupied: number;
  sec80TTA?: number | undefined;
  sec80TTB?: number | undefined;
}

export interface NewRegimeRules {
  slabs: TaxSlabRule[];
  standardDeduction: number;
  employerNpsPercentCap?: number | undefined;
  rebate: {
    incomeLimit: number;
    maxRebate: number | "equal to tax payable up to the limit";
    marginalRelief: boolean;
  };
}

export interface OldRegimeRules {
  slabsByAge: {
    below60: TaxSlabRule[];
    senior: TaxSlabRule[];
    superSenior: TaxSlabRule[];
  };
  standardDeduction: number;
  employerNpsPercentCap?: number | undefined;
  rebate: {
    incomeLimit: number;
    maxRebate: number;
  };
  deductionLimits: DeductionLimits;
  hra: HraRules;
}

export interface SpecialRatesConfig {
  stcg111ARate: number;
  ltcg112ARate: number;
  ltcg112AExemption: number;
}

export interface TaxYearRules {
  taxYear: string;
  financialYear?: string | undefined;
  assessmentYear?: string | undefined;
  effectiveDate?: string | undefined;
  sourceReference?: string | undefined;
  lastVerifiedDate?: string | undefined;
  cess: number;
  roundingToNearestTen?: boolean | undefined;
  newRegime: NewRegimeRules;
  oldRegime: OldRegimeRules;
  gst?: GstRulesConfig | undefined;
  surcharge?: null | SurchargeBracket[] | undefined;
  surchargeSlabs?: {
    newRegime: SurchargeBracket[];
    oldRegime: SurchargeBracket[];
  } | undefined;
  specialRates?: SpecialRatesConfig | undefined;
}

export interface HraInput {
  basicSalary: number;
  hraReceived: number;
  rentPaid: number;
  isMetro: boolean;
}

export interface IncomeHeadsInput {
  salary?: number | undefined;
  houseProperty?: number | undefined;
  business?: number | undefined;
  professional?: number | undefined;
  capitalGainsStcg?: number | undefined;
  capitalGainsLtcg?: number | undefined;
  interest?: number | undefined;
  dividend?: number | undefined;
  other?: number | undefined;
  foreign?: number | undefined;
}

export interface TaxDeductionsInput {
  sec80C?: number | undefined;
  sec80CCD1B?: number | undefined;
  sec80CCD2?: number | undefined;
  sec80D_selfFamily?: number | undefined;
  sec80D_parents?: number | undefined;
  parentsAreSenior?: boolean | undefined;
  homeLoanInterest?: number | undefined;
  sec80E?: number | undefined;
  sec80G?: number | undefined;
  sec80TTA_TTB?: number | undefined;
  hra?: HraInput | undefined;
}

export interface TaxInput {
  ageGroup: AgeGroup;
  residentialStatus?: ResidentialStatus | undefined;
  salaryIncome: number;
  otherIncome?: number | undefined;
  incomeHeads?: IncomeHeadsInput | undefined;
  deductions?: TaxDeductionsInput | undefined;
  tdsPaid?: number | undefined;
  advanceTaxPaid?: number | undefined;
  includeSurcharge?: boolean | undefined;
  taxYear: string;
}

export interface SlabBreakdownItem {
  from: number;
  upTo: number | null;
  rate: number;
  taxableAmount: number;
  tax: number;
}

export interface TaxStep {
  stepKey: string;
  value: number;
  formattedValue: string;
  descriptionParams?: Record<string, any>;
}

export type TaxWarningCode =
  | "DEDUCTION_CAPPED"
  | "SURCHARGE_NOT_INCLUDED"
  | "REBATE_APPLIED"
  | "MARGINAL_RELIEF_APPLIED"
  | "OTHER_INCOME_NO_STANDARD_DEDUCTION";

export interface TaxWarning {
  code: TaxWarningCode;
  params?: Record<string, any>;
}

export interface RegimeResult {
  regime: "new" | "old";
  grossIncome: number;
  standardDeductionApplied: number;
  deductionsApplied: Record<string, number>;
  taxableIncome: number;
  slabBreakdown: SlabBreakdownItem[];
  taxBeforeRebate: number;
  specialRateTax?: number | undefined;
  rebateApplied: number;
  marginalReliefApplied: number;
  taxAfterRebate: number;
  surcharge?: number | undefined;
  cess: number;
  totalTax: number;
  tdsPaid?: number | undefined;
  advanceTaxPaid?: number | undefined;
  netTaxPayable?: number | undefined;
  refundDue?: number | undefined;
  effectiveRatePercent: number;
  monthlyTax: number;
  steps: TaxStep[];
  warnings: TaxWarning[];
}

export interface ComparisonResult {
  newRegime: RegimeResult;
  oldRegime: RegimeResult;
  recommended: "new" | "old" | "same";
  savings: number;
  savingsPercent: number;
  breakEven: number | null;
}
