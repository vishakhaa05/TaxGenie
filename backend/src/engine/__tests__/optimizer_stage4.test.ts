import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../../../index";

describe("Stage 4 Intelligent Tax Optimiser Integration Tests", () => {
  it("computes deterministic baseline vs optimized scenarios and structured recommendations", async () => {
    const res = await request(app).post("/api/tax/optimize").send({
      taxYear: "2026-27",
      ageGroup: "below60",
      residentialStatus: "resident",
      salaryIncome: 2000000,
      otherIncome: 50000,
      sec80C: 50000,
      sec80D_selfFamily: 0,
      sec80CCD1B: 0,
      sec80CCD2: 0,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const data = res.body.data;
    expect(data.financialYear).toBe("2026-27");
    expect(data.baseline.newRegime.totalTax).toBeGreaterThan(0);
    expect(data.optimizedBestTax).toBeLessThanOrEqual(data.baselineBestTax);
    expect(data.maxPotentialSavings).toBe(data.baselineBestTax - data.optimizedBestTax);
    expect(Array.isArray(data.scenarios)).toBe(true);
    expect(data.scenarios.length).toBeGreaterThanOrEqual(3);
    expect(Array.isArray(data.recommendations)).toBe(true);

    const npsRec = data.recommendations.find((r: any) => r.id === "rec-80ccd2");
    expect(npsRec).toBeDefined();
    expect(npsRec.appliesInNewRegime).toBe(true);
    expect(npsRec.estimatedTaxImpact).toBeGreaterThan(0);
    expect(npsRec.reference).toContain("80CCD(2)");
  });

  it("returns zero tax baseline and no spurious optimization savings under 12L New Regime rebate", async () => {
    const res = await request(app).post("/api/tax/optimize").send({
      taxYear: "2026-27",
      ageGroup: "below60",
      salaryIncome: 1100000,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.baseline.newRegime.totalTax).toBe(0);
    expect(res.body.data.maxPotentialSavings).toBe(0);
  });
});
