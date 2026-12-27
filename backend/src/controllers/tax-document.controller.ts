import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { TaxDocumentService } from "../services/tax-document.service";
import { DOCUMENT_TYPES } from "../models/tax-document.model";
import { BadRequestException } from "../utils/app-error";

const reviewSchema = z.object({
  verifiedFields: z.record(z.any()),
  documentType: z.enum(DOCUMENT_TYPES).optional(),
  financialYear: z.enum(["2026-27", "2025-26", "2024-25"]).optional(),
  reviewNotes: z.string().max(1000).optional(),
  applyToProfile: z.boolean().optional(),
});

export class TaxDocumentController {
  public static async uploadDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      if (!req.file) {
        throw new BadRequestException("Please upload a file.", "FILE_REQUIRED");
      }

      const { documentType, financialYear, useAiExtraction } = req.body || {};
      const doc = await TaxDocumentService.uploadAndProcessDocument({
        userId,
        file: req.file,
        documentType,
        financialYear: financialYear || "2026-27",
        useAiExtraction: useAiExtraction !== "false" && useAiExtraction !== false,
      });

      return res.status(201).json({ success: true, data: doc });
    } catch (error) {
      next(error);
    }
  }

  public static async listDocuments(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const { documentType, status } = req.query;
      const filters: { documentType?: string; status?: string } = {};
      if (documentType) filters.documentType = String(documentType);
      if (status) filters.status = String(status);
      const docs = await TaxDocumentService.listDocuments(userId, filters);
      return res.status(200).json({ success: true, data: docs });
    } catch (error) {
      next(error);
    }
  }

  public static async getDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const doc = await TaxDocumentService.getDocument(userId, String(req.params.id));
      return res.status(200).json({ success: true, data: doc });
    } catch (error) {
      next(error);
    }
  }

  public static async reviewDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const parsed = reviewSchema.parse(req.body);
      const doc = await TaxDocumentService.reviewAndConfirmDocument(userId, String(req.params.id), {
        verifiedFields: parsed.verifiedFields,
        ...(parsed.documentType ? { documentType: parsed.documentType } : {}),
        ...(parsed.financialYear ? { financialYear: parsed.financialYear } : {}),
        ...(parsed.reviewNotes !== undefined ? { reviewNotes: parsed.reviewNotes } : {}),
        ...(parsed.applyToProfile !== undefined ? { applyToProfile: parsed.applyToProfile } : {}),
      });
      return res.status(200).json({ success: true, data: doc });
    } catch (error) {
      next(error);
    }
  }

  public static async deleteDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      await TaxDocumentService.deleteDocument(userId, String(req.params.id));
      return res.status(200).json({ success: true, message: "Document deleted successfully." });
    } catch (error) {
      next(error);
    }
  }
}
