import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageLayout from "@/components/page-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Receipt,
  ArrowRight,
  GitCompare,
  Sparkles,
  FileText,
  AlertCircle,
  Search,
} from "lucide-react";
import {
  GstDashboardData,
  HsnSuggestion,
  fetchGstDashboard,
  suggestHsnSacApi,
} from "@/features/gst/workspaceApi";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(val || 0)}`;

export default function GstDashboardPage() {
  const [data, setData] = useState<GstDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const [hsnQuery, setHsnQuery] = useState("");
  const [hsnResult, setHsnResult] = useState<HsnSuggestion | null>(null);
  const [hsnLoading, setHsnLoading] = useState(false);

  useEffect(() => {
    fetchGstDashboard()
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleHsnSuggest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hsnQuery.trim()) return;
    setHsnLoading(true);
    try {
      const res = await suggestHsnSacApi(hsnQuery.trim());
      setHsnResult(res);
    } catch (err: any) {
      toast.error(err?.message || "Could not look up HSN/SAC");
    } finally {
      setHsnLoading(false);
    }
  };

  return (
    <PageLayout
      title="GST Dashboard"
      subtitle="Live overview of Output GST, Purchase Register Input Credits, Net Liability, and GSTR-2B status"
      addMarginTop
      rightAction={
        <div className="flex flex-wrap gap-2">
          <Link to="/gst/reconciliation">
            <Button variant="outline" size="sm" className="gap-1.5">
              <GitCompare className="w-3.5 h-3.5" />
              ITC Reconciliation
            </Button>
          </Link>
          <Link to="/invoices/new">
            <Button size="sm" className="bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              Create Invoice
            </Button>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : !data ? (
          <Card className="border-dashed">
            <CardContent className="p-8 text-center space-y-3">
              <Receipt className="w-10 h-10 text-muted-foreground/40 mx-auto" />
              <div className="text-sm font-medium">Sign in to view your saved GST Dashboard</div>
              <p className="text-xs text-muted-foreground">
                Your standalone GST Calculator remains available anytime without login.
              </p>
              <div className="flex justify-center gap-2 pt-1">
                <Link to="/login"><Button size="sm">Sign In</Button></Link>
                <Link to="/gst"><Button size="sm" variant="outline">Open GST Calculator</Button></Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-5">
                  <div className="text-xs text-muted-foreground uppercase">Output GST (Sales)</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">{formatINR(data.outputGst)}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Taxable Sales: {formatINR(data.totalSales)}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="text-xs text-muted-foreground uppercase">Confirmed Eligible ITC</div>
                  <div className="text-2xl font-bold text-[#16A34A] tabular-nums mt-1">
                    {formatINR(data.confirmedItc)}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Potential ITC (incl. unapproved): {formatINR(data.potentialItc)}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-[#172554] text-white">
                <CardContent className="p-5">
                  <div className="text-xs text-slate-300 uppercase">Estimated Net GST Liability</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">{formatINR(data.netGstLiability)}</div>
                  <div className="text-xs text-indigo-200 mt-1">
                    Output GST minus Confirmed ITC
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="text-xs text-muted-foreground uppercase">Total Purchases (Books)</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">{formatINR(data.totalPurchases)}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Recorded Input GST: {formatINR(data.inputGst)}
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Invoice & Reconciliation Health */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Invoice & Reconciliation Snapshot</CardTitle>
                  <CardDescription>Period: {data.filingPeriod}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-muted/40 border">
                      <div className="text-lg font-bold tabular-nums">{data.invoiceStatusCounts?.draft ?? 0}</div>
                      <div className="text-xs text-muted-foreground">Draft Invoices</div>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/40 border">
                      <div className="text-lg font-bold tabular-nums">{data.invoiceStatusCounts?.issued ?? 0}</div>
                      <div className="text-xs text-muted-foreground">Issued</div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200">
                      <div className="text-lg font-bold text-[#16A34A] tabular-nums">{data.reconciliationCounts?.confirmed ?? 0}</div>
                      <div className="text-xs text-muted-foreground">ITC Confirmed</div>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200">
                      <div className="text-lg font-bold text-amber-700 tabular-nums">{data.reconciliationCounts?.missingIn2b ?? 0}</div>
                      <div className="text-xs text-muted-foreground">Missing in 2B</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Link to="/gst/sales-register">
                      <Button variant="outline" size="sm" className="gap-1">
                        Sales Register <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                    <Link to="/gst/purchase-register">
                      <Button variant="outline" size="sm" className="gap-1">
                        Purchase Register <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                    <Link to="/gst/reconciliation">
                      <Button size="sm" className="bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1">
                        Reconcile GSTR-2B <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>

              {/* Non-Authoritative HSN/SAC Helper */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#635BFF]" />
                    AI HSN / SAC Classification Helper
                  </CardTitle>
                  <CardDescription>
                    Enter a product or service description to look up suggested HSN/SAC codes for review
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleHsnSuggest} className="flex gap-2">
                    <Input
                      value={hsnQuery}
                      onChange={(e) => setHsnQuery(e.target.value)}
                      placeholder="e.g., SaaS cloud consulting or office laptop..."
                    />
                    <Button type="submit" disabled={hsnLoading} className="gap-1.5 shrink-0">
                      <Search className="w-3.5 h-3.5" />
                      {hsnLoading ? "..." : "Suggest"}
                    </Button>
                  </form>

                  {hsnResult && (
                    <div className="p-4 rounded-xl border bg-muted/30 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-[#635BFF] text-white">
                            {hsnResult.codeType}: {hsnResult.suggestedCode}
                          </Badge>
                          <Badge variant="outline">GST ~{hsnResult.suggestedGstRate}%</Badge>
                        </div>
                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300">
                          Review Required
                        </Badge>
                      </div>
                      <p className="font-medium text-foreground">{hsnResult.officialDescription}</p>
                      <p className="text-muted-foreground">
                        Confidence: {hsnResult.confidence} • {hsnResult.reason}
                      </p>
                      <div className="flex items-start gap-1.5 pt-1 text-[11px] text-amber-800 dark:text-amber-300">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{hsnResult.disclaimer}</span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </PageLayout>
  );
}
