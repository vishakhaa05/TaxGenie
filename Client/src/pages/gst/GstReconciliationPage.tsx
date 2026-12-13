import { useState } from "react";
import PageLayout from "@/components/page-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { GitCompare, CheckCircle2, AlertTriangle, Download } from "lucide-react";
import {
  ReconciliationReport,
  confirmItcMatchApi,
  runItcReconciliationApi,
} from "@/features/gst/workspaceApi";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(val || 0)}`;

export default function GstReconciliationPage() {
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<string>("all");

  const handleReconcile = async () => {
    setLoading(true);
    try {
      const res = await runItcReconciliationApi();
      setReport(res);
      toast.success("Completed GSTR-2B vs Purchase Register reconciliation.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to run ITC reconciliation");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (purchaseId: string, gstr2bId: string | null, action: "confirm" | "reject") => {
    try {
      await confirmItcMatchApi({ purchaseId, gstr2bId, action });
      toast.success(action === "confirm" ? "Confirmed ITC claim!" : "Rejected match.");
      await handleReconcile();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  const handleExportCsv = () => {
    if (!report) return;
    const headers = ["SupplierGSTIN", "SupplierName", "InvoiceNo", "Date", "BooksTax", "GSTR2BTax", "Diff", "Status", "Note"];
    const rows = report.items.map((i) =>
      [i.supplierGstin, i.supplierName, i.invoiceNumber, i.invoiceDate, i.booksTax, i.gstr2bTax, i.taxDiff, i.status, i.note]
        .map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`)
        .join(",")
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `itc-reconciliation-${report.period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleItems =
    !report ? [] : filter === "all" ? report.items : report.items.filter((i) => i.status === filter);

  return (
    <PageLayout
      title="ITC Reconciliation (Books vs GSTR-2B)"
      subtitle="Normalize supplier invoices, detect mismatches or missing GSTR-2B credits, and manually approve ITC claims"
      addMarginTop
      rightAction={
        <div className="flex gap-2">
          {report && (
            <Button variant="outline" size="sm" onClick={handleExportCsv} className="gap-1.5">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
          )}
          <Button
            size="sm"
            onClick={handleReconcile}
            disabled={loading}
            className="bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5"
          >
            <GitCompare className="w-3.5 h-3.5" />
            {loading ? "Matching Invoices..." : "Run GSTR-2B Reconciliation"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {!report ? (
          <Card className="border-dashed">
            <CardContent className="p-10 text-center space-y-3">
              <GitCompare className="w-10 h-10 text-[#635BFF] mx-auto" />
              <div className="text-sm font-semibold">Ready to reconcile Purchase Books vs GSTR-2B</div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Click "Run GSTR-2B Reconciliation" above to match normalized invoice numbers, detect partial tax/value discrepancies, and verify eligible ITC.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <Card>
                <CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Confirmed ITC</div>
                  <div className="text-xl font-bold text-[#16A34A] tabular-nums">{formatINR(report.summary.confirmedItcAmount)}</div>
                  <div className="text-[11px] text-muted-foreground">{report.summary.confirmed} invoice(s)</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Suggested Exact</div>
                  <div className="text-xl font-bold text-[#635BFF] tabular-nums">{formatINR(report.summary.suggestedItcAmount)}</div>
                  <div className="text-[11px] text-muted-foreground">{report.summary.exactMatched} awaiting approval</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Partial Mismatches</div>
                  <div className="text-xl font-bold text-amber-600 tabular-nums">{report.summary.partialMatched}</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Missing in 2B</div>
                  <div className="text-xl font-bold text-red-600 tabular-nums">{report.summary.missingIn2b}</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-xs text-muted-foreground">Missing in Books</div>
                  <div className="text-xl font-bold tabular-nums">{report.summary.missingInBooks}</div>
                </CardContent>
              </Card>
            </div>

            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{report.notice}</span>
            </div>

            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Reconciliation Line Items</CardTitle>
                  <CardDescription>Filter and approve eligible matches</CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["all", "confirmed", "exact_match", "partial_match", "missing_in_2b", "missing_in_books", "duplicate"].map((k) => (
                    <Button
                      key={k}
                      size="sm"
                      variant={filter === k ? "default" : "outline"}
                      className="h-7 text-[11px] capitalize"
                      onClick={() => setFilter(k)}
                    >
                      {k.replace(/_/g, " ")}
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2">Invoice # & Date</th>
                        <th className="text-left py-2">Supplier GSTIN</th>
                        <th className="text-right py-2">Books Tax</th>
                        <th className="text-right py-2">GSTR-2B Tax</th>
                        <th className="text-right py-2">Diff</th>
                        <th className="text-left py-2 pl-3">Status</th>
                        <th className="text-right py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleItems.map((item, idx) => (
                        <tr key={idx} className="border-b border-border/40 last:border-0">
                          <td className="py-2.5">
                            <div className="font-semibold">{item.invoiceNumber}</div>
                            <div className="text-[11px] text-muted-foreground">{item.invoiceDate}</div>
                          </td>
                          <td className="py-2.5 font-mono">{item.supplierGstin}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(item.booksTax)}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(item.gstr2bTax)}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(item.taxDiff)}</td>
                          <td className="py-2.5 pl-3">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {item.status.replace(/_/g, " ")}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            {item.purchaseId && ["exact_match", "partial_match"].includes(item.status) && (
                              <Button
                                size="sm"
                                className="h-7 text-[11px] bg-[#16A34A] hover:bg-emerald-700 text-white gap-1"
                                onClick={() => handleConfirm(item.purchaseId!, item.gstr2bId, "confirm")}
                              >
                                <CheckCircle2 className="w-3 h-3" /> Confirm ITC
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </PageLayout>
  );
}
