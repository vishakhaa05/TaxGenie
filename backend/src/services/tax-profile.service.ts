import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import TaxProfileModel from "../models/tax-profile.model";
import { findUserById, getDataDir, isMongoConnected } from "../utils/localStore";
import { UpsertTaxProfileInput } from "../validators/tax-profile.validator";

const DATA_DIR = getDataDir();
const TAX_PROFILES_FILE = path.join(DATA_DIR, "tax_profiles.json");

export interface TaxProfilePayload {
  userId: string;
  fullName: string;
  dateOfBirth: string;
  ageCategory: "below60" | "senior" | "superSenior";
  residentialStatus: "resident" | "rnor" | "nonResident";
  financialYear: string;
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
  updatedAt?: string | undefined;
}

const FY_TO_AY: Record<string, string> = {
  "2026-27": "2027-28",
  "2025-26": "2026-27",
  "2024-25": "2025-26",
};

function readLocalProfiles(): any[] {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(TAX_PROFILES_FILE)) {
    fs.writeFileSync(TAX_PROFILES_FILE, "[]", "utf-8");
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(TAX_PROFILES_FILE, "utf-8") || "[]");
  } catch {
    return [];
  }
}

function writeLocalProfiles(items: any[]) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(TAX_PROFILES_FILE, JSON.stringify(items, null, 2), "utf-8");
}

export function computeProfileCompletion(profile: Partial<TaxProfilePayload>): {
  completionPercent: number;
  missingFields: string[];
} {
  const checks: Array<{ key: string; label: string; filled: boolean }> = [
    { key: "fullName", label: "Full Name", filled: Boolean(profile.fullName?.trim()) },
    { key: "dateOfBirth", label: "Date of Birth", filled: Boolean(profile.dateOfBirth?.trim()) },
    { key: "ageCategory", label: "Age Category", filled: Boolean(profile.ageCategory) },
    { key: "residentialStatus", label: "Residential Status", filled: Boolean(profile.residentialStatus) },
    { key: "financialYear", label: "Financial Year", filled: Boolean(profile.financialYear) },
    { key: "employmentType", label: "Employment Type", filled: Boolean(profile.employmentType) },
    {
      key: "incomeSources",
      label: "Income Sources",
      filled: Array.isArray(profile.incomeSources) && profile.incomeSources.length > 0,
    },
  ];

  const completedCount = checks.filter((c) => c.filled).length;
  const missingFields = checks.filter((c) => !c.filled).map((c) => c.label);
  const completionPercent = Math.round((completedCount / checks.length) * 100);
  return { completionPercent, missingFields };
}

function formatProfile(raw: any, fallbackName = ""): TaxProfilePayload {
  const fy = raw?.financialYear || "2026-27";
  const base: Partial<TaxProfilePayload> = {
    userId: String(raw?.userId || ""),
    fullName: raw?.fullName ?? fallbackName,
    dateOfBirth: raw?.dateOfBirth || "",
    ageCategory: raw?.ageCategory || "below60",
    residentialStatus: raw?.residentialStatus || "resident",
    financialYear: fy,
    assessmentYear: FY_TO_AY[fy] || raw?.assessmentYear || "2027-28",
    employmentType: raw?.employmentType || "salaried",
    incomeSources: Array.isArray(raw?.incomeSources) ? raw.incomeSources : ["salary"],
    defaultState: raw?.defaultState || "27",
    tdsPaid: Number(raw?.tdsPaid || 0),
    advanceTaxPaid: Number(raw?.advanceTaxPaid || 0),
    preferredRegime: raw?.preferredRegime || "auto",
    aiDocumentConsent: Boolean(raw?.aiDocumentConsent),
    aiConsentUpdatedAt: raw?.aiConsentUpdatedAt
      ? new Date(raw.aiConsentUpdatedAt).toISOString()
      : null,
    updatedAt: raw?.updatedAt ? new Date(raw.updatedAt).toISOString() : undefined,
  };

  const { completionPercent, missingFields } = computeProfileCompletion(base);
  return {
    ...(base as TaxProfilePayload),
    completionPercent,
    missingFields,
  };
}

