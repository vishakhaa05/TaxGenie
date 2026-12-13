import { apiFetch } from "@/auth/api";

export interface TaxProfileData {
  userId: string;
  fullName: string;
  dateOfBirth: string;
  ageCategory: "below60" | "senior" | "superSenior";
  residentialStatus: "resident" | "rnor" | "nonResident";
  financialYear: "2026-27" | "2025-26" | "2024-25" | string;
  assessmentYear: string;
  employmentType: "salaried" | "business" | "professional" | "retired" | "other";
  incomeSources: string[];
  defaultState: string;
  tdsPaid: number;
  advanceTaxPaid: number;
  preferredRegime: "auto" | "new" | "old";
  aiDocumentConsent: boolean;
  aiConsentUpdatedAt?: string | null;
  completionPercent: number;
  missingFields: string[];
  updatedAt?: string;
}

export type UpdateTaxProfilePayload = Partial<
  Omit<
    TaxProfileData,
    | "userId"
    | "assessmentYear"
    | "completionPercent"
    | "missingFields"
    | "aiConsentUpdatedAt"
    | "updatedAt"
  >
>;

export async function getTaxProfileApi(): Promise<TaxProfileData> {
  const res = await apiFetch<{ profile: TaxProfileData }>("/tax-profile");
  return res.data.profile;
}

export async function updateTaxProfileApi(
  payload: UpdateTaxProfilePayload
): Promise<TaxProfileData> {
  const res = await apiFetch<{ profile: TaxProfileData }>("/tax-profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return res.data.profile;
}
