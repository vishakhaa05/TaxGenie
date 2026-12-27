import { apiFetch } from "@/auth/api";
import { getAuthBearerToken } from "@/auth/tokenBridge";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

export interface CapitalGainRow {
  id: string;
  financialYear: string;
  assetClass: "equity" | "equity_mf" | "debt_mf" | "property" | "vda" | "fno_intraday" | "other";
  assetName: string;
  buyDate: string;
  sellDate: string;
  holdingDays: number;
  gainClassification: "STCG" | "LTCG" | "VDA_FLAT_30" | "BUSINESS_SLAB";
  buyValue: number;
  sellValue: number;
  transferExpenses: number;
  exemptionSec54: number;
  tds194S: number;
  grossGain: number;
  taxableGain: number;
  estimatedTaxBeforeCess: number;
}

export interface CapitalGainsSummary {
  transactionCount: number;
  netEquityStcg: number;
  netSlabStcg: number;
  netLtcg112ABeforeExemption: number;
  ltcg112AExemptionApplied: number;
  netLtcg112ATaxable: number;
  netOtherLtcg: number;
  vdaGains: number;
  disallowedVdaLoss: number;
  fnoBusinessNet: number;
  carryForwardStcl: number;
  carryForwardLtcl: number;
  stcg111ATax: number;
  ltcgTax: number;
  vdaTax: number;
  totalSpecialRateTaxBeforeCess: number;
  totalTds194S: number;
}

export interface TdsRecordItem {
  id: string;
  financialYear: string;
  quarter: "Q1" | "Q2" | "Q3" | "Q4";
  section: string;
  deductorName: string;
  deductorTan: string;
  grossAmountPaid: number;
  tdsDeducted: number;
  tdsClaimedIn26AS: number;
  variance: number;
  certificateNumber: string;
  reconciled: boolean;
}

export interface TdsSummaryData {
  financialYear: string;
  recordCount: number;
  totalGross: number;
  totalTdsDeducted: number;
  total26ASMatched: number;
  variance: number;
  reconciledCount: number;
  unmatchedCount: number;
  scopeNotice: string;
  records: TdsRecordItem[];
}

export async function fetchCapitalGains(financialYear?: string) {
  const qs = financialYear ? `?financialYear=${encodeURIComponent(financialYear)}` : "";
  const res = await apiFetch<{ transactions: CapitalGainRow[]; summary: CapitalGainsSummary }>(
    `/capital-gains${qs}`
  );
  if (!res.success) throw new Error(res.error?.message || "Failed to fetch capital gains");
  return res.data;
}

export async function addCapitalGainTx(payload: {
  financialYear: string;
  assetClass: CapitalGainRow["assetClass"];
  assetName: string;
  buyDate: string;
  sellDate: string;
  buyValue: number;
  sellValue: number;
  transferExpenses?: number;
  exemptionSec54?: number;
  tds194S?: number;
}) {
  const res = await apiFetch<CapitalGainRow>("/capital-gains", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.success) throw new Error(res.error?.message || "Failed to add capital gain transaction");
  return res.data;
}

export async function deleteCapitalGainTx(id: string) {
  const res = await apiFetch(`/capital-gains/${id}`, { method: "DELETE" });
  if (!res.success) throw new Error(res.error?.message || "Delete failed");
  return true;
}

export async function fetchTdsSummary(financialYear?: string) {
  const qs = financialYear ? `?financialYear=${encodeURIComponent(financialYear)}` : "";
  const res = await apiFetch<TdsSummaryData>(`/tds${qs}`);
  if (!res.success) throw new Error(res.error?.message || "Failed to load TDS records");
  return res.data;
}

export async function addTdsRecordApi(payload: {
  financialYear: string;
  quarter: string;
  section: string;
  deductorName: string;
  deductorTan?: string;
  grossAmountPaid: number;
  tdsDeducted: number;
  tdsClaimedIn26AS?: number;
  certificateNumber?: string;
}) {
  const res = await apiFetch<TdsRecordItem>("/tds", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.success) throw new Error(res.error?.message || "Failed to add TDS record");
  return res.data;
}

export async function deleteTdsRecordApi(id: string) {
  const res = await apiFetch(`/tds/${id}`, { method: "DELETE" });
  if (!res.success) throw new Error(res.error?.message || "Delete failed");
  return true;
}

export async function syncTdsToProfileApi(financialYear?: string) {
  const res = await apiFetch<{ syncedTdsPaid: number }>("/tds/sync-profile", {
    method: "POST",
    body: JSON.stringify({ financialYear }),
  });
  if (!res.success) throw new Error(res.error?.message || "Failed to sync TDS");
  return res.data;
}

export async function fetchComprehensiveReport(taxYear = "2026-27") {
  const res = await apiFetch<any>(`/reports/comprehensive?format=json&taxYear=${encodeURIComponent(taxYear)}`);
  if (!res.success) throw new Error(res.error?.message || "Failed to generate report");
  return res.data;
}

export async function downloadComprehensiveReport(
  format: "pdf" | "csv" | "xlsx",
  taxYear = "2026-27"
) {
  const bearerToken = await getAuthBearerToken();
  const res = await fetch(
    `${BASE_URL}/reports/comprehensive?format=${format}&taxYear=${encodeURIComponent(taxYear)}`,
    {
      method: "GET",
      credentials: "include",
      headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : undefined,
    }
  );
  if (!res.ok) throw new Error("Failed to download report");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `TaxGenie_Report_FY_${taxYear}.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
