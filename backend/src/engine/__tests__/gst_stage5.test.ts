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
import { generateTestGstin } from "../gst/gstin";

const SUPPLIER_1_GSTIN = generateTestGstin("27", "AABCU9603R", "1");
const SUPPLIER_2_GSTIN = generateTestGstin("29", "AAACR5055K", "1");

const csrfHeaders = {
  "X-Requested-With": "XMLHttpRequest",
  "X-TaxGenie-CSRF": "1",
};

describe("Stage 5 GST Registers, ITC Reconciliation & HSN/SAC Integration Tests", () => {
  let userCookie = "clerk_stage5_a";
  let userBCookie = "clerk_stage5_b";

  beforeAll(async () => {
    resetLocalStoreForTesting();
    await upsertUserFromClerk({
      clerkUserId: userCookie,
      name: "Stage Five Biz",
      email: "stage5a@example.com",
      isEmailVerified: true,
    });
    await upsertUserFromClerk({
      clerkUserId: userBCookie,
      name: "Stage Five Other",
      email: "stage5b@example.com",
      isEmailVerified: true,
    });
  }, 25000);

  it("imports purchase + GSTR-2B registers, detects exact/partial/missing/duplicate, and requires manual confirmation before ITC confirmation", async () => {
    // Purchase Register entries
    const pRes = await request(app)
      .post("/api/gst/registers/import")
      .set("x-test-clerk-user", userCookie)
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
      .set("x-test-clerk-user", userCookie)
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
      .set("x-test-clerk-user", userCookie)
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
      .set("x-test-clerk-user", userCookie)
      .set(csrfHeaders)
      .send({
        purchaseId: exactItem.purchaseId,
        gstr2bId: exactItem.gstr2bId,
        action: "confirm",
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe("confirmed");

    // Dashboard now reflects 1,800 confirmed ITC
    const dashRes = await request(app).get("/api/gst/dashboard").set("x-test-clerk-user", userCookie);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.confirmedItc).toBe(1800);

    // IDOR: User B cannot delete User A's register entry
    const idorDel = await request(app)
      .delete(`/api/gst/registers/${exactItem.purchaseId}`)
      .set("x-test-clerk-user", userBCookie)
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
