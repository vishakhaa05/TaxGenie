import { vi } from "vitest";
import { upsertUserFromClerk } from "../../utils/localStore";

/**
 * Shared test helper for Clerk getAuth() mocking in backend integration tests.
 * Reads 'x-test-clerk-user' header when present to simulate different signed-in Clerk users.
 */
export function setupClerkTestAuthMock() {
  vi.mock("@clerk/express", async () => {
    const actual = await vi.importActual<typeof import("@clerk/express")>("@clerk/express");
    return {
      ...actual,
      clerkMiddleware: () => (_req: any, _res: any, next: any) => next(),
      getAuth: (req: any) => {
        const testUserId = req?.headers?.["x-test-clerk-user"];
        if (typeof testUserId === "string" && testUserId.trim().length > 0) {
          return {
            isAuthenticated: true,
            userId: testUserId.trim(),
            sessionId: `sess_${testUserId.trim()}`,
          };
        }
        return {
          isAuthenticated: false,
          userId: null,
          sessionId: null,
        };
      },
    };
  });
}

export async function createClerkTestHeaders(
  clerkUserId: string,
  name: string,
  email: string
): Promise<Record<string, string>> {
  await upsertUserFromClerk({
    clerkUserId,
    name,
    email,
    isEmailVerified: true,
  });
  return {
    "x-test-clerk-user": clerkUserId,
    "x-requested-with": "XMLHttpRequest",
    "x-taxgenie-csrf": "1",
  };
}
