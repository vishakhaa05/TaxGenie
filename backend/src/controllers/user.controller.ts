import { Request, Response } from "express";
import { asyncHandler } from "../middlewares/asyncHandler.middleware";
import { HTTPSTATUS } from "../config/http.config";
import {
  updateProfileSchema,
  deleteAccountSchema,
} from "../validators/user.validator";
import {
  deleteUserAndAllData,
  findUserById,
  updateUser,
} from "../utils/localStore";
import { clerkClient } from "@clerk/express";
import { Env } from "../config/env.config";

export const getCurrentUserController = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  return res.status(HTTPSTATUS.OK).json({
    success: true,
    data: {
      user:
        user && typeof (user as any).omitPassword === "function"
          ? (user as any).omitPassword()
          : user,
    },
  });
});

export const updateProfileController = asyncHandler(async (req: Request, res: Response) => {
  const userId = String(req.user?._id || req.user?.id || "");
  const body = updateProfileSchema.parse(req.body);

  const existing = await findUserById(userId);
  if (!existing) {
    return res.status(HTTPSTATUS.NOT_FOUND).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." },
    });
  }

  const updates: Record<string, any> = {};
  if (body.name !== undefined) updates.name = body.name.trim();
  if (body.language !== undefined) updates.language = body.language;
  if (body.theme !== undefined) updates.theme = body.theme;
  if (body.defaultState !== undefined) updates.defaultState = body.defaultState;
  if (body.ageGroup !== undefined) updates.ageGroup = body.ageGroup;

  const updated = await updateUser(userId, updates);
  const safeUser =
    updated && typeof updated.omitPassword === "function"
      ? updated.omitPassword()
      : updated;

  return res.status(HTTPSTATUS.OK).json({
    success: true,
    data: {
      ...safeUser,
      user: safeUser,
      message: "Profile preferences updated successfully.",
    },
  });
});

export const deleteAccountController = asyncHandler(async (req: Request, res: Response) => {
  const userId = String(req.user?._id || req.user?.id || "");
  const body = deleteAccountSchema.parse(req.body || {});

  if (body.confirmText && body.confirmText !== "DELETE") {
    return res.status(HTTPSTATUS.BAD_REQUEST).json({
      success: false,
      error: {
        code: "INVALID_CONFIRMATION",
        message: "Type DELETE to confirm account deletion.",
      },
    });
  }

  const user = await findUserById(userId);
  if (!user) {
    return res.status(HTTPSTATUS.NOT_FOUND).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." },
    });
  }

  await deleteUserAndAllData(userId);

  const clerkUserId = user.clerkUserId || user.clerkId;
  if (clerkUserId && (process.env.CLERK_SECRET_KEY || Env.CLERK_SECRET_KEY)) {
    try {
      await clerkClient.users.deleteUser(clerkUserId);
    } catch {
      // Clerk deletion may already be initiated or run via webhook
    }
  }

  return res.status(HTTPSTATUS.OK).json({
    success: true,
    data: {
      success: true,
      message: "Your account and all associated data have been permanently deleted.",
    },
  });
});
