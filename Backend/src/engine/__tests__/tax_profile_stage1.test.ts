import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app } from "../../../index";
import { emailService } from "../../services/email.service";
import { resetLocalStoreForTesting } from "../../utils/localStore";

describe("Stage 1 Tax Profile & Smart Dashboard Integration Tests", () => {
  const csrfHeader = { "x-requested-with": "XMLHttpRequest" };
  let cookies: string[] = [];

  beforeAll(async () => {
    resetLocalStoreForTesting();
    emailService.clearCapturedEmails();

    const email = "stage1.taxpayer@example.com";
    await request(app)
      .post("/api/auth/register")
      .set(csrfHeader)
      .send({
        name: "Ananya Verma",
        email,
        password: "StrongPassword@2026",
      });

    const otpMail = emailService.getCapturedEmails(email).pop();
    const otpMatch = otpMail?.text.match(/\b(\d{6})\b/);
    const otp = otpMatch?.[1] || "";

    await request(app)
      .post("/api/auth/verify-otp")
      .set(csrfHeader)
      .send({ email, otp });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set(csrfHeader)
      .send({ email, password: "StrongPassword@2026" });

    cookies = (loginRes.headers["set-cookie"] as unknown as string[]) || [];
  }, 25000);

  it("rejects unauthenticated access to /api/tax-profile", async () => {
    const res = await request(app).get("/api/tax-profile");
    expect(res.status).toBe(401);
  });

  it("retrieves default profile and persists tax profile updates", async () => {
    const initial = await request(app)
      .get("/api/tax-profile")
      .set("Cookie", cookies);

    expect(initial.status).toBe(200);
    expect(initial.body.data.profile.fullName).toBe("Ananya Verma");
    expect(initial.body.data.profile.completionPercent).toBeLessThan(100);

    const updated = await request(app)
      .put("/api/tax-profile")
      .set(csrfHeader)
      .set("Cookie", cookies)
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
      .set("Cookie", cookies)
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
      .set("Cookie", cookies);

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
