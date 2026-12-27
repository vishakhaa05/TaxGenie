import { Router } from "express";
import {
  getCurrentUserController,
  updateProfileController,
  deleteAccountController,
} from "../controllers/user.controller";
import { requireAuth, requireCsrf, sanitizeNoSql } from "../middlewares/security.middleware";

const userRoutes = Router();

userRoutes.use(sanitizeNoSql);
userRoutes.use(requireAuth);

userRoutes.get("/me", getCurrentUserController);
userRoutes.get("/current-user", getCurrentUserController);
userRoutes.patch("/me", requireCsrf, updateProfileController);
userRoutes.put("/me", requireCsrf, updateProfileController);
userRoutes.delete("/me", requireCsrf, deleteAccountController);

export default userRoutes;
