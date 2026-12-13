import { Router, Request, Response, NextFunction } from "express";
import { requireAuth, requireCsrf } from "../middlewares/security.middleware";
import {
  CapitalGainsService,
  evaluateCapitalGainTransaction,
} from "../services/capital-gains.service";

const router = Router();

// Public stateless Capital Gains calculator
router.post("/calculate", (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = evaluateCapitalGainTransaction(req.body);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// Authenticated user transactions + portfolio carry-forward summary
router.get("/", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    const fy = typeof req.query.financialYear === "string" ? req.query.financialYear : undefined;
    const transactions = await CapitalGainsService.listTransactions(userId, fy);
    const summary = CapitalGainsService.summarizePortfolio(transactions);
    return res.status(200).json({ success: true, data: { transactions, summary } });
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAuth, requireCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    const created = await CapitalGainsService.addTransaction(userId, req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", requireAuth, requireCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    await CapitalGainsService.deleteTransaction(userId, String(req.params.id));
    return res.status(200).json({ success: true, message: "Capital gains transaction deleted." });
  } catch (error) {
    next(error);
  }
});

export default router;
