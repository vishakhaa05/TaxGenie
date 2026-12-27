import { Request, Response } from "express";
import { verifyWebhook } from "@clerk/express/webhooks";
import {
  deleteUserAndAllDataByClerkId,
  upsertUserFromClerk,
} from "../utils/localStore";

const processedWebhookIds = new Set<string>();
const MAX_PROCESSED_WEBHOOK_IDS = 1000;

function extractClerkPrimaryEmail(data: Record<string, any>): string | undefined {
  const emailList = Array.isArray(data.email_addresses) ? data.email_addresses : [];
  const primaryId = data.primary_email_address_id;
  const primary =
    emailList.find((e: any) => e?.id === primaryId) || emailList[0];
  return typeof primary?.email_address === "string"
    ? primary.email_address.toLowerCase().trim()
    : undefined;
}

function extractClerkEmailVerified(data: Record<string, any>): boolean {
  const emailList = Array.isArray(data.email_addresses) ? data.email_addresses : [];
  const primaryId = data.primary_email_address_id;
  const primary =
    emailList.find((e: any) => e?.id === primaryId) || emailList[0];
  return primary?.verification?.status === "verified" || true;
}

function extractClerkName(data: Record<string, any>): string | undefined {
  const fullName = [data.first_name, data.last_name]
    .filter((p) => typeof p === "string" && p.trim().length > 0)
    .join(" ")
    .trim();
  if (fullName) return fullName;
  if (typeof data.username === "string" && data.username.trim()) {
    return data.username.trim();
  }
  return undefined;
}

export async function clerkWebhookController(req: Request, res: Response): Promise<any> {
  let evt: any;
  try {
    evt = await verifyWebhook(req);
  } catch {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_WEBHOOK_SIGNATURE",
        message: "Webhook signature verification failed.",
      },
    });
  }

  const svixIdHeader = req.headers["svix-id"];
  const svixId = Array.isArray(svixIdHeader) ? svixIdHeader[0] : svixIdHeader;

  if (svixId && processedWebhookIds.has(svixId)) {
    return res.status(200).json({ success: true, deduplicated: true });
  }

  const eventType = evt?.type;
  const data = evt?.data || {};
  const clerkUserId = typeof data.id === "string" ? data.id : "";

  if (!clerkUserId) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_WEBHOOK_PAYLOAD",
        message: "Missing Clerk user ID in webhook payload.",
      },
    });
  }

  if (eventType === "user.created" || eventType === "user.updated") {
    const email = extractClerkPrimaryEmail(data);
    const name = extractClerkName(data);
    const profilePicture = typeof data.image_url === "string" ? data.image_url : null;
    const isEmailVerified = extractClerkEmailVerified(data);

    await upsertUserFromClerk({
      clerkUserId,
      ...(email ? { email } : {}),
      ...(name ? { name } : {}),
      profilePicture,
      isEmailVerified,
    });
  } else if (eventType === "user.deleted") {
    await deleteUserAndAllDataByClerkId(clerkUserId);
  }

  if (svixId) {
    if (processedWebhookIds.size >= MAX_PROCESSED_WEBHOOK_IDS) {
      processedWebhookIds.clear();
    }
    processedWebhookIds.add(svixId);
  }

  return res.status(200).json({ success: true, eventType });
}

export function clearProcessedWebhookIdsForTesting() {
  processedWebhookIds.clear();
}
