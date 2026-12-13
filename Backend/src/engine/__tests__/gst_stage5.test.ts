import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app } from "../../../index";
import { emailService } from "../../services/email.service";
import { resetLocalStoreForTesting } from "../../utils/localStore";
import { generateTestGstin } from "../gst/gstin";

const SUPPLIER_1_GSTIN = generateTestGstin("27", "AABCU9603R", "1");
const SUPPLIER_2_GSTIN = generateTestGstin("29", "AAACR5055K", "1");

const csrfHeaders = {
  "X-Requested-With": "XMLHttpRequest",
  "X-TaxGenie-CSRF": "1",
};

describe("Stage 5 GST Registers, ITC Reconciliation & HSN/SAC Integration Tests", () => {
  let userCookie: string[] = [];
  let userBCookie: string[] = [];

  beforeAll(async () => {
    resetLocalStoreForTesting();
    emailService.clearCapturedEmails();

    await request(app).post("/api/auth/register").set(csrfHeaders).send({
      name: "Stage Five Biz",
      email: "stage5a@example.com",
      password: "TaxGenie#Stage5Biz",
    });
    const otpA = emailService.getCapturedEmails("stage5a@example.com").pop()?.text.match(/\b(\d{6})\b/)?.[1] || "";
    await request(app).post("/api/auth/verify-otp").set(csrfHeaders).send({ email: "stage5a@example.com", otp: otpA });
    const loginA = await request(app).post("/api/auth/login").set(csrfHeaders).send({
      email: "stage5a@example.com",
      password: "TaxGenie#Stage5Biz",
    });
    userCookie = (loginA.headers["set-cookie"] as unknown as string[]) || [];

    await request(app).post("/api/auth/register").set(csrfHeaders).send({
      name: "Stage Five Other",
      email: "stage5b@example.com",
      password: "TaxGenie#Stage5Other",
    });
    const otpB = emailService.getCapturedEmails("stage5b@example.com").pop()?.text.match(/\b(\d{6})\b/)?.[1] || "";
    await request(app).post("/api/auth/verify-otp").set(csrfHeaders).send({ email: "stage5b@example.com", otp: otpB });
    const loginB = await request(app).post("/api/auth/login").set(csrfHeaders).send({
      email: "stage5b@example.com",
      password: "TaxGenie#Stage5Other",
    });
    userBCookie = (loginB.headers["set-cookie"] as unknown as string[]) || [];
  }, 25000);

  it("imports purchase + GSTR-2B registers, detects exact/partial/missing/duplicate, and requires manual confirmation before ITC confirmation", async () => {
    // Purchase Register entries
    const pRes = await request(app)
      .post("/api/gst/registers/import")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({
        entryType: "purchase",
        entries: [
          {
            supplierName: "Apex Cloud Pvt Ltd",
            supplierGstin: SUPPLIER_1_GSTIN,
            invoiceNumber: "INV/2026/001",
            invoiceDate: "2026-04-10",
            taxableValue: 10000,
            cgst: 900,
            sgst: 900,
            igst: 0,
          },
          {
            supplierName: "Apex Cloud Pvt Ltd",
            supplierGstin: SUPPLIER_1_GSTIN,
            invoiceNumber: "INV-2026-002",
            invoiceDate: "2026-04-15",
            taxableValue: 20000,
            igst: 3600,
          },
          {
            supplierName: "Missing Supplier",
            supplierGstin: SUPPLIER_2_GSTIN,
            invoiceNumber: "SUP-99",
            invoiceDate: "2026-04-18",
            taxableValue: 5000,
            igst: 900,
          },
        ],
      });

    expect(pRes.status).toBe(201);
    expect(pRes.body.data.insertedCount).toBe(3);

    // GSTR-2B import: 001 exact match (formatted differently as INV2026001!), 002 partial mismatch, and extra 2B-only invoice
    const gRes = await request(app)
      .post("/api/gst/registers/import")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({
        entryType: "gstr2b",
        entries: [
          {
            supplierName: "Apex Cloud Pvt Ltd",
            supplierGstin: SUPPLIER_1_GSTIN,
            invoiceNumber: "INV2026001",
            invoiceDate: "2026-04-10",
            taxableValue: 10000,
            cgst: 900,
            sgst: 900,
          },
          {
            supplierName: "Apex Cloud Pvt Ltd",
            supplierGstin: SUPPLIER_1_GSTIN,
            invoiceNumber: "INV-2026-002",
            invoiceDate: "2026-04-15",
            taxableValue: 18000, // Mismatch vs 20,000 in books
            igst: 3240,
          },
          {
            supplierName: "Portal Vendor",
            supplierGstin: SUPPLIER_1_GSTIN,
            invoiceNumber: "B2B-ONLY-55",
            invoiceDate: "2026-04-20",
            taxableValue: 4000,
            cgst: 360,
            sgst: 360,
          },
        ],
      });

    expect(gRes.status).toBe(201);

    const recRes = await request(app)
      .post("/api/gst/reconcile")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({});

    expect(recRes.status).toBe(200);
    const { summary, items } = recRes.body.data;
    expect(summary.exactMatched).toBe(1);
    expect(summary.partialMatched).toBe(1);
    expect(summary.missingIn2b).toBe(1);
    expect(summary.missingInBooks).toBe(1);
    // Unapproved suggested matches must NOT inflate confirmed ITC yet!
    expect(summary.confirmedItcAmount).toBe(0);
    expect(summary.suggestedItcAmount).toBe(1800);

    const exactItem = items.find((i: any) => i.status === "exact_match");
    expect(exactItem).toBeDefined();

    // Approve exact match manually
    const approveRes = await request(app)
      .patch("/api/gst/reconcile/confirm")
      .set("Cookie", userCookie)
      .set(csrfHeaders)
      .send({
        purchaseId: exactItem.purchaseId,
        gstr2bId: exactItem.gstr2bId,
        action: "confirm",
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe("confirmed");

    // Dashboard now reflects 1,800 confirmed ITC
    const dashRes = await request(app).get("/api/gst/dashboard").set("Cookie", userCookie);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.confirmedItc).toBe(1800);

    // IDOR: User B cannot delete User A's register entry
    const idorDel = await request(app)
      .delete(`/api/gst/registers/${exactItem.purchaseId}`)
      .set("Cookie", userBCookie)
      .set(csrfHeaders);
    expect(idorDel.status).toBe(404);
  });

  it("provides non-authoritative HSN/SAC suggestion clearly marked for review", async () => {
    const res = await request(app)
      .post("/api/gst/hsn-suggest")
      .send({ description: "Annual SaaS cloud software development subscription" });

    expect(res.status).toBe(200);
    expect(res.body.data.suggestedCode).toBe("998314");
    expect(res.body.data.authoritative).toBe(false);
    expect(res.body.data.reviewStatus).toBe("review_required");
  });
});
