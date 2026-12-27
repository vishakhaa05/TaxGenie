import { z } from "zod";

export const upsertTaxProfileSchema = z.object({
  fullName: z.string().trim().max(120).optional(),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/, "Date of birth must be YYYY-MM-DD")
    .optional(),
  ageCategory: z.enum(["below60", "senior", "superSenior"]).optional(),
  residentialStatus: z.enum(["resident", "rnor", "nonResident"]).optional(),
  financialYear: z.enum(["2026-27", "2025-26", "2024-25"]).optional(),
  employmentType: z
    .enum(["salaried", "business", "professional", "retired", "other"])
    .optional(),
  incomeSources: z
    .array(
      z.enum([
        "salary",
        "houseProperty",
        "business",
        "professional",
        "capitalGains",
        "interest",
        "dividend",
        "other",
        "foreign",
      ])
    )
    .optional(),
  defaultState: z.string().trim().max(10).optional(),
  tdsPaid: z.number().min(0).max(1000000000).optional(),
  advanceTaxPaid: z.number().min(0).max(1000000000).optional(),
  preferredRegime: z.enum(["auto", "new", "old"]).optional(),
  aiDocumentConsent: z.boolean().optional(),
});

export type UpsertTaxProfileInput = z.infer<typeof upsertTaxProfileSchema>;
