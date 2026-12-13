import { describe, it, expect } from "vitest";
import { compareRegimes } from "../tax/compare";
import { RulesService } from "../../services/rules.service";

describe("Stage 2 Expanded Income Tax Engine", () => {
  it("loads multi-year rules for FY 2026-27, FY 2025-26, and FY 2024-25", async () => {
    const r26 = await RulesService.getRulesForYear("2026-27");
    const r25 = await RulesService.getRulesForYear("2025-26");
    const r24 = await RulesService.getRulesForYear("2024-25");

    expect(r26?.newRegime.rebate.incomeLimit).toBe(1200000);
    expect(r25?.newRegime.rebate.incomeLimit).toBe(700000);
    expect(r24?.newRegime.rebate.incomeLimit).toBe(700000);
  });

  it("applies employer NPS 80CCD(2) under both New and Old regimes and caps cleanly", async () => {
    const rules = (await RulesService.getRulesForYear("2026-27"))!;
    const res = compareRegimes(
      {
        ageGroup: "below60",
        salaryIncome: 2000000,
        taxYear: "2026-27",
        deductions: {
          sec80CCD2: 300000, // 14% of 20L = 2,80,000 New; 10% = 2,00,000 Old
          sec80E: 40000,
          sec80TTA_TTB: 15000, // capped at 10,000 for below60
        },
      },
      rules
    );

    expect(res.newRegime.deductionsApplied.sec80CCD2).toBe(280000);
    expect(res.oldRegime.deductionsApplied.sec80CCD2).toBe(200000);
    expect(res.oldRegime.deductionsApplied.sec80E).toBe(40000);
    expect(res.oldRegime.deductionsApplied.sec80TTA_TTB).toBe(10000);
  });

  it("denies Section 87A rebate to non-resident taxpayers", async () => {
    const rules = (await RulesService.getRulesForYear("2026-27"))!;
    const resRes = compareRegimes(
      {
        ageGroup: "below60",
        residentialStatus: "resident",
        salaryIncome: 900000,
        taxYear: "2026-27",
      },
      rules
    );
    const nriRes = compareRegimes(
      {
        ageGroup: "below60",
        residentialStatus: "nonResident",
        salaryIncome: 900000,
        taxYear: "2026-27",
      },
      rules
    );

    expect(resRes.newRegime.totalTax).toBe(0);
    expect(nriRes.newRegime.rebateApplied).toBe(0);
    expect(nriRes.newRegime.totalTax).toBeGreaterThan(0);
  });

  it("calculates special-rate STCG (20%) & LTCG (12.5% above 1.25L exemption) and TDS settlement", async () => {
    const rules = (await RulesService.getRulesForYear("2026-27"))!;
    const res = compareRegimes(
      {
        ageGroup: "below60",
        salaryIncome: 1000000,
        taxYear: "2026-27",
        incomeHeads: {
          salary: 1000000,
          capitalGainsStcg: 100000, // 20% = 20,000
          capitalGainsLtcg: 225000, // 12.5% of (225000 - 125000) = 12,500
        },
        tdsPaid: 65000,
        advanceTaxPaid: 10000,
      },
      rules
    );

    expect(res.newRegime.specialRateTax).toBe(32500);
    expect(res.newRegime.totalTax).toBe(67600);
    expect(res.newRegime.refundDue).toBe(7400);
  });

  it("computes surcharge with marginal relief when includeSurcharge is enabled", async () => {
    const rules = (await RulesService.getRulesForYear("2026-27"))!;
    const res = compareRegimes(
      {
        ageGroup: "below60",
        salaryIncome: 5200000,
        taxYear: "2026-27",
        includeSurcharge: true,
      },
      rules
    );

    expect(res.newRegime.surcharge).toBeGreaterThan(0);
    expect(res.newRegime.warnings.some((w) => w.code === "SURCHARGE_NOT_INCLUDED")).toBe(false);
  });
});

