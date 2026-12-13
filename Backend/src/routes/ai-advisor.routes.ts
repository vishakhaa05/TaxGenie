import { Router } from "express";
import rateLimit from "express-rate-limit";
import { AiAdvisorController } from "../controllers/ai-advisor.controller";
import { optionalAuth, requireAuth, requireCsrf } from "../middlewares/security.middleware";

const router = Router();

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 80,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "AI_RATE_LIMIT",
      message: "Too many AI assistant requests. Please wait a moment.",
    },
  },
});

router.use(aiLimiter);

router.post("/chat", optionalAuth, AiAdvisorController.askChat);
router.post("/chat/stream", optionalAuth, AiAdvisorController.streamChat);
router.post("/savings-advice", optionalAuth, AiAdvisorController.getSavingsAdvice);
router.get("/anomalies", optionalAuth, AiAdvisorController.getAnomalies);

router.get("/conversations", requireAuth, AiAdvisorController.listConversations);
router.post("/conversations", requireAuth, requireCsrf, AiAdvisorController.createConversation);
router.get("/conversations/:id", requireAuth, AiAdvisorController.getConversation);
router.delete("/conversations/:id", requireAuth, requireCsrf, AiAdvisorController.deleteConversation);

export default router;
