import { Router } from "express";
import { SubscriptionController } from "../controllers/subscription.controller";
import { requireAuth } from "../middlewares/security.middleware";

const router = Router();

router.use(requireAuth);

router.get("/status", SubscriptionController.getStatus);
router.post("/upgrade", SubscriptionController.upgradePlan);

export default router;