export async function getTaxProfileService(userId: string): Promise<TaxProfilePayload> {
  const user = await findUserById(userId);
  const fallbackName = user?.name || "";

  if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
    try {
      const existing = await (TaxProfileModel as any).findOne({ userId }).lean();
      if (existing) {
        return formatProfile(existing, fallbackName);
      }
    } catch (err) {
      console.warn("MongoDB getTaxProfile fallback:", err);
    }
  }

  const localProfiles = readLocalProfiles();
  const found = localProfiles.find((p) => String(p.userId) === String(userId));
  if (found) {
    return formatProfile(found, fallbackName);
  }

  return formatProfile({ userId, fullName: fallbackName }, fallbackName);
}

export async function upsertTaxProfileService(
  userId: string,
  input: UpsertTaxProfileInput
): Promise<TaxProfilePayload> {
  const current = await getTaxProfileService(userId);
  const financialYear = input.financialYear || current.financialYear || "2026-27";
  const assessmentYear = FY_TO_AY[financialYear] || "2027-28";

  const nextData = {
    userId,
    fullName: input.fullName !== undefined ? input.fullName : current.fullName,
    dateOfBirth: input.dateOfBirth !== undefined ? input.dateOfBirth : current.dateOfBirth,
    ageCategory: input.ageCategory ?? current.ageCategory,
    residentialStatus: input.residentialStatus ?? current.residentialStatus,
    financialYear,
    assessmentYear,
    employmentType: input.employmentType ?? current.employmentType,
    incomeSources: input.incomeSources ?? current.incomeSources,
    defaultState: input.defaultState ?? current.defaultState,
    tdsPaid: input.tdsPaid !== undefined ? input.tdsPaid : current.tdsPaid,
    advanceTaxPaid:
      input.advanceTaxPaid !== undefined ? input.advanceTaxPaid : current.advanceTaxPaid,
    preferredRegime: input.preferredRegime ?? current.preferredRegime,
    aiDocumentConsent:
      input.aiDocumentConsent !== undefined
        ? input.aiDocumentConsent
        : current.aiDocumentConsent,
    aiConsentUpdatedAt:
      input.aiDocumentConsent !== undefined
        ? new Date()
        : current.aiConsentUpdatedAt
        ? new Date(current.aiConsentUpdatedAt)
        : undefined,
  };

  if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
    try {
      const doc = await (TaxProfileModel as any).findOneAndUpdate(
        { userId },
        { $set: nextData },
        { upsert: true, new: true }
      ).lean();
      return formatProfile(doc, current.fullName);
    } catch (err) {
      console.warn("MongoDB upsertTaxProfile fallback:", err);
    }
  }

  const localProfiles = readLocalProfiles();
  const idx = localProfiles.findIndex((p) => String(p.userId) === String(userId));
  const record = {
    ...nextData,
    aiConsentUpdatedAt: nextData.aiConsentUpdatedAt
      ? nextData.aiConsentUpdatedAt.toISOString()
      : null,
    updatedAt: new Date().toISOString(),
  };

  if (idx >= 0) {
    localProfiles[idx] = { ...localProfiles[idx], ...record };
  } else {
    localProfiles.push({
      _id: new mongoose.Types.ObjectId().toString(),
      ...record,
      createdAt: new Date().toISOString(),
    });
  }
  writeLocalProfiles(localProfiles);
  return formatProfile(record, current.fullName);
}

export async function deleteTaxProfileByUserId(userId: string) {
  if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
    try {
      await (TaxProfileModel as any).deleteMany({ userId });
    } catch {
      // ignore
    }
  }
  const items = readLocalProfiles().filter((p) => String(p.userId) !== String(userId));
  writeLocalProfiles(items);
}
