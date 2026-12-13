import { Router, Request, Response, NextFunction } from "express";
import { requireAuth, requireCsrf } from "../middlewares/security.middleware";
import { TdsService } from "../services/tds.service";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    const fy = typeof req.query.financialYear === "string" ? req.query.financialYear : undefined;
    const summary = await TdsService.getSummary(userId, fy);
    return res.status(200).json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
});

router.post("/", requireCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    const created = await TdsService.addRecord(userId, req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
});

router.post("/sync-profile", requireCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    const fy = typeof req.body?.financialYear === "string" ? req.body.financialYear : undefined;
    const synced = await TdsService.syncToTaxProfile(userId, fy);
    return res.status(200).json({ success: true, data: synced });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", requireCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    await TdsService.deleteRecord(userId, String(req.params.id));
    return res.status(200).json({ success: true, message: "TDS record deleted." });
  } catch (error) {
    next(error);
  }
});

export default router;
