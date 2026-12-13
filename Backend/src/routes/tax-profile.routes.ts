import { Router } from "express";
import {
  getTaxProfileController,
  upsertTaxProfileController,
} from "../controllers/tax-profile.controller";
import { requireAuth, requireCsrf, sanitizeNoSql } from "../middlewares/security.middleware";

const taxProfileRoutes = Router();

taxProfileRoutes.use(sanitizeNoSql);
taxProfileRoutes.use(requireAuth);

taxProfileRoutes.get("/", getTaxProfileController);
taxProfileRoutes.put("/", requireCsrf, upsertTaxProfileController);

export default taxProfileRoutes;
