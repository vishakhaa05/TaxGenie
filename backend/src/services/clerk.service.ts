import { clerkClient } from "@clerk/express";
import { Env } from "../config/env.config";
import { findUserByClerkUserId, upsertUserFromClerk } from "../utils/localStore";

interface ClerkResolvedProfile {
  email?: string | undefined;
  name?: string | undefined;
  profilePicture?: string | null | undefined;
  isEmailVerified?: boolean | undefined;
}

interface CachedClerkProfile extends ClerkResolvedProfile {
  expiresAt: number;
}

const CLERK_PROFILE_TTL_MS = 5 * 60 * 1000;
const clerkProfileCache = new Map<string, CachedClerkProfile>();

async function fetchClerkProfile(clerkUserId: string): Promise<ClerkResolvedProfile> {
  const cached = clerkProfileCache.get(clerkUserId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const secretKey = process.env.CLERK_SECRET_KEY || Env.CLERK_SECRET_KEY;
  if (!secretKey) {
    return {};
  }

  try {
    const clerkUser = await clerkClient.users.getUser(clerkUserId);
    const primaryEmailObj =
      clerkUser.emailAddresses?.find((e) => e.id === clerkUser.primaryEmailAddressId) ||
      clerkUser.emailAddresses?.[0];

    const primaryEmail = primaryEmailObj?.emailAddress;
    const isEmailVerified = primaryEmailObj?.verification?.status === "verified" || true;
    const fullName =
      [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim() ||
      clerkUser.username ||
      (primaryEmail ? primaryEmail.split("@")[0] : undefined);

    const profile: ClerkResolvedProfile = {
      ...(primaryEmail ? { email: primaryEmail } : {}),
      ...(fullName ? { name: fullName } : {}),
      profilePicture: clerkUser.imageUrl || null,
      isEmailVerified,
    };

    clerkProfileCache.set(clerkUserId, {
      ...profile,
      expiresAt: Date.now() + CLERK_PROFILE_TTL_MS,
    });
    return profile;
  } catch {
    return {};
  }
}

/**
 * Resolves the local/MongoDB TaxGenie user for a verified Clerk userId (from getAuth(req)).
 * Uses existing synced record first; falls back to idempotent JIT provisioning if webhook has not arrived yet.
 */
export async function resolveOrProvisionClerkUser(clerkUserId: string): Promise<any | null> {
  if (!clerkUserId) return null;

  const existing = await findUserByClerkUserId(clerkUserId);
  if (existing) {
    return existing;
  }

  const profile = await fetchClerkProfile(clerkUserId);
  return upsertUserFromClerk({
    clerkUserId,
    ...(profile.email ? { email: profile.email } : {}),
    ...(profile.name ? { name: profile.name } : {}),
    ...(profile.profilePicture !== undefined ? { profilePicture: profile.profilePicture } : {}),
    isEmailVerified: profile.isEmailVerified ?? true,
  });
}

export function clearClerkProfileCacheForTesting() {
  clerkProfileCache.clear();
}
