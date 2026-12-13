import { apiFetch } from "@/auth/api";

export interface GstDashboardData {
  filingPeriod: string;
  totalSales: number;
  totalPurchases: number;
  outputGst: number;
  inputGst: number;
  confirmedItc: number;
  potentialItc: number;
  netGstLiability: number;
  invoiceStatusCounts: {
    draft: number;
    issued: number;
    paid: number;
    cancelled: number;
  };
  reconciliationCounts: {
    confirmed: number;
    exactMatched: number;
    partialMatched: number;
    missingIn2b: number;
    unmatched: number;
  };
}

export interface GstRegisterRow {
  id: string;
  entryType: "purchase" | "gstr2b";
  supplierName: string;
  supplierGstin: string;
  invoiceNumber: string;
  normalizedInvoiceNumber: string;
  invoiceDate: string;
  period: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  totalValue: number;
  hsnOrSac: string;
  itcEligible: boolean;
  reconciliationStatus: string;
  matchNotes: string;
}

export interface SalesRegisterRow {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  period: string;
  customerName: string;
  customerGstin: string;
  placeOfSupply: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  totalValue: number;
  status: string;
}

export interface ReconciliationItem {
  purchaseId: string | null;
  gstr2bId: string | null;
  supplierGstin: string;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  booksTax: number;
  gstr2bTax: number;
  taxDiff: number;
  taxableDiff: number;
  status: string;
  note: string;
}

export interface ReconciliationReport {
  period: string;
  summary: {
    exactMatched: number;
    partialMatched: number;
    confirmed: number;
    missingIn2b: number;
    missingInBooks: number;
    duplicates: number;
    confirmedItcAmount: number;
    suggestedItcAmount: number;
    atRiskItcAmount: number;
  };
  items: ReconciliationItem[];
  notice: string;
}

export interface HsnSuggestion {
  productDescription: string;
  suggestedCode: string;
  codeType: "HSN" | "SAC";
  suggestedGstRate: number;
  officialDescription: string;
  reason: string;
  confidence: string;
  reviewStatus: string;
  authoritative: boolean;
  disclaimer: string;
}

export async function fetchGstDashboard(period?: string) {
  const qs = period ? `?period=${encodeURIComponent(period)}` : "";
  const res = await apiFetch<GstDashboardData>(`/gst/dashboard${qs}`);
  if (!res.success) throw new Error(res.error?.message || "Failed to load GST dashboard");
  return res.data;
}

export async function fetchSalesRegister(period?: string) {
  const qs = period ? `?period=${encodeURIComponent(period)}` : "";
  const res = await apiFetch<SalesRegisterRow[]>(`/gst/sales-register${qs}`);
  if (!res.success) throw new Error(res.error?.message || "Failed to load sales register");
  return res.data || [];
}

export async function fetchGstRegisters(entryType?: "purchase" | "gstr2b", period?: string) {
  const params = new URLSearchParams();
  if (entryType) params.set("entryType", entryType);
  if (period) params.set("period", period);
  const qs = params.toString();
  const res = await apiFetch<GstRegisterRow[]>(`/gst/registers${qs ? `?${qs}` : ""}`);
  if (!res.success) throw new Error(res.error?.message || "Failed to load register entries");
  return res.data || [];
}

export async function addPurchaseRegisterEntry(payload: {
  supplierName: string;
  supplierGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  taxableValue: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  hsnOrSac?: string;
}) {
  const res = await apiFetch<GstRegisterRow>("/gst/registers/purchase", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.success) throw new Error(res.error?.message || "Failed to save purchase entry");
  return res.data;
}

export async function importGstRegisterRows(
  entryType: "purchase" | "gstr2b",
  entries: Array<{
    supplierName?: string;
    supplierGstin: string;
    invoiceNumber: string;
    invoiceDate: string;
    taxableValue: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    hsnOrSac?: string;
  }>
) {
  const res = await apiFetch<{ insertedCount: number; errorCount: number; errors: any[] }>(
    "/gst/registers/import",
    {
      method: "POST",
      body: JSON.stringify({ entryType, entries }),
    }
  );
  if (!res.success) throw new Error(res.error?.message || "Import failed");
  return res.data;
}

export async function deleteGstRegisterEntry(id: string) {
  const res = await apiFetch(`/gst/registers/${id}`, { method: "DELETE" });
  if (!res.success) throw new Error(res.error?.message || "Delete failed");
  return true;
}

export async function runItcReconciliationApi(period?: string) {
  const res = await apiFetch<ReconciliationReport>("/gst/reconcile", {
    method: "POST",
    body: JSON.stringify(period ? { period } : {}),
  });
  if (!res.success) throw new Error(res.error?.message || "Reconciliation failed");
  return res.data;
}

export async function confirmItcMatchApi(payload: {
  purchaseId: string;
  gstr2bId?: string | null;
  action: "confirm" | "reject";
}) {
  const res = await apiFetch("/gst/reconcile/confirm", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!res.success) throw new Error(res.error?.message || "Confirmation failed");
  return res.data;
}

export async function suggestHsnSacApi(description: string) {
  const res = await apiFetch<HsnSuggestion>("/gst/hsn-suggest", {
    method: "POST",
    body: JSON.stringify({ description }),
  });
  if (!res.success) throw new Error(res.error?.message || "Failed to suggest HSN/SAC");
  return res.data;
}
