export interface SettlementResult {
  tdsPaid: number;
  advanceTaxPaid: number;
  totalTaxPaid: number;
  netTaxPayable: number;
  refundDue: number;
}

/**
 * Pure tax settlement calculator (TDS + Advance Tax vs Total Tax Liability).
 */
export function calculateTaxSettlement(
  totalTaxLiability: number,
  tdsPaid = 0,
  advanceTaxPaid = 0
): SettlementResult {
  const tds = Math.max(0, Math.round(tdsPaid || 0));
  const adv = Math.max(0, Math.round(advanceTaxPaid || 0));
  const totalTaxPaid = tds + adv;
  const diff = totalTaxLiability - totalTaxPaid;

  return {
    tdsPaid: tds,
    advanceTaxPaid: adv,
    totalTaxPaid,
    netTaxPayable: diff > 0 ? diff : 0,
    refundDue: diff < 0 ? Math.abs(diff) : 0,
  };
}
