import { Router, Request, Response, NextFunction } from "express";
import { requireAuth } from "../middlewares/security.middleware";
import { ReportsExportService } from "../services/reports-export.service";

const router = Router();
router.use(requireAuth);

router.get("/comprehensive", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = String(req.user!._id || req.user!.id);
    const taxYear = typeof req.query.taxYear === "string" ? req.query.taxYear : "2026-27";
    const format = String(req.query.format || "json").toLowerCase();

    if (format === "csv") {
      const csv = await ReportsExportService.exportCsv(userId, taxYear);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="TaxGenie_Report_FY_${taxYear}.csv"`);
      return res.status(200).send(csv);
    }

    if (format === "xlsx") {
      const buf = await ReportsExportService.exportXlsx(userId, taxYear);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", `attachment; filename="TaxGenie_Report_FY_${taxYear}.xlsx"`);
      return res.status(200).send(buf);
    }

    if (format === "pdf") {
      const pdfBuf = await ReportsExportService.exportPdf(userId, taxYear);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="TaxGenie_Report_FY_${taxYear}.pdf"`);
      return res.status(200).send(pdfBuf);
    }

    const report = await ReportsExportService.buildComprehensiveData(userId, taxYear);
    return res.status(200).json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
});

export default router;
