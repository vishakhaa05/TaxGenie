export interface TaxSlab {
  minIncome: number;
  maxIncome: number | null;
  rate: number;
}

export interface TaxSlabConfig {
  financialYear: string;
  assessmentYear: string;
  newRegime: {
    standardDeduction: number;
    rebateMaxIncome: number;
    rebateAmount: number;
    slabs: TaxSlab[];
  };
  oldRegime: {
    standardDeduction: number;
    max80C: number;
    slabs: TaxSlab[];
  };
}

export interface AutoPulledDeductions {
  sec80C: number;
  sec80D: number;
  hraExemption: number;
  homeLoanInterest: number;
  otherDeductions: number;
  totalPulledCount: number;
}

export interface CalculateTaxInput {
  financialYear?: string;
  grossIncome: number;
  isSalaried?: boolean;
  sec80C?: number;
  sec80D?: number;
  hraExemption?: number;
  homeLoanInterest?: number;
  otherDeductions?: number;
}

export interface TaxRegimeBreakdown {
  standardDeduction: number;
  deductions80C?: number;
  deductions80D?: number;
  hraExemption?: number;
  homeLoanInterest?: number;
  otherDeductions?: number;
  totalDeductions?: number;
  taxableIncome: number;
  taxBeforeRebate: number;
  rebate87A: number;
  cess: number;
  totalTaxLiability: number;
}

export interface TaxComparisonResult {
  financialYear: string;
  assessmentYear: string;
  grossIncome: number;
  newRegime: TaxRegimeBreakdown;
  oldRegime: TaxRegimeBreakdown;
  recommendedRegime: "NEW_REGIME" | "OLD_REGIME";
  taxSavings: number;
  summary: string;
}

export interface OptimizeTaxPayload {
  taxYear?: string;
  ageGroup?: "below60" | "senior" | "superSenior";
  residentialStatus?: "resident" | "rnor" | "nonResident";
  salaryIncome: number;
  otherIncome?: number;
  sec80C?: number;
  sec80CCD1B?: number;
  sec80CCD2?: number;
  sec80D_selfFamily?: number;
  sec80D_parents?: number;
  parentsAreSenior?: boolean;
  homeLoanInterest?: number;
  hraExemption?: number;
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

export interface OptimizeTaxResponse {
  financialYear: string;
  bestRegimeAfterOptimization: "new" | "old" | "same";
  baselineBestTax: number;
  optimizedBestTax: number;
  maxPotentialSavings: number;
  scenarios: ScenarioSimulationRow[];
  recommendations: OptimizerRecommendation[];
  disclaimer: string;
}
