import { Router } from "express";
import { TaxController } from "../controllers/tax.controller";
import { optionalAuth } from "../middlewares/security.middleware";

const router = Router();

// Phase 2 Pure Engine Endpoint (guest accessible)
router.post("/calculate", TaxController.calculateTaxPure);
router.post("/optimize", TaxController.simulateOptimization);

// Existing endpoints (accepts both guest and authenticated Clerk/JWT users)
router.get("/config", TaxController.getSlabConfig);
router.post("/compare", optionalAuth, TaxController.calculateTaxComparison);
router.get("/auto-pull", optionalAuth, TaxController.autoPullDeductions);

export default router;
