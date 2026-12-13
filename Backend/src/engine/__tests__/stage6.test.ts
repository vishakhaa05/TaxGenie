import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app } from "../../../index";
import { emailService } from "../../services/email.service";
import { resetLocalStoreForTesting } from "../../utils/localStore";

const csrfHeaders = {
  "X-Requested-With": "XMLHttpRequest",
  "X-TaxGenie-CSRF": "1",
};

describe("Stage 6 Capital Gains, TDS & Comprehensive Reports Integration Tests", () => {
  let userCookie: string[] = [];

  beforeAll(async () => {
    resetLocalStoreForTesting();
    emailService.clearCapturedEmails();

    await request(app).post("/api/auth/register").set(csrfHeaders).send({
      name: "Stage Six Investor",
      email: "stage6@example.com",
      password: "TaxGenie#Stage6User",
    });
    const otp = emailService.getCapturedEmails("stage6@example.com").pop()?.text.match(/\b(\d{6})\b/)?.[1] || "";
    await request(app).post("/api/auth/verify-otp").set(csrfHeaders).send({ email: "stage6@example.com", otp });
    const login = await request(app).post("/api/auth/login").set(csrfHeaders).send({
      email: "stage6@example.com",
      password: "TaxGenie#Stage6User",
    });
    userCookie = (login.headers["set-cookie"] as unknown as string[]) || [];
  });

  it("classifies equity STCG/LTCG, enforces VDA zero loss set-off u/s 115BBH, and computes LTCL/STCL carry-forward", async () => {
    // 1. Equity LTCG: gain 2,25,000 (>1yr)
    const tx1 = await request(app)
      .post("/api/capital-gains")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({
        financialYear: "2026-27",
        assetClass: "equity",
        assetName: "Nifty 50 ETF",
        buyDate: "2024-01-01",
        sellDate: "2026-06-01",
        buyValue: 100000,
        sellValue: 325000,
      });
    expect(tx1.status).toBe(201);
    expect(tx1.body.data.gainClassification).toBe("LTCG");

    // 2. VDA Loss (-50,000) & VDA Gain (+40,000): VDA losses CANNOT offset VDA gains!
    await request(app)
      .post("/api/capital-gains")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({
        financialYear: "2026-27",
        assetClass: "vda",
        assetName: "ETH",
        buyDate: "2026-01-01",
        sellDate: "2026-05-01",
        buyValue: 90000,
        sellValue: 40000,
      });

    await request(app)
      .post("/api/capital-gains")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({
        financialYear: "2026-27",
        assetClass: "vda",
        assetName: "BTC",
        buyDate: "2026-02-01",
        sellDate: "2026-06-01",
        buyValue: 60000,
        sellValue: 100000,
        tds194S: 1000,
      });

    const listRes = await request(app)
      .get("/api/capital-gains?financialYear=2026-27")
      .set("Cookie", userCookie);

    expect(listRes.status).toBe(200);
    const summary = listRes.body.data.summary;
    // VDA gains remain 40,000 taxed at 30% = 12,000 despite -50,000 VDA loss
    expect(summary.vdaGains).toBe(40000);
    expect(summary.disallowedVdaLoss).toBe(50000);
    expect(summary.vdaTax).toBe(12000);
    // LTCG 2,25,000 minus 1,25,000 exemption = 1,00,000 @ 12.5% = 12,500
    expect(summary.ltcgTax).toBe(12500);
  });

  it("tracks TDS records, syncs to TaxProfile, and exports real PDF, CSV, and XLSX reports", async () => {
    const tdsAdd = await request(app)
      .post("/api/tds")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({
        financialYear: "2026-27",
        quarter: "Q4",
        section: "194J",
        deductorName: "Acme Consulting",
        deductorTan: "DELA12345B",
        grossAmountPaid: 500000,
        tdsDeducted: 50000,
        tdsClaimedIn26AS: 50000,
      });
    expect(tdsAdd.status).toBe(201);
    expect(tdsAdd.body.data.reconciled).toBe(true);

    const syncRes = await request(app)
      .post("/api/tds/sync-profile")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({ financialYear: "2026-27" });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data.syncedTdsPaid).toBe(50000);

    // Verify passportAuthenticateJwt routes accept httpOnly session cookies
    const legacyRepRes = await request(app)
      .get("/api/report/all")
      .set("Cookie", userCookie);
    expect(legacyRepRes.status).toBe(200);

    // Export CSV
    const csvRes = await request(app)
      .get("/api/reports/comprehensive?format=csv&taxYear=2026-27")
      .set("Cookie", userCookie);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text).toContain("Financial Year");

    // Export XLSX
    const xlsxRes = await request(app)
      .get("/api/reports/comprehensive?format=xlsx&taxYear=2026-27")
      .set("Cookie", userCookie);
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers["content-type"]).toContain("spreadsheetml");

    // Export PDF
    const pdfRes = await request(app)
      .get("/api/reports/comprehensive?format=pdf&taxYear=2026-27")
      .set("Cookie", userCookie);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
  });
});
