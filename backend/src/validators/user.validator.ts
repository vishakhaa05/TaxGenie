import { z } from "zod";

export const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  language: z.enum(["en", "hi"]).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  defaultState: z.string().min(1).optional(),
  ageGroup: z
    .enum(["general", "senior", "superSenior", "below60", "senior60to79", "superSenior80plus"])
    .optional(),
});

export const deleteAccountSchema = z.object({
  confirmText: z.string().optional().default("DELETE"),
});

export type UpdateUserType = z.infer<typeof updateUserSchema>;
export type UpdateProfileSchemaType = z.infer<typeof updateProfileSchema>;
export type DeleteAccountSchemaType = z.infer<typeof deleteAccountSchema>;
