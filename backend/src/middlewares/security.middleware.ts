import { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { HTTPSTATUS } from "../config/http.config";
import { resolveOrProvisionClerkUser } from "../services/clerk.service";

// Security middlewares for TaxGenie Clerk Authentication

/**
 * Ensures any client-sent userId (body/query/params) cannot spoof another user.
 * Returns 403 Forbidden if a mismatched userId is supplied.
 */
function hasMismatchedClientUserId(req: Request, clerkUserId: string, dbUserId: string): boolean {
  const candidates = [
    req.body?.userId,
    req.body?.clerkUserId,
    req.query?.userId,
    req.params?.userId,
  ].filter((v) => typeof v === "string" && v.trim().length > 0);

  for (const candidate of candidates) {
    const val = String(candidate).trim();
    if (val !== dbUserId && val !== clerkUserId) {
      return true;
    }
  }
  return false;
}

/**
 * Middleware: requireAuth
 * Enforces Clerk session authentication via getAuth(req).
 * Returns 401 if unauthenticated, 403 if forbidden/spoofed.
 * Resolves the TaxGenie DB user strictly from auth.userId (clerkUserId).
 */
function safeGetAuth(req: Request) {
  try {
    return getAuth(req);
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<any> {
  try {
    const auth = safeGetAuth(req);

    if (!auth?.isAuthenticated || !auth?.userId) {
      return res.status(HTTPSTATUS.UNAUTHORIZED).json({
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required. Please sign in.",
        },
      });
    }

    const user = await resolveOrProvisionClerkUser(auth.userId);
    if (!user) {
      return res.status(HTTPSTATUS.FORBIDDEN).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Account access is not permitted.",
        },
      });
    }

    const dbUserId = String(user._id || user.id || "");
    if (hasMismatchedClientUserId(req, auth.userId, dbUserId)) {
      return res.status(HTTPSTATUS.FORBIDDEN).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "You are not allowed to act on behalf of another user.",
        },
      });
    }

    req.user = user;
    next();
  } catch {
    return res.status(HTTPSTATUS.UNAUTHORIZED).json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Invalid or expired Clerk session.",
      },
    });
  }
}

/**
 * Middleware: optionalAuth
 * Attaches req.user when a valid Clerk session exists; proceeds as guest otherwise.
 */
export async function optionalAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const auth = safeGetAuth(req);
    if (auth?.isAuthenticated && auth?.userId) {
      const user = await resolveOrProvisionClerkUser(auth.userId);
      if (user) {
        req.user = user;
      }
    }
  } catch {
    req.user = undefined;
  }
  next();
}

/**
 * Middleware: requireCsrf
 * Preserved as a custom-header check for mutating browser requests.
 */
export function requireCsrf(req: Request, res: Response, next: NextFunction): any {
  const method = req.method.toUpperCase();
  const isStateChanging = ["POST", "PUT", "PATCH", "DELETE"].includes(method);

  if (!isStateChanging) {
    return next();
  }

  const hasAuthCookie = Boolean(req.cookies?.__session && !req.headers.authorization);
  if (hasAuthCookie) {
    const requestedWith = req.headers["x-requested-with"];
    const taxgenieCsrf = req.headers["x-taxgenie-csrf"];

    if (
      requestedWith !== "XMLHttpRequest" &&
      taxgenieCsrf !== "1" &&
      taxgenieCsrf !== "true"
    ) {
      return res.status(HTTPSTATUS.FORBIDDEN).json({
        success: false,
        error: {
          code: "CSRF_DETECTED",
          message: "Missing required custom header for state-changing request (CSRF protection).",
        },
      });
    }
  }

  next();
}

/**
 * Recursively check and sanitize against NoSQL injection
 * Rejects keys that begin with '$' or contain '.'
 */
function hasNoSqlInjection(obj: any): boolean {
  if (!obj || typeof obj !== "object") return false;

  for (const key of Object.keys(obj)) {
    if (key.startsWith("$") || key.includes(".")) {
      return true;
    }
    if (typeof obj[key] === "object" && hasNoSqlInjection(obj[key])) {
      return true;
    }
  }

  return false;
}

export function sanitizeNoSql(req: Request, res: Response, next: NextFunction): any {
  if (
    hasNoSqlInjection(req.body) ||
    hasNoSqlInjection(req.query) ||
    hasNoSqlInjection(req.params)
  ) {
    return res.status(HTTPSTATUS.BAD_REQUEST).json({
      success: false,
      error: {
        code: "INVALID_INPUT",
        message: "Invalid characters detected in request payload (NoSQL injection prevention).",
      },
    });
  }
  next();
}
