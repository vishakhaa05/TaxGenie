import { Request, Response } from "express";
import { asyncHandler } from "../middlewares/asyncHandler.middleware";
import { HTTPSTATUS } from "../config/http.config";
import { upsertTaxProfileSchema } from "../validators/tax-profile.validator";
import {
  getTaxProfileService,
  upsertTaxProfileService,
} from "../services/tax-profile.service";

export const getTaxProfileController = asyncHandler(async (req: Request, res: Response) => {
  const userId = String(req.user?._id || req.user?.id || "");
  const profile = await getTaxProfileService(userId);

  return res.status(HTTPSTATUS.OK).json({
    success: true,
    data: { profile },
  });
});

export const upsertTaxProfileController = asyncHandler(async (req: Request, res: Response) => {
  const userId = String(req.user?._id || req.user?.id || "");
  const parsed = upsertTaxProfileSchema.parse(req.body);
  const profile = await upsertTaxProfileService(userId, parsed);

  return res.status(HTTPSTATUS.OK).json({
    success: true,
    data: {
      profile,
      message: "Financial tax profile updated successfully.",
    },
  });
});
