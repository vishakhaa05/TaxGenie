import { useEffect, useState } from "react";
import PageLayout from "@/components/page-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { TrendingUp, Plus, Trash2, AlertTriangle } from "lucide-react";
import {
  CapitalGainRow,
  CapitalGainsSummary,
  addCapitalGainTx,
  deleteCapitalGainTx,
  fetchCapitalGains,
} from "@/features/advanced/api";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(val || 0))}`;

const ASSET_LABELS: Record<CapitalGainRow["assetClass"], string> = {
  equity: "Listed Equity Shares",
  equity_mf: "Equity Mutual Funds",
  debt_mf: "Debt / Specified MF",
  property: "Real Estate / Property",
  vda: "Crypto / VDA (Sec 115BBH)",
  fno_intraday: "F&O / Intraday Trading",
  other: "Other Capital Asset",
};

export default function CapitalGainsPage() {
  const [financialYear, setFinancialYear] = useState("2026-27");
  const [transactions, setTransactions] = useState<CapitalGainRow[]>([]);
  const [summary, setSummary] = useState<CapitalGainsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const [assetClass, setAssetClass] = useState<CapitalGainRow["assetClass"]>("equity");
  const [assetName, setAssetName] = useState("");
  const [buyDate, setBuyDate] = useState("2024-01-15");
  const [sellDate, setSellDate] = useState("2026-06-15");
  const [buyValue, setBuyValue] = useState("");
  const [sellValue, setSellValue] = useState("");
  const [transferExpenses, setTransferExpenses] = useState("");
  const [exemptionSec54, setExemptionSec54] = useState("");
  const [tds194S, setTds194S] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchCapitalGains(financialYear);
      setTransactions(res.transactions);
      setSummary(res.summary);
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
      await addCapitalGainTx({
        financialYear,
        assetClass,
        assetName: assetName || ASSET_LABELS[assetClass],
        buyDate,
        sellDate,
        buyValue: Number(buyValue) || 0,
        sellValue: Number(sellValue) || 0,
        transferExpenses: Number(transferExpenses) || 0,
        exemptionSec54: Number(exemptionSec54) || 0,
        tds194S: Number(tds194S) || 0,
      });
      setAssetName("");
      setBuyValue("");
      setSellValue("");
      setTransferExpenses("");
      setExemptionSec54("");
      setTds194S("");
      toast.success("Capital gains transaction recorded & reclassified.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add transaction");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCapitalGainTx(id);
      toast.success("Deleted transaction.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    }
  };

  return (
    <PageLayout
      title="Capital Gains, VDA & F&O Ledger"
      subtitle="Asset-class holding period classification, Section 112A ₹1.25L exemption, STCL/LTCL loss set-off, and VDA 115BBH tracking"
      addMarginTop
      rightAction={
        <Select value={financialYear} onValueChange={setFinancialYear}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="2026-27">FY 2026-27</SelectItem>
            <SelectItem value="2025-26">FY 2025-26</SelectItem>
            <SelectItem value="2024-25">FY 2024-25</SelectItem>
          </SelectContent>
        </Select>
      }
    >
      <div className="space-y-6">
        {summary && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase">Equity STCG (20% u/s 111A)</div>
                <div className="text-xl font-bold tabular-nums mt-1">{formatINR(summary.netEquityStcg)}</div>
                <div className="text-xs text-muted-foreground mt-1">Tax before cess: {formatINR(summary.stcg111ATax)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase">Taxable LTCG (12.5%)</div>
                <div className="text-xl font-bold tabular-nums mt-1">
                  {formatINR(summary.netLtcg112ATaxable + summary.netOtherLtcg)}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  112A Exempted: {formatINR(summary.ltcg112AExemptionApplied)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase">VDA / Crypto (30% Flat)</div>
                <div className="text-xl font-bold tabular-nums mt-1">{formatINR(summary.vdaGains)}</div>
                <div className="text-xs text-amber-700 mt-1">
                  Disallowed VDA loss: {formatINR(summary.disallowedVdaLoss)}
                </div>
              </CardContent>
            </Card>
            <Card className="bg-[#172554] text-white">
              <CardContent className="p-5">
                <div className="text-xs text-slate-300 uppercase">Special-Rate CG Tax (pre-cess)</div>
                <div className="text-xl font-bold tabular-nums mt-1">{formatINR(summary.totalSpecialRateTaxBeforeCess)}</div>
                <div className="text-xs text-indigo-200 mt-1">
                  Carry-fwd Loss: STCL {formatINR(summary.carryForwardStcl)} • LTCL {formatINR(summary.carryForwardLtcl)}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Each asset class follows its statutory treatment: VDA (Crypto) gains are taxed at flat 30% u/s 115BBH without loss set-off; LTCL offsets only LTCG; F&amp;O is tracked as non-speculative business income.
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#635BFF]" />
                Add Asset Sale Transaction
              </CardTitle>
              <CardDescription>Auto-calculates holding days and loss set-off</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAdd} className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Asset Class</Label>
                  <Select value={assetClass} onValueChange={(v: any) => setAssetClass(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(ASSET_LABELS).map(([k, lbl]) => (
                        <SelectItem key={k} value={k}>{lbl}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Asset / Security Name</Label>
                  <Input value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="e.g., Nifty 50 ETF / BTC / Plot" required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Buy Date</Label>
                    <Input type="date" value={buyDate} onChange={(e) => setBuyDate(e.target.value)} required />
                  </div>
                  <div>
                    <Label className="text-xs">Sell Date</Label>
                    <Input type="date" value={sellDate} onChange={(e) => setSellDate(e.target.value)} required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Cost of Acquisition (₹)</Label>
                    <Input type="number" min={0} value={buyValue} onChange={(e) => setBuyValue(e.target.value)} required />
                  </div>
                  <div>
                    <Label className="text-xs">Sale Consideration (₹)</Label>
                    <Input type="number" min={0} value={sellValue} onChange={(e) => setSellValue(e.target.value)} required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Transfer Expenses (₹)</Label>
                    <Input type="number" min={0} value={transferExpenses} onChange={(e) => setTransferExpenses(e.target.value)} disabled={assetClass === "vda"} />
                  </div>
                  {assetClass === "vda" ? (
                    <div>
                      <Label className="text-xs">1% TDS u/s 194S (₹)</Label>
                      <Input type="number" min={0} value={tds194S} onChange={(e) => setTds194S(e.target.value)} />
                    </div>
                  ) : (
                    <div>
                      <Label className="text-xs">Sec 54/54EC Exemption (₹)</Label>
                      <Input type="number" min={0} value={exemptionSec54} onChange={(e) => setExemptionSec54(e.target.value)} />
                    </div>
                  )}
                </div>
                <Button type="submit" className="w-full bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5">
                  <Plus className="w-4 h-4" /> Record Transaction
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">Recorded Transactions ({transactions.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-24 bg-muted animate-pulse rounded-xl" />
              ) : transactions.length === 0 ? (
                <div className="text-center py-10 text-xs text-muted-foreground">
                  No capital gains transactions logged for FY {financialYear}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2">Asset & Class</th>
                        <th className="text-right py-2">Held</th>
                        <th className="text-left py-2 pl-2">Type</th>
                        <th className="text-right py-2">Gain / Loss</th>
                        <th className="text-right py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx) => (
                        <tr key={tx.id} className="border-b border-border/40 last:border-0">
                          <td className="py-2.5">
                            <div className="font-semibold">{tx.assetName}</div>
                            <div className="text-[11px] text-muted-foreground">{ASSET_LABELS[tx.assetClass]}</div>
                          </td>
                          <td className="py-2.5 text-right tabular-nums">{tx.holdingDays}d</td>
                          <td className="py-2.5 pl-2">
                            <Badge variant="outline" className="text-[10px]">{tx.gainClassification}</Badge>
                          </td>
                          <td className={`py-2.5 text-right tabular-nums font-semibold ${tx.taxableGain < 0 ? "text-red-600" : "text-[#16A34A]"}`}>
                            {formatINR(tx.taxableGain)}
                          </td>
                          <td className="py-2.5 text-right">
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => handleDelete(tx.id)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}
