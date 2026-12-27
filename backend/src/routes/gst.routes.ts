import { Router } from "express";
import { GstController } from "../controllers/gst.controller";
import { requireAuth, requireCsrf } from "../middlewares/security.middleware";

const router = Router();

// Phase 2 Pure GST Engine Endpoints (work without login)
router.get("/meta", GstController.getGstMetaEndpoint);
router.post("/calculate", GstController.calculateGstEndpoint);
router.post("/invoice-preview", GstController.invoicePreviewEndpoint);
router.post("/validate-gstin", GstController.validateGstinEndpoint);
router.post("/hsn-suggest", GstController.suggestHsnSacEndpoint);

// Stage 5 GST Workspace & ITC Reconciliation Endpoints (authenticated + isolated per user)
router.get("/dashboard", requireAuth, GstController.getDashboardEndpoint);
router.get("/sales-register", requireAuth, GstController.getSalesRegisterEndpoint);
router.get("/registers", requireAuth, GstController.listRegistersEndpoint);
router.post("/registers/purchase", requireAuth, requireCsrf, GstController.addPurchaseEntryEndpoint);
router.post("/registers/import", requireAuth, requireCsrf, GstController.importRegistersEndpoint);
router.delete("/registers/:id", requireAuth, requireCsrf, GstController.deleteRegisterEndpoint);
router.post("/reconcile", requireAuth, requireCsrf, GstController.reconcileItcEndpoint);
router.patch("/reconcile/confirm", requireAuth, requireCsrf, GstController.confirmReconciliationEndpoint);

export default router;
