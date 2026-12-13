import { Request, Response, NextFunction } from "express";
import {
  gstCalculateSchema,
  invoicePreviewSchema,
  validateGstinSchema,
} from "../validators/engine.validator";
import { RulesService } from "../services/rules.service";
import { calculateGst } from "../engine/gst/calculate";
import { calculateInvoice } from "../engine/gst/invoice";
import { validateGstin } from "../engine/gst/gstin";
import { amountInWords } from "../engine/gst/amountInWords";
import { GST_STATES } from "../engine/gst/states";
import { GstRulesConfig } from "../engine/gst/types";
import { GstWorkspaceService } from "../services/gst-workspace.service";

export class GstController {
  private static async getGstRules(taxYear: string): Promise<GstRulesConfig> {
    const rules = await RulesService.getRulesForYear(taxYear);
    return rules?.gst || {
      supportedRates: [0, 5, 18, 40],
      defaultRate: 18,
    };
  }

  public static async getGstMetaEndpoint(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const taxYear = typeof req.query.taxYear === "string" ? req.query.taxYear : "2026-27";
      const gstRules = await GstController.getGstRules(taxYear);

      return res.status(200).json({
        success: true,
        data: {
          states: GST_STATES,
          supportedRates: gstRules.supportedRates,
          defaultRate: gstRules.defaultRate,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  public static async calculateGstEndpoint(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const parsed = gstCalculateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid GST calculation payload",
            details: parsed.error.flatten().fieldErrors,
          },
        });
      }

      const input = parsed.data;
      const gstRules = await GstController.getGstRules(input.taxYear);

      const result = calculateGst(
        {
          amount: input.amount,
          rate: input.rate,
          mode: input.mode,
          sellerState: input.sellerState,
          buyerState: input.buyerState,
        },
        gstRules
      );

      return res.status(200).json({
        success: true,
        data: {
          ...result,
          amountInWords: amountInWords(result.total),
        },
      });
    } catch (error: any) {
      if (error?.code === "UNSUPPORTED_GST_RATE") {
        return res.status(400).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            rate: error.rate,
          },
        });
      }
      next(error);
    }
  }

  public static async invoicePreviewEndpoint(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const parsed = invoicePreviewSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid invoice preview payload",
            details: parsed.error.flatten().fieldErrors,
          },
        });
      }

      const input = parsed.data;
      const gstRules = await GstController.getGstRules(input.taxYear);

      const result = calculateInvoice(
        {
          items: input.items,
          sellerState: input.sellerState,
          buyerState: input.buyerState,
          priceIncludesGst: input.priceIncludesGst,
        },
        gstRules
      );

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      if (error?.code === "UNSUPPORTED_GST_RATE") {
        return res.status(400).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            rate: error.rate,
          },
        });
      }
      next(error);
    }
  }

  public static async validateGstinEndpoint(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const parsed = validateGstinSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid GSTIN payload",
            details: parsed.error.flatten().fieldErrors,
          },
        });
      }

      const result = validateGstin(parsed.data.gstin);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  public static async suggestHsnSacEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const suggestion = await GstWorkspaceService.suggestHsnSac(req.body?.description);
      return res.status(200).json({ success: true, data: suggestion });
    } catch (error) {
      next(error);
    }
  }

  public static async getDashboardEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const period = typeof req.query.period === "string" ? req.query.period : undefined;
      const dashboard = await GstWorkspaceService.getGstDashboard(userId, period);
      return res.status(200).json({ success: true, data: dashboard });
    } catch (error) {
      next(error);
    }
  }

  public static async getSalesRegisterEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const period = typeof req.query.period === "string" ? req.query.period : undefined;
      const rows = await GstWorkspaceService.getSalesRegister(userId, period);
      return res.status(200).json({ success: true, data: rows });
    } catch (error) {
      next(error);
    }
  }

  public static async listRegistersEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const entryType =
        req.query.entryType === "purchase" || req.query.entryType === "gstr2b"
          ? req.query.entryType
          : undefined;
      const period = typeof req.query.period === "string" ? req.query.period : undefined;
      const rows = await GstWorkspaceService.listRegisterEntries(userId, {
        ...(entryType ? { entryType } : {}),
        ...(period ? { period } : {}),
      });
      return res.status(200).json({ success: true, data: rows });
    } catch (error) {
      next(error);
    }
  }

  public static async addPurchaseEntryEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const created = await GstWorkspaceService.addRegisterEntry(userId, {
        ...req.body,
        entryType: "purchase",
      });
      return res.status(201).json({ success: true, data: created });
    } catch (error) {
      next(error);
    }
  }

  public static async importRegistersEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const entryType = req.body?.entryType === "gstr2b" ? "gstr2b" : "purchase";
      const result = await GstWorkspaceService.importRegisterEntries(userId, entryType, req.body?.entries || []);
      return res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  public static async deleteRegisterEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      await GstWorkspaceService.deleteRegisterEntry(userId, String(req.params.id));
      return res.status(200).json({ success: true, message: "Register entry deleted." });
    } catch (error) {
      next(error);
    }
  }

  public static async reconcileItcEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const period = typeof req.body?.period === "string" ? req.body.period : undefined;
      const result = await GstWorkspaceService.runItcReconciliation(userId, period);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  public static async confirmReconciliationEndpoint(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id || req.user!.id);
      const { purchaseId, gstr2bId, action } = req.body || {};
      const result = await GstWorkspaceService.confirmReconciliationMatch(
        userId,
        String(purchaseId),
        action === "reject" ? "reject" : "confirm",
        gstr2bId ? String(gstr2bId) : undefined
      );
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}
