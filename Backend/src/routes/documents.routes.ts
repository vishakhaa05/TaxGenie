import { Router } from "express";
import multer from "multer";
import path from "path";
import { requireAuth, requireCsrf } from "../middlewares/security.middleware";
import { TaxDocumentController } from "../controllers/tax-document.controller";
import { BadRequestException } from "../utils/app-error";

const router = Router();

const ALLOWED_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".csv", ".xls", ".xlsx"]);

const uploadDoc = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new BadRequestException(
          "Unsupported file format. Please upload PDF, JPG, JPEG, PNG, CSV, XLS, or XLSX.",
          "UNSUPPORTED_FILE_TYPE"
        ) as any
      );
    }
    cb(null, true);
  },
});

router.use(requireAuth);

router.post("/upload", requireCsrf, uploadDoc.single("file"), TaxDocumentController.uploadDocument);
router.get("/", TaxDocumentController.listDocuments);
router.get("/:id", TaxDocumentController.getDocument);
router.patch("/:id/review", requireCsrf, TaxDocumentController.reviewDocument);
router.delete("/:id", requireCsrf, TaxDocumentController.deleteDocument);

export default router;
