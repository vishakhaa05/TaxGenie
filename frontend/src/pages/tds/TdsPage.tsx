import { useEffect, useState } from "react";
import PageLayout from "@/components/page-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { FileCheck, Plus, RefreshCw, Trash2, Info } from "lucide-react";
import {
  TdsSummaryData,
  addTdsRecordApi,
  deleteTdsRecordApi,
  fetchTdsSummary,
  syncTdsToProfileApi,
} from "@/features/advanced/api";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(val || 0))}`;

const SECTIONS = ["192", "194A", "194C", "194H", "194I", "194J", "194IA", "194S", "206C", "OTHER"];

export default function TdsPage() {
  const [financialYear, setFinancialYear] = useState("2026-27");
  const [summary, setSummary] = useState<TdsSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [section, setSection] = useState("192");
  const [quarter, setQuarter] = useState("Q4");
  const [deductorName, setDeductorName] = useState("");
  const [deductorTan, setDeductorTan] = useState("");
  const [grossAmountPaid, setGrossAmountPaid] = useState("");
  const [tdsDeducted, setTdsDeducted] = useState("");
  const [tdsClaimedIn26AS, setTdsClaimedIn26AS] = useState("");
  const [certificateNumber, setCertificateNumber] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchTdsSummary(financialYear);
      setSummary(res);
    } catch {
      // ignore if guest
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [financialYear]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addTdsRecordApi({
        financialYear,
        quarter,
        section,
        deductorName,
        deductorTan,
        grossAmountPaid: Number(grossAmountPaid) || 0,
        tdsDeducted: Number(tdsDeducted) || 0,
        tdsClaimedIn26AS: Number(tdsClaimedIn26AS) || 0,
        certificateNumber,
      });
      setDeductorName("");
      setDeductorTan("");
      setGrossAmountPaid("");
      setTdsDeducted("");
      setTdsClaimedIn26AS("");
      setCertificateNumber("");
      toast.success("TDS record saved & checked against Form 26AS.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add TDS entry");
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await syncTdsToProfileApi(financialYear);
      toast.success(`Synced ${formatINR(res.syncedTdsPaid)} TDS credit to your Financial Profile.`);
    } catch (err: any) {
      toast.error(err?.message || "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTdsRecordApi(id);
      toast.success("Deleted TDS record.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    }
  };

  return (
    <PageLayout
      title="TDS Credit & Form 26AS Reconciliation"
      subtitle="Track section-wise TDS deducted, match Form 26AS / Form 16A certificates, and adjust income tax credits"
      addMarginTop
      rightAction={
        <div className="flex items-center gap-2">
          <Select value={financialYear} onValueChange={setFinancialYear}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="2026-27">FY 2026-27</SelectItem>
              <SelectItem value="2025-26">FY 2025-26</SelectItem>
              <SelectItem value="2024-25">FY 2024-25</SelectItem>
            </SelectContent>
          </Select>
          <Button
            size="sm"
            onClick={handleSync}
            disabled={syncing || !summary}
            className="bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync to Profile
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {summary && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase">Total TDS Deducted</div>
                <div className="text-2xl font-bold tabular-nums mt-1">{formatINR(summary.totalTdsDeducted)}</div>
                <div className="text-xs text-muted-foreground mt-1">Gross Income: {formatINR(summary.totalGross)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase">Matched in Form 26AS</div>
                <div className="text-2xl font-bold text-[#16A34A] tabular-nums mt-1">{formatINR(summary.total26ASMatched)}</div>
                <div className="text-xs text-muted-foreground mt-1">{summary.reconciledCount} matched entries</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase">Unmatched Variance</div>
                <div className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{formatINR(summary.variance)}</div>
                <div className="text-xs text-muted-foreground mt-1">{summary.unmatchedCount} entry(ies) need follow-up</div>
              </CardContent>
            </Card>
            <Card className="bg-[#172554] text-white">
              <CardContent className="p-5">
                <div className="text-xs text-slate-300 uppercase">Records Logged</div>
                <div className="text-2xl font-bold tabular-nums mt-1">{summary.recordCount}</div>
                <div className="text-xs text-indigo-200 mt-1">FY {summary.financialYear}</div>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#635BFF]" />
                Add TDS Deduction Entry
              </CardTitle>
              <CardDescription>Validate TAN (10 chars) & compare against Form 26AS</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAdd} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">TDS Section</Label>
                    <Select value={section} onValueChange={setSection}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SECTIONS.map((s) => <SelectItem key={s} value={s}>Sec {s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Quarter</Label>
                    <Select value={quarter} onValueChange={setQuarter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Q1">Q1 (Apr-Jun)</SelectItem>
                        <SelectItem value="Q2">Q2 (Jul-Sep)</SelectItem>
                        <SelectItem value="Q3">Q3 (Oct-Dec)</SelectItem>
                        <SelectItem value="Q4">Q4 (Jan-Mar)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Deductor / Employer Name</Label>
                  <Input value={deductorName} onChange={(e) => setDeductorName(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Deductor TAN</Label>
                    <Input value={deductorTan} onChange={(e) => setDeductorTan(e.target.value.toUpperCase())} placeholder="DELA12345B" />
                  </div>
                  <div>
                    <Label className="text-xs">Certificate # (16/16A)</Label>
                    <Input value={certificateNumber} onChange={(e) => setCertificateNumber(e.target.value)} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="text-xs">Gross Amount (₹)</Label>
                    <Input type="number" min={0} value={grossAmountPaid} onChange={(e) => setGrossAmountPaid(e.target.value)} required />
                  </div>
                  <div>
                    <Label className="text-xs">TDS Deducted (₹)</Label>
                    <Input type="number" min={0} value={tdsDeducted} onChange={(e) => setTdsDeducted(e.target.value)} required />
                  </div>
                  <div>
                    <Label className="text-xs">26AS Credit (₹)</Label>
                    <Input type="number" min={0} value={tdsClaimedIn26AS} onChange={(e) => setTdsClaimedIn26AS(e.target.value)} />
                  </div>
                </div>
                <Button type="submit" className="w-full bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5">
                  <Plus className="w-4 h-4" /> Save TDS Credit
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">TDS Register & 26AS Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                <div className="h-24 bg-muted animate-pulse rounded-xl" />
              ) : !summary || summary.records.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">No TDS entries recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2">Deductor & Sec</th>
                        <th className="text-right py-2">Deducted</th>
                        <th className="text-right py-2">26AS</th>
                        <th className="text-left py-2 pl-3">Match</th>
                        <th className="text-right py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {summary.records.map((r) => (
                        <tr key={r.id} className="border-b border-border/40 last:border-0">
                          <td className="py-2.5">
                            <div className="font-semibold">{r.deductorName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              Sec {r.section} • {r.quarter} {r.deductorTan ? `• ${r.deductorTan}` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(r.tdsDeducted)}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatINR(r.tdsClaimedIn26AS)}</td>
                          <td className="py-2.5 pl-3">
                            <Badge variant="outline" className={`text-[10px] ${r.reconciled ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-800 border-amber-200"}`}>
                              {r.reconciled ? "Matched" : `Diff ${formatINR(r.variance)}`}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => handleDelete(r.id)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="p-3 rounded-xl bg-muted/30 border text-[11px] text-muted-foreground flex items-start gap-2">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#635BFF]" />
                <span>
                  {summary?.scopeNotice ||
                    "Individual TDS credit tracking & Form 26AS reconciliation. Official Form 24Q/26Q quarterly deductor filing requires TRACES / NSDL portal."}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}
