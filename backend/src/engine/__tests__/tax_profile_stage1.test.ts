import { describe, it, expect, beforeAll, vi } from "vitest";

vi.mock("@clerk/express", async () => {
  const actual = await vi.importActual<typeof import("@clerk/express")>("@clerk/express");
  return {
    ...actual,
    clerkMiddleware: () => (_req: any, _res: any, next: any) => next(),
    getAuth: (req: any) => {
      const uid = req?.headers?.["x-test-clerk-user"];
      return typeof uid === "string" && uid
        ? { isAuthenticated: true, userId: uid, sessionId: `sess_${uid}` }
        : { isAuthenticated: false, userId: null, sessionId: null };
    },
  };
});

import request from "supertest";
import { app } from "../../../index";
import { resetLocalStoreForTesting, upsertUserFromClerk } from "../../utils/localStore";

describe("Stage 1 Tax Profile & Smart Dashboard Integration Tests", () => {
  const csrfHeader = { "x-requested-with": "XMLHttpRequest" };
  let cookies = "clerk_stage1_ananya";

  beforeAll(async () => {
    resetLocalStoreForTesting();
    await upsertUserFromClerk({
      clerkUserId: cookies,
      name: "Ananya Verma",
      email: "stage1.taxpayer@example.com",
      isEmailVerified: true,
    });
  }, 25000);

  it("rejects unauthenticated access to /api/tax-profile", async () => {
    const res = await request(app).get("/api/tax-profile");
    expect(res.status).toBe(401);
  });

  it("retrieves default profile and persists tax profile updates", async () => {
    const initial = await request(app)
      .get("/api/tax-profile")
      .set("x-test-clerk-user", cookies);

    expect(initial.status).toBe(200);
    expect(initial.body.data.profile.fullName).toBe("Ananya Verma");
    expect(initial.body.data.profile.completionPercent).toBeLessThan(100);

    const updated = await request(app)
      .put("/api/tax-profile")
      .set(csrfHeader)
      .set("x-test-clerk-user", cookies)
      .send({
        fullName: "Ananya Verma",
        dateOfBirth: "1994-05-12",
        ageCategory: "below60",
        residentialStatus: "resident",
        financialYear: "2026-27",
        employmentType: "salaried",
        incomeSources: ["salary", "interest"],
        tdsPaid: 42000,
        advanceTaxPaid: 8000,
        aiDocumentConsent: true,
      });

    expect(updated.status).toBe(200);
    expect(updated.body.data.profile.completionPercent).toBe(100);
    expect(updated.body.data.profile.assessmentYear).toBe("2027-28");
    expect(updated.body.data.profile.tdsPaid).toBe(42000);
    expect(updated.body.data.profile.aiDocumentConsent).toBe(true);
  });

  it("includes profile completion and taxSummary with TDS/advance tax in dashboard summary", async () => {
    await request(app)
      .post("/api/calculations")
      .set(csrfHeader)
      .set("x-test-clerk-user", cookies)
      .send({
        type: "income_tax",
        taxYear: "2026-27",
        inputs: {
          taxYear: "2026-27",
          ageGroup: "below60",
          salaryIncome: 1500000,
          otherIncome: 50000,
          deductions: { sec80C: 150000 },
        },
        name: "FY 2026-27 Assessment",
      });

    const dash = await request(app)
      .get("/api/dashboard/summary?taxYear=2026-27")
      .set("x-test-clerk-user", cookies);

    expect(dash.status).toBe(200);
    expect(dash.body.data.hasData).toBe(true);
    expect(dash.body.data.profileCompletion.percent).toBe(100);
    expect(dash.body.data.taxSummary.hasCalculation).toBe(true);
    expect(dash.body.data.taxSummary.tdsPaid).toBe(42000);
    expect(dash.body.data.taxSummary.advanceTaxPaid).toBe(8000);
    expect(dash.body.data.taxSummary.taxAlreadyPaid).toBe(50000);
    expect(dash.body.data.taxSummary.netPayableOrRefund).toBe(
      dash.body.data.taxSummary.estimatedTaxLiability - 50000
    );
  });
});
