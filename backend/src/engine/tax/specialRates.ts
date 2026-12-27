import { roundHalfUp } from "../shared/rounding";
import { SpecialRatesConfig } from "./types";

export interface SpecialRatesResult {
  stcgTax: number;
  ltcgTax: number;
  ltcgTaxableAfterExemption: number;
  totalSpecialTax: number;
}

const DEFAULT_SPECIAL_RATES: SpecialRatesConfig = {
  stcg111ARate: 20,
  ltcg112ARate: 12.5,
  ltcg112AExemption: 125000,
};

/**
 * Pure special-rate capital gains calculator (Section 111A STCG & Section 112A LTCG).
 */
export function calculateSpecialRateTax(
  stcgIncome: number,
  ltcgIncome: number,
  config?: SpecialRatesConfig
): SpecialRatesResult {
  const rates = config || DEFAULT_SPECIAL_RATES;
  const stcg = Math.max(0, stcgIncome || 0);
  const ltcg = Math.max(0, ltcgIncome || 0);

  const stcgTax = roundHalfUp((stcg * rates.stcg111ARate) / 100);
  const ltcgTaxableAfterExemption = Math.max(0, ltcg - rates.ltcg112AExemption);
  const ltcgTax = roundHalfUp((ltcgTaxableAfterExemption * rates.ltcg112ARate) / 100);

  return {
    stcgTax,
    ltcgTax,
    ltcgTaxableAfterExemption,
    totalSpecialTax: stcgTax + ltcgTax,
  };
}
