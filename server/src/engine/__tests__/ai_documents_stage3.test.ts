import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { app } from "../../../index";
import { emailService } from "../../services/email.service";
import { resetLocalStoreForTesting } from "../../utils/localStore";

const csrfHeaders = {
  "X-Requested-With": "XMLHttpRequest",
  "X-TaxGenie-CSRF": "1",
};

describe("Stage 3 AI Tax Assistant & Document Intelligence Integration Tests", () => {
  let userACookie: string[] = [];
  let userBCookie: string[] = [];

  beforeAll(async () => {
    resetLocalStoreForTesting();
    emailService.clearCapturedEmails();

    // Register & verify User A
    await request(app).post("/api/auth/register").set(csrfHeaders).send({
      name: "Stage Three User A",
      email: "stage3a@example.com",
      password: "TaxGenie#Stage3UserA",
    });
    const otpA = emailService.getCapturedEmails("stage3a@example.com").pop()?.text.match(/\b(\d{6})\b/)?.[1] || "";
    await request(app).post("/api/auth/verify-otp").set(csrfHeaders).send({
      email: "stage3a@example.com",
      otp: otpA,
    });
    const loginA = await request(app).post("/api/auth/login").set(csrfHeaders).send({
      email: "stage3a@example.com",
      password: "TaxGenie#Stage3UserA",
    });
    userACookie = (loginA.headers["set-cookie"] as unknown as string[]) || [];

    // Register & verify User B
    await request(app).post("/api/auth/register").set(csrfHeaders).send({
      name: "Stage Three User B",
      email: "stage3b@example.com",
      password: "TaxGenie#Stage3UserB",
    });
    const otpB = emailService.getCapturedEmails("stage3b@example.com").pop()?.text.match(/\b(\d{6})\b/)?.[1] || "";
    await request(app).post("/api/auth/verify-otp").set(csrfHeaders).send({
      email: "stage3b@example.com",
      otp: otpB,
    });
    const loginB = await request(app).post("/api/auth/login").set(csrfHeaders).send({
      email: "stage3b@example.com",
      password: "TaxGenie#Stage3UserB",
    });
    userBCookie = (loginB.headers["set-cookie"] as unknown as string[]) || [];
  });

  describe("1. AI Conversations, Tool Execution, Consent & Streaming", () => {
    let conversationId = "";

    it("creates a persistent conversation and runs deterministic tax tool for salary question", async () => {
      const createRes = await request(app)
        .post("/api/ai-advisor/conversations")
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .send({ title: "Salary FY 2026-27", financialYear: "2026-27" });

      expect(createRes.status).toBe(201);
      conversationId = createRes.body.data.id;
      expect(conversationId).toBeTruthy();

      const chatRes = await request(app)
        .post("/api/ai-advisor/chat")
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .send({
          question: "How much income tax on a ₹15 lakh salary?",
          conversationId,
        });

      expect(chatRes.status).toBe(200);
      expect(chatRes.body.success).toBe(true);
      expect(chatRes.body.conversationId).toBe(conversationId);
      expect(chatRes.body.consentUsed).toBe(false);
      expect(Array.isArray(chatRes.body.citations)).toBe(true);
      expect(chatRes.body.toolCalls?.some((t: any) => t.name === "calculate_income_tax")).toBe(true);
      expect(chatRes.body.disclaimer).toContain("Estimates only");
    });

    it("enforces IDOR protection on conversations and enables consentUsed only after explicit consent", async () => {
      // User B cannot view User A's conversation
      const idorRes = await request(app)
        .get(`/api/ai-advisor/conversations/${conversationId}`)
        .set("Cookie", userBCookie);
      expect(idorRes.status).toBe(404);

      // Enable consent for User A
      await request(app)
        .put("/api/tax-profile")
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .send({ aiDocumentConsent: true, employmentType: "salaried", tdsPaid: 45000 });

      const streamRes = await request(app)
        .post("/api/ai-advisor/chat/stream")
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .send({
          question: "Calculate 18% GST on ₹50,000",
          conversationId,
        });

      expect(streamRes.status).toBe(200);
      expect(streamRes.headers["content-type"]).toContain("text/event-stream");
      expect(streamRes.text).toContain('"type":"chunk"');
      expect(streamRes.text).toContain('"consentUsed":true');
      expect(streamRes.text).toContain("calculate_gst");
    });
  });

  describe("2. Document Intelligence Pipeline, Validation & Review", () => {
    let docId = "";

    it("rejects spoofed files whose header does not match PDF signature", async () => {
      const res = await request(app)
        .post("/api/documents/upload")
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .attach("file", Buffer.from("NOT A REAL PDF FILE"), {
          filename: "fake.pdf",
          contentType: "application/pdf",
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_PDF");
    });

    it("extracts CSV totals, flags duplicates, stops at review_required, and syncs confirmed TDS", async () => {
      const csvContent = "InvoiceNo,Taxable,CGST,SGST,Total,TDS\nINV-101,10000,900,900,11800,1000\nINV-102,20000,1800,1800,23600,2000\n";

      const upload1 = await request(app)
        .post("/api/documents/upload")
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .field("documentType", "form_16")
        .field("financialYear", "2026-27")
        .attach("file", Buffer.from(csvContent, "utf-8"), {
          filename: "form16_summary.csv",
          contentType: "text/csv",
        });

      expect(upload1.status).toBe(201);
      docId = upload1.body.data.id;
      expect(upload1.body.data.status).toBe("review_required");
      expect(upload1.body.data.extractedFields.rowCount).toBe(2);
      expect(upload1.body.data.extractedFields.tdsDeducted).toBe(3000);
      expect(upload1.body.data.duplicateOfId).toBeNull();

      // Upload duplicate identical bytes
      const upload2 = await request(app)
        .post("/api/documents/upload")
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .attach("file", Buffer.from(csvContent, "utf-8"), {
          filename: "form16_summary_copy.csv",
          contentType: "text/csv",
        });

      expect(upload2.status).toBe(201);
      expect(upload2.body.data.duplicateOfId).toBe(docId);

      // User B cannot access or review User A's document
      const idorDoc = await request(app)
        .get(`/api/documents/${docId}`)
        .set("Cookie", userBCookie);
      expect(idorDoc.status).toBe(404);

      // User A reviews, corrects TDS, and applies to TaxProfile
      const reviewRes = await request(app)
        .patch(`/api/documents/${docId}/review`)
        .set("Cookie", userACookie)
        .set(csrfHeaders)
        .send({
          verifiedFields: { tdsDeducted: 72500, grossSalary: 1450000 },
          reviewNotes: "Verified against Form 16 Part A",
          applyToProfile: true,
        });

      expect(reviewRes.status).toBe(200);
      expect(reviewRes.body.data.status).toBe("completed");
      expect(reviewRes.body.data.verifiedFields.tdsDeducted).toBe(72500);

      // Profile TDS should reflect confirmed value
      const profileRes = await request(app).get("/api/tax-profile").set("Cookie", userACookie);
      expect(profileRes.status).toBe(200);
      expect(profileRes.body.data.profile.tdsPaid).toBe(72500);

      // Delete document cleans up cleanly
      const delRes = await request(app)
        .delete(`/api/documents/${docId}`)
        .set("Cookie", userACookie)
        .set(csrfHeaders);
      expect(delRes.status).toBe(200);
    });
  });
});
