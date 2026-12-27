import { apiFetch } from "@/auth/api";
import { getAuthBearerToken } from "@/auth/tokenBridge";

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  form_16: "Form 16 (Salary TDS)",
  form_16a: "Form 16A (Non-Salary TDS)",
  ais: "AIS (Annual Info Statement)",
  tis: "TIS (Taxpayer Summary)",
  form_26as: "Form 26AS",
  salary_slip: "Salary Slip",
  bank_statement: "Bank Statement",
  investment_statement: "Investment Statement",
  insurance_receipt: "Insurance Receipt (80D)",
  home_loan_certificate: "Home Loan Certificate",
  capital_gains_statement: "Capital Gains Statement",
  gst_invoice: "GST Invoice",
  purchase_register: "Purchase Register",
  sales_register: "Sales Register",
  other: "Other Document",
};

export interface DocumentValidationIssue {
  field: string;
  severity: "warning" | "error";
  message: string;
}

export interface TaxDocumentItem {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  sha256Hash: string;
  documentType: string;
  status:
    | "uploading"
    | "processing"
    | "extracting"
    | "validating"
    | "review_required"
    | "completed"
    | "failed";
  statusHistory: Array<{ status: string; timestamp: string; note?: string }>;
  financialYear: string;
  aiExtractionUsed: boolean;
  extractedFields: Record<string, any>;
  verifiedFields: Record<string, any> | null;
  validationIssues: DocumentValidationIssue[];
  confidenceScore: number;
  duplicateOfId: string | null;
  reviewNotes: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

export async function listTaxDocuments(filters?: { documentType?: string; status?: string }) {
  const params = new URLSearchParams();
  if (filters?.documentType) params.set("documentType", filters.documentType);
  if (filters?.status) params.set("status", filters.status);
  const qs = params.toString();
  const res = await apiFetch<TaxDocumentItem[]>(`/documents${qs ? `?${qs}` : ""}`);
  if (!res.success) {
    throw new Error(res.error?.message || "Failed to fetch tax documents");
  }
  return res.data || [];
}

export async function uploadTaxDocument(payload: {
  file: File;
  documentType?: string;
  financialYear?: string;
  useAiExtraction?: boolean;
}) {
  const formData = new FormData();
  formData.append("file", payload.file);
  if (payload.documentType) formData.append("documentType", payload.documentType);
  if (payload.financialYear) formData.append("financialYear", payload.financialYear);
  formData.append("useAiExtraction", String(payload.useAiExtraction ?? true));

  const bearerToken = await getAuthBearerToken();
  const res = await fetch(`${BASE_URL}/documents/upload`, {
    method: "POST",
    credentials: "include",
    headers: {
      "x-requested-with": "XMLHttpRequest",
      "x-taxgenie-csrf": "1",
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    body: formData,
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || json?.message || "Upload failed");
  }
  return json.data as TaxDocumentItem;
}

export async function reviewTaxDocument(
  id: string,
  payload: {
    verifiedFields: Record<string, any>;
    documentType?: string;
    financialYear?: string;
    reviewNotes?: string;
    applyToProfile?: boolean;
  }
) {
  const res = await apiFetch<TaxDocumentItem>(`/documents/${id}/review`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!res.success) {
    throw new Error(res.error?.message || "Failed to confirm document review");
  }
  return res.data;
}

export async function deleteTaxDocument(id: string) {
  const res = await apiFetch(`/documents/${id}`, { method: "DELETE" });
  if (!res.success) {
    throw new Error(res.error?.message || "Failed to delete document");
  }
  return true;
}
