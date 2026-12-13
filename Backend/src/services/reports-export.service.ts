import PDFDocument from "pdfkit";
import * as XLSX from "xlsx";
import { getTaxProfileService } from "./tax-profile.service";
import { listUserCalculations } from "../utils/localStore";
import { CapitalGainsService } from "./capital-gains.service";
import { TdsService } from "./tds.service";
import { GstWorkspaceService } from "./gst-workspace.service";
import { TaxDocumentService } from "./tax-document.service";

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export class ReportsExportService {
  public static async buildComprehensiveData(userId: string, taxYear = "2026-27") {
    const [profile, calcListRes, cgTxs, tdsSummary, gstDashboard, docs] = await Promise.all([
      getTaxProfileService(userId),
      listUserCalculations(userId, { limit: 10 }),
      CapitalGainsService.listTransactions(userId, taxYear),
      TdsService.getSummary(userId, taxYear),
      GstWorkspaceService.getGstDashboard(userId),
      TaxDocumentService.listDocuments(userId),
    ]);

    const cgSummary = CapitalGainsService.summarizePortfolio(cgTxs);
    const calculations = calcListRes?.calculations || [];
    const latestTaxCalc = calculations.find((c: any) => c.type === "income_tax") || null;

    return {
      generatedAt: new Date().toISOString(),
      financialYear: taxYear,
      disclaimer:
        "Generated strictly from user-saved TaxGenie records. Estimates only — consult a qualified Chartered Accountant before statutory filing.",
      profile: {
        fullName: profile.fullName,
        ageCategory: profile.ageCategory,
        residentialStatus: profile.residentialStatus,
        employmentType: profile.employmentType,
        completionPercent: profile.completionPercent,
        tdsPaid: profile.tdsPaid,
        advanceTaxPaid: profile.advanceTaxPaid,
      },
      latestTaxComputation: latestTaxCalc
        ? {
            name: latestTaxCalc.name,
            updatedAt: latestTaxCalc.updatedAt,
            recommended: latestTaxCalc.result?.recommended,
            savings: latestTaxCalc.result?.savings || 0,
            newRegimeTax: latestTaxCalc.result?.newRegime?.totalTax || 0,
            oldRegimeTax: latestTaxCalc.result?.oldRegime?.totalTax || 0,
            grossIncome: latestTaxCalc.result?.newRegime?.grossIncome || 0,
            deductionsAppliedOld: latestTaxCalc.result?.oldRegime?.deductionsApplied || {},
          }
        : null,
      capitalGains: cgSummary,
      tds: {
        recordCount: tdsSummary.recordCount,
        totalGross: tdsSummary.totalGross,
        totalTdsDeducted: tdsSummary.totalTdsDeducted,
        total26ASMatched: tdsSummary.total26ASMatched,
        variance: tdsSummary.variance,
      },
      gst: gstDashboard,
      documents: {
        totalCount: docs.length,
        verifiedCount: docs.filter((d) => d.status === "completed").length,
        reviewRequiredCount: docs.filter((d) => d.status === "review_required").length,
      },
    };
  }

  public static async exportCsv(userId: string, taxYear = "2026-27"): Promise<string> {
    const d = await this.buildComprehensiveData(userId, taxYear);
    const rows: unknown[][] = [
      ["Section", "Metric", "Value"],
      ["Meta", "Financial Year", d.financialYear],
      ["Meta", "Generated At", d.generatedAt],
      ["Profile", "Full Name", d.profile.fullName || "Not Set"],
      ["Profile", "Age Category", d.profile.ageCategory],
      ["Profile", "Residential Status", d.profile.residentialStatus],
      ["Profile", "TDS Paid (INR)", d.profile.tdsPaid],
      ["Profile", "Advance Tax Paid (INR)", d.profile.advanceTaxPaid],
      ["Income Tax", "Saved Calculation Name", d.latestTaxComputation?.name || "None Saved"],
      ["Income Tax", "Recommended Regime", d.latestTaxComputation?.recommended || "N/A"],
      ["Income Tax", "New Regime Tax (INR)", d.latestTaxComputation?.newRegimeTax ?? 0],
      ["Income Tax", "Old Regime Tax (INR)", d.latestTaxComputation?.oldRegimeTax ?? 0],
      ["Income Tax", "Tax Savings (INR)", d.latestTaxComputation?.savings ?? 0],
      ["Capital Gains", "Equity STCG u/s 111A", d.capitalGains.netEquityStcg],
      ["Capital Gains", "Taxable LTCG u/s 112A", d.capitalGains.netLtcg112ATaxable],
      ["Capital Gains", "VDA Crypto Gains u/s 115BBH", d.capitalGains.vdaGains],
      ["Capital Gains", "Special Rate CG Tax Before Cess", d.capitalGains.totalSpecialRateTaxBeforeCess],
      ["TDS", "Total TDS Deducted", d.tds.totalTdsDeducted],
      ["TDS", "Matched in Form 26AS", d.tds.total26ASMatched],
      ["GST", "Total Sales (Taxable)", d.gst.totalSales],
      ["GST", "Output GST", d.gst.outputGst],
      ["GST", "Confirmed Eligible ITC", d.gst.confirmedItc],
      ["GST", "Net Estimated GST Liability", d.gst.netGstLiability],
      ["Documents", "Verified Documents", d.documents.verifiedCount],
    ];
    return rows.map((r) => r.map(csvCell).join(",")).join("\n");
  }

  public static async exportXlsx(userId: string, taxYear = "2026-27"): Promise<Buffer> {
    const d = await this.buildComprehensiveData(userId, taxYear);
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { Section: "Meta", Metric: "Financial Year", Value: d.financialYear },
      { Section: "Meta", Metric: "Generated At", Value: d.generatedAt },
      { Section: "Profile", Metric: "Taxpayer Name", Value: d.profile.fullName || "Not Set" },
      { Section: "Profile", Metric: "TDS Paid", Value: d.profile.tdsPaid },
      { Section: "Income Tax", Metric: "Recommended Regime", Value: d.latestTaxComputation?.recommended || "N/A" },
      { Section: "Income Tax", Metric: "New Regime Tax", Value: d.latestTaxComputation?.newRegimeTax ?? 0 },
      { Section: "Income Tax", Metric: "Old Regime Tax", Value: d.latestTaxComputation?.oldRegimeTax ?? 0 },
      { Section: "GST", Metric: "Output GST", Value: d.gst.outputGst },
      { Section: "GST", Metric: "Confirmed ITC", Value: d.gst.confirmedItc },
      { Section: "GST", Metric: "Net GST Liability", Value: d.gst.netGstLiability },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "TaxGenie Summary");

    const cgSheet = XLSX.utils.json_to_sheet([d.capitalGains]);
    XLSX.utils.book_append_sheet(wb, cgSheet, "Capital Gains");

    const tdsSheet = XLSX.utils.json_to_sheet([d.tds]);
    XLSX.utils.book_append_sheet(wb, tdsSheet, "TDS Summary");

    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  }

  public static async exportPdf(userId: string, taxYear = "2026-27"): Promise<Buffer> {
    const d = await this.buildComprehensiveData(userId, taxYear);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 45, size: "A4" });
      const chunks: Buffer[] = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc.fontSize(20).fillColor("#172554").text("TaxGenie AI — Financial & Tax Summary Report");
      doc.fontSize(10).fillColor("#64748B").text(`Financial Year: FY ${d.financialYear}  |  Generated: ${d.generatedAt}`);
      doc.moveDown();

      doc.fontSize(13).fillColor("#172554").text("1. Taxpayer Profile");
      doc.fontSize(10).fillColor("#111827")
        .text(`Name: ${d.profile.fullName || "Not Specified"}  |  Age: ${d.profile.ageCategory}  |  Status: ${d.profile.residentialStatus}`)
        .text(`TDS Paid: INR ${d.profile.tdsPaid.toLocaleString("en-IN")}  |  Advance Tax: INR ${d.profile.advanceTaxPaid.toLocaleString("en-IN")}`);
      doc.moveDown();

      doc.fontSize(13).fillColor("#172554").text("2. Income Tax Regime Comparison");
      if (d.latestTaxComputation) {
        doc.fontSize(10).fillColor("#111827")
          .text(`Saved Scenario: ${d.latestTaxComputation.name}`)
          .text(`Gross Income: INR ${d.latestTaxComputation.grossIncome.toLocaleString("en-IN")}`)
          .text(`New Regime Tax: INR ${d.latestTaxComputation.newRegimeTax.toLocaleString("en-IN")}  |  Old Regime Tax: INR ${d.latestTaxComputation.oldRegimeTax.toLocaleString("en-IN")}`)
          .text(`Recommended: ${String(d.latestTaxComputation.recommended).toUpperCase()} (Savings: INR ${d.latestTaxComputation.savings.toLocaleString("en-IN")})`);
      } else {
        doc.fontSize(10).fillColor("#64748B").text("No saved income tax computation found for this period.");
      }
      doc.moveDown();

      doc.fontSize(13).fillColor("#172554").text("3. Capital Gains & Losses Summary");
      doc.fontSize(10).fillColor("#111827")
        .text(`Transactions: ${d.capitalGains.transactionCount}  |  Equity STCG (111A): INR ${d.capitalGains.netEquityStcg.toLocaleString("en-IN")}`)
        .text(`Taxable LTCG (112A): INR ${d.capitalGains.netLtcg112ATaxable.toLocaleString("en-IN")}  |  VDA (115BBH): INR ${d.capitalGains.vdaGains.toLocaleString("en-IN")}`)
        .text(`Carry-Forward Losses -> STCL: INR ${d.capitalGains.carryForwardStcl.toLocaleString("en-IN")}, LTCL: INR ${d.capitalGains.carryForwardLtcl.toLocaleString("en-IN")}`);
      doc.moveDown();

      doc.fontSize(13).fillColor("#172554").text("4. TDS & GST Summary");
      doc.fontSize(10).fillColor("#111827")
        .text(`TDS Records: ${d.tds.recordCount}  |  Deducted: INR ${d.tds.totalTdsDeducted.toLocaleString("en-IN")}  |  Matched 26AS: INR ${d.tds.total26ASMatched.toLocaleString("en-IN")}`)
        .text(`GST Output Tax: INR ${d.gst.outputGst.toLocaleString("en-IN")}  |  Confirmed ITC: INR ${d.gst.confirmedItc.toLocaleString("en-IN")}  |  Net Liability: INR ${d.gst.netGstLiability.toLocaleString("en-IN")}`);
      doc.moveDown(2);

      doc.fontSize(9).fillColor("#64748B").text(d.disclaimer);
      doc.end();
    });
  }
}
