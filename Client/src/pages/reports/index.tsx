import { useEffect, useState } from "react";
import PageLayout from "@/components/page-layout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { FileSpreadsheet, History, Download, Printer, FileText, RefreshCw } from "lucide-react";
import ScheduleReportDrawer from "./_component/schedule-report-drawer";
import ReportTable from "./_component/report-table";
import CsvStatementAnalyzer from "./_component/csv-statement-analyzer";
import { downloadComprehensiveReport, fetchComprehensiveReport } from "@/features/advanced/api";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(val || 0))}`;

export default function Reports() {
  const [taxYear, setTaxYear] = useState("2026-27");
  const [report, setReport] = useState<any>(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadReport = async () => {
    setLoadingReport(true);
    try {
      const data = await fetchComprehensiveReport(taxYear);
      setReport(data);
    } catch {
      // ignore if guest
    } finally {
      setLoadingReport(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [taxYear]);

  const handleExport = async (fmt: "pdf" | "csv" | "xlsx") => {
    setExporting(fmt);
    try {
      await downloadComprehensiveReport(fmt, taxYear);
      toast.success(`Downloaded ${fmt.toUpperCase()} financial report for FY ${taxYear}.`);
    } catch (err: any) {
      toast.error(err?.message || "Export failed");
    } finally {
      setExporting(null);
    }
  };

  return (
    <PageLayout
      title="Financial Reports & Statement Exports"
      subtitle="Export verified tax computation, regime comparison, Capital Gains, TDS, and GST reports in PDF, CSV, or Excel"
      addMarginTop
      rightAction={<ScheduleReportDrawer />}
    >
      <Tabs defaultValue="taxgenie" className="space-y-6">
        <TabsList className="bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-1 rounded-xl flex-wrap h-auto">
          <TabsTrigger value="taxgenie" className="rounded-lg text-xs font-semibold gap-2">
            <FileText className="w-4 h-4" />
            TaxGenie Comprehensive Exports
          </TabsTrigger>
          <TabsTrigger value="analyzer" className="rounded-lg text-xs font-semibold gap-2">
            <FileSpreadsheet className="w-4 h-4" />
            CSV Statement Analyzer
          </TabsTrigger>
          <TabsTrigger value="history" className="rounded-lg text-xs font-semibold gap-2">
            <History className="w-4 h-4" />
            Scheduled Email Reports
          </TabsTrigger>
        </TabsList>

        <TabsContent value="taxgenie" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base">Verified Financial & Compliance Pack</CardTitle>
                <CardDescription>
                  Compiled live from your saved calculations, Tax Profile, Capital Gains, TDS, and GST ledgers
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={taxYear} onValueChange={setTaxYear}>
                  <SelectTrigger className="w-32 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2026-27">FY 2026-27</SelectItem>
                    <SelectItem value="2025-26">FY 2025-26</SelectItem>
                    <SelectItem value="2024-25">FY 2024-25</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={loadReport} className="h-8 text-xs gap-1">
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => window.print()}
                  className="h-8 text-xs gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!exporting}
                  onClick={() => handleExport("csv")}
                  className="h-8 text-xs gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!exporting}
                  onClick={() => handleExport("xlsx")}
                  className="h-8 text-xs gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
                </Button>
                <Button
                  size="sm"
                  disabled={!!exporting}
                  onClick={() => handleExport("pdf")}
                  className="h-8 text-xs gap-1 bg-[#635BFF] hover:bg-[#5249F5] text-white"
                >
                  <Download className="w-3.5 h-3.5" /> PDF Report
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingReport ? (
                <div className="h-32 bg-muted animate-pulse rounded-xl" />
              ) : !report ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  Sign in to compile and export your personalized TaxGenie report pack.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl border bg-muted/20 space-y-1">
                    <div className="text-xs text-muted-foreground">Tax Computation</div>
                    <div className="text-lg font-bold tabular-nums">
                      {report.latestTaxComputation
                        ? `New: ${formatINR(report.latestTaxComputation.newRegimeTax)}`
                        : "None Saved"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {report.latestTaxComputation
                        ? `Old: ${formatINR(report.latestTaxComputation.oldRegimeTax)}`
                        : "Save a calculation to include"}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border bg-muted/20 space-y-1">
                    <div className="text-xs text-muted-foreground">Capital Gains Special Tax</div>
                    <div className="text-lg font-bold tabular-nums">
                      {formatINR(report.capitalGains?.totalSpecialRateTaxBeforeCess)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {report.capitalGains?.transactionCount || 0} transaction(s)
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border bg-muted/20 space-y-1">
                    <div className="text-xs text-muted-foreground">TDS Credits (26AS)</div>
                    <div className="text-lg font-bold tabular-nums">
                      {formatINR(report.tds?.total26ASMatched)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Deducted: {formatINR(report.tds?.totalTdsDeducted)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border bg-muted/20 space-y-1">
                    <div className="text-xs text-muted-foreground">GST Net Liability</div>
                    <div className="text-lg font-bold tabular-nums">
                      {formatINR(report.gst?.netGstLiability)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Confirmed ITC: {formatINR(report.gst?.confirmedItc)}
                    </div>
                  </div>
                </div>
              )}
              {report?.generatedAt && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-2 border-t">
                  <span>{report.disclaimer}</span>
                  <Badge variant="outline" className="text-[10px]">
                    FY {report.financialYear} • Generated {new Date(report.generatedAt).toLocaleString()}
                  </Badge>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analyzer" className="m-0 focus-visible:outline-none">
          <CsvStatementAnalyzer />
        </TabsContent>

        <TabsContent value="history" className="m-0 focus-visible:outline-none">
          <Card className="border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/90 shadow-sm">
            <CardContent className="pt-6">
              <ReportTable />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageLayout>
  );
}
