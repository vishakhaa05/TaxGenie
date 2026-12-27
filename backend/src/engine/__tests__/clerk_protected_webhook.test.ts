import crypto from "crypto";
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
import {
  createUser,
  findUserByClerkUserId,
  resetLocalStoreForTesting,
  upsertUserFromClerk,
} from "../../utils/localStore";
import { clearProcessedWebhookIdsForTesting } from "../../controllers/webhook.controller";

const TEST_WEBHOOK_SECRET_RAW = "test_signing_secret_32_bytes_key";
const TEST_WEBHOOK_SECRET = `whsec_${Buffer.from(TEST_WEBHOOK_SECRET_RAW).toString("base64")}`;

function signSvixWebhook(payload: string, svixId: string, timestampSec: string): string {
  const toSign = `${svixId}.${timestampSec}.${payload}`;
  const sig = crypto
    .createHmac("sha256", Buffer.from(TEST_WEBHOOK_SECRET_RAW))
    .update(toSign)
    .digest("base64");
  return `v1,${sig}`;
}

describe("Clerk Protected Routes, Ownership & Idempotent Webhook Verification", () => {
  const csrfHeaders = {
    "x-requested-with": "XMLHttpRequest",
    "x-taxgenie-csrf": "1",
  };

  beforeAll(() => {
    process.env.CLERK_WEBHOOK_SIGNING_SECRET = TEST_WEBHOOK_SECRET;
    process.env.CLERK_SECRET_KEY = "sk_test_mock_key";
    resetLocalStoreForTesting();
    clearProcessedWebhookIdsForTesting();
  });

  it("returns 401 on every private route when unauthenticated", async () => {
    const privateGets = [
      "/api/users/me",
      "/api/calculations",
      "/api/tax-profile",
      "/api/invoices",
      "/api/documents",
      "/api/capital-gains",
      "/api/tds",
      "/api/reports/comprehensive",
    ];

    for (const path of privateGets) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
    }
  });

  it("returns 403 when an authenticated user attempts to pass a mismatched client userId", async () => {
    await upsertUserFromClerk({
      clerkUserId: "user_clerk_alpha",
      name: "Alpha User",
      email: "alpha@example.com",
    });

    const spoofRes = await request(app)
      .post("/api/calculations")
      .set("x-test-clerk-user", "user_clerk_alpha")
      .set(csrfHeaders)
      .send({
        userId: "other_user_id_999",
        type: "income_tax",
        name: "Spoof Attempt",
        taxYear: "2026-27",
        inputs: { salaryIncome: 1200000 },
      });

    expect(spoofRes.status).toBe(403);
  });

  it("isolates data across users: User B cannot read, rename, or delete User A calculations", async () => {
    await upsertUserFromClerk({
      clerkUserId: "user_clerk_a",
      name: "User A",
      email: "usera@example.com",
    });
    await upsertUserFromClerk({
      clerkUserId: "user_clerk_b",
      name: "User B",
      email: "userb@example.com",
    });

    const createRes = await request(app)
      .post("/api/calculations")
      .set("x-test-clerk-user", "user_clerk_a")
      .set(csrfHeaders)
      .send({
        type: "income_tax",
        name: "User A Tax Plan",
        taxYear: "2026-27",
        inputs: { salaryIncome: 1500000, ageGroup: "below60", taxYear: "2026-27" },
      });
    expect(createRes.status).toBe(201);
    const calcId = createRes.body.data._id || createRes.body.data.id;

    const getOther = await request(app)
      .get(`/api/calculations/${calcId}`)
      .set("x-test-clerk-user", "user_clerk_b");
    expect(getOther.status).toBe(404);

    const renameOther = await request(app)
      .patch(`/api/calculations/${calcId}`)
      .set("x-test-clerk-user", "user_clerk_b")
      .set(csrfHeaders)
      .send({ name: "Hijacked" });
    expect(renameOther.status).toBe(404);

    const delOther = await request(app)
      .delete(`/api/calculations/${calcId}`)
      .set("x-test-clerk-user", "user_clerk_b")
      .set(csrfHeaders);
    expect(delOther.status).toBe(404);
  });

  it("rejects invalid webhook signatures with 400 and handles user.created, user.updated, user.deleted idempotently via verifyWebhook", async () => {
    // Seed a legacy pre-Clerk user with matching email to confirm safe migration linking
    const legacyUser = await createUser({
      name: "Legacy Taxpayer",
      email: "migrate.me@example.com",
      isEmailVerified: true,
    });
    const legacyId = String(legacyUser._id || legacyUser.id);

    const invalidRes = await request(app)
      .post("/api/webhooks/clerk")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg_invalid")
      .set("svix-timestamp", String(Math.floor(Date.now() / 1000)))
      .set("svix-signature", "v1,invalidSignature")
      .send(JSON.stringify({ type: "user.created", data: { id: "user_new_1" } }));
    expect(invalidRes.status).toBe(400);

    const ts = String(Math.floor(Date.now() / 1000));

    // 1. user.created signed webhook (links to legacy user by email)
    const createdBody = JSON.stringify({
      type: "user.created",
      data: {
        id: "user_clerk_migrated_1",
        first_name: "Migrated",
        last_name: "Taxpayer",
        primary_email_address_id: "em_1",
        email_addresses: [
          { id: "em_1", email_address: "migrate.me@example.com", verification: { status: "verified" } },
        ],
        image_url: "https://img.clerk.com/avatar1.png",
      },
    });
    const sigCreated = signSvixWebhook(createdBody, "msg_create_1", ts);

    const createdRes1 = await request(app)
      .post("/api/webhooks/clerk")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg_create_1")
      .set("svix-timestamp", ts)
      .set("svix-signature", sigCreated)
      .send(createdBody);
    expect(createdRes1.status).toBe(200);

    // Run twice (duplicate delivery) -> must stay idempotent
    const createdRes2 = await request(app)
      .post("/api/webhooks/clerk")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg_create_1")
      .set("svix-timestamp", ts)
      .set("svix-signature", sigCreated)
      .send(createdBody);
    expect(createdRes2.status).toBe(200);
    expect(createdRes2.body.deduplicated).toBe(true);

    const synced = await findUserByClerkUserId("user_clerk_migrated_1");
    expect(synced).not.toBeNull();
    expect(String(synced._id || synced.id)).toBe(legacyId);
    expect(synced.name).toBe("Migrated Taxpayer");

    // 2. user.updated signed webhook
    const updatedBody = JSON.stringify({
      type: "user.updated",
      data: {
        id: "user_clerk_migrated_1",
        first_name: "Updated",
        last_name: "Name",
        primary_email_address_id: "em_1",
        email_addresses: [
          { id: "em_1", email_address: "migrate.me@example.com", verification: { status: "verified" } },
        ],
        image_url: "https://img.clerk.com/avatar2.png",
      },
    });
    const sigUpdated = signSvixWebhook(updatedBody, "msg_update_1", ts);
    const updateRes = await request(app)
      .post("/api/webhooks/clerk")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg_update_1")
      .set("svix-timestamp", ts)
      .set("svix-signature", sigUpdated)
      .send(updatedBody);
    expect(updateRes.status).toBe(200);

    const afterUpdate = await findUserByClerkUserId("user_clerk_migrated_1");
    expect(afterUpdate.name).toBe("Updated Name");

    // 3. user.deleted signed webhook (run twice -> idempotent)
    const deletedBody = JSON.stringify({
      type: "user.deleted",
      data: { id: "user_clerk_migrated_1", deleted: true },
    });
    const sigDeleted1 = signSvixWebhook(deletedBody, "msg_delete_1", ts);
    const delRes1 = await request(app)
      .post("/api/webhooks/clerk")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg_delete_1")
      .set("svix-timestamp", ts)
      .set("svix-signature", sigDeleted1)
      .send(deletedBody);
    expect(delRes1.status).toBe(200);

    const sigDeleted2 = signSvixWebhook(deletedBody, "msg_delete_2", ts);
    const delRes2 = await request(app)
      .post("/api/webhooks/clerk")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg_delete_2")
      .set("svix-timestamp", ts)
      .set("svix-signature", sigDeleted2)
      .send(deletedBody);
    expect(delRes2.status).toBe(200);

    const afterDelete = await findUserByClerkUserId("user_clerk_migrated_1");
    expect(afterDelete).toBeNull();
  });
});
