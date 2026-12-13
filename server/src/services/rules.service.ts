import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { TaxYearRules } from "../engine/tax/types";
import TaxSlabConfigModel from "../models/tax-slab-config.model";

interface CacheEntry {
  rules: TaxYearRules;
  expiresAt: number;
}

const RULES_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

const SEED_FILE_BY_YEAR: Record<string, string> = {
  "2026-27": "taxRulesFY2026_27.json",
  "2025-26": "taxRulesFY2025_26.json",
  "2024-25": "taxRulesFY2024_25.json",
};

export class RulesService {
  /**
   * Normalizes tax year string (e.g., "2026-27", "2026-2027", "FY2025-26") into "YYYY-YY".
   */
  public static normalizeTaxYear(rawYear: string): string {
    if (!rawYear || typeof rawYear !== "string") return "";
    const clean = rawYear.trim().replace(/^FY\s*/i, "").replace(/_/g, "-");
    if (clean === "2026-2027" || clean === "2026-27") return "2026-27";
    if (clean === "2025-2026" || clean === "2025-26") return "2025-26";
    if (clean === "2024-2025" || clean === "2024-25") return "2024-25";
    return clean;
  }

  public static getSeedRules(normalizedYear: string): TaxYearRules | null {
    const fileName = SEED_FILE_BY_YEAR[normalizedYear];
    if (!fileName) return null;

    const candidatePaths = [
      path.join(__dirname, "../seed", fileName),
      path.join(__dirname, "../../../src/seed", fileName),
      path.join(process.cwd(), "src/seed", fileName),
      path.join(process.cwd(), "Backend/src/seed", fileName),
    ];

    for (const filePath of candidatePaths) {
      if (fs.existsSync(filePath)) {
        try {
          const content = fs.readFileSync(filePath, "utf-8");
          return JSON.parse(content) as TaxYearRules;
        } catch (err) {
          console.error(`Could not read ${fileName} seed file at ${filePath}:`, err);
        }
      }
    }

    console.error(`Could not locate ${fileName} in candidate paths.`);
    return null;
  }

  public static async getRulesForYear(taxYear: string): Promise<TaxYearRules | null> {
    const normalized = this.normalizeTaxYear(taxYear);
    if (!normalized) return null;

    const now = Date.now();
    const cached = RULES_CACHE.get(normalized);
    if (cached && cached.expiresAt > now) {
      return cached.rules;
    }

    let rules: TaxYearRules | null = null;

    if (mongoose.connection.readyState === 1) {
      try {
        const longYear = normalized.replace(/-(\d{2})$/, "-20$1");
        const dbDoc = await TaxSlabConfigModel.findOne({
          $or: [{ financialYear: normalized }, { financialYear: longYear }],
        }).lean();

        if (dbDoc && (dbDoc as any).newRegime?.slabs) {
          const seed = this.getSeedRules(normalized);
          if (seed) {
            rules = {
              ...seed,
              taxYear: normalized,
            };
          }
        }
      } catch (err) {
        console.warn("DB query for tax rules failed, falling back to seed:", err);
      }
    }

    if (!rules) {
      rules = this.getSeedRules(normalized);
    }

    if (rules) {
      RULES_CACHE.set(normalized, {
        rules,
        expiresAt: now + CACHE_TTL_MS,
      });
    }

    return rules;
  }

  public static clearCache(): void {
    RULES_CACHE.clear();
  }
}
