import React, { useState } from "react";
import { ShieldCheck, Calculator, Loader2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calculateTaxDirect } from "@/features/income-tax/api";
import { ComparisonResult } from "@/features/income-tax/types";
import { toast } from "sonner";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(val || 0))}`;

export default function DeductionsPage() {
  const [salaryIncome, setSalaryIncome] = useState("1500000");
  const [sec80C, setSec80C] = useState("150000");
  const [sec80CCD1B, setSec80CCD1B] = useState("50000");
  const [sec80CCD2, setSec80CCD2] = useState("0");
  const [sec80D, setSec80D] = useState("25000");
  const [sec80DParents, setSec80DParents] = useState("25000");
  const [parentsAreSenior, setParentsAreSenior] = useState(true);
  const [homeLoanInterest, setHomeLoanInterest] = useState("0");
  const [sec80E, setSec80E] = useState("0");
  const [sec80G, setSec80G] = useState("0");
  const [sec80TTA, setSec80TTA] = useState("10000");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ComparisonResult | null>(null);

  const n = (v: string) => Math.max(0, Math.round(Number(v) || 0));

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await calculateTaxDirect({
        ageGroup: "below60",
        salaryIncome: n(salaryIncome),
        otherIncome: 0,
        taxYear: "2026-27",
        deductions: {
          sec80C: n(sec80C),
          sec80CCD1B: n(sec80CCD1B),
          sec80CCD2: n(sec80CCD2),
          sec80D_selfFamily: n(sec80D),
          sec80D_parents: n(sec80DParents),
          parentsAreSenior,
          homeLoanInterest: n(homeLoanInterest),
          sec80E: n(sec80E),
          sec80G: n(sec80G),
          sec80TTA_TTB: n(sec80TTA),
        },
      });
      setResult(data);
    } catch (err: any) {
      toast.error(err?.message || "Failed to evaluate deduction eligibility");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <ShieldCheck className="w-7 h-7 text-[#635BFF]" />
          <span>Deductions & Exemptions Eligibility</span>
        </h1>
        <p className="text-sm text-[#64748B] dark:text-slate-400 mt-1">
          Test Chapter VI-A deductions and see exactly which claims apply under the Old Regime versus New Regime.
        </p>
      </div>

      <form onSubmit={handleEvaluate} className="space-y-5">
        <Card className="border-[#E5E7EB] dark:border-slate-800 shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold">Chapter VI-A & Housing Deduction Inputs</CardTitle>
            <CardDescription>
              Note: Most Chapter VI-A deductions apply only to the Old Regime, whereas Employer NPS (80CCD(2)) applies to both regimes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ded-sal">Annual Salary (₹)</Label>
                <Input id="ded-sal" type="number" min={0} value={salaryIncome} onChange={(e) => setSalaryIncome(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-80c">Section 80C (Cap ₹1,50,000)</Label>
                <Input id="ded-80c" type="number" min={0} value={sec80C} onChange={(e) => setSec80C(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-nps1b">NPS Self u/s 80CCD(1B) (Cap ₹50,000)</Label>
                <Input id="ded-nps1b" type="number" min={0} value={sec80CCD1B} onChange={(e) => setSec80CCD1B(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-nps2">Employer NPS u/s 80CCD(2) (Both Regimes)</Label>
                <Input id="ded-nps2" type="number" min={0} value={sec80CCD2} onChange={(e) => setSec80CCD2(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-80d">80D Health Self & Family (₹25k/₹50k)</Label>
                <Input id="ded-80d" type="number" min={0} value={sec80D} onChange={(e) => setSec80D(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-80dp">80D Parents Health (₹25k / ₹50k Senior)</Label>
                <Input id="ded-80dp" type="number" min={0} value={sec80DParents} onChange={(e) => setSec80DParents(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-hl">24(b) Home Loan Interest (Cap ₹2,00,000)</Label>
                <Input id="ded-hl" type="number" min={0} value={homeLoanInterest} onChange={(e) => setHomeLoanInterest(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-80e">80E Education Loan Interest (Actual)</Label>
                <Input id="ded-80e" type="number" min={0} value={sec80E} onChange={(e) => setSec80E(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-80g">80G Eligible Donations</Label>
                <Input id="ded-80g" type="number" min={0} value={sec80G} onChange={(e) => setSec80G(e.target.value)} className="tabular-nums" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ded-80tta">80TTA / 80TTB Savings Interest</Label>
                <Input id="ded-80tta" type="number" min={0} value={sec80TTA} onChange={(e) => setSec80TTA(e.target.value)} className="tabular-nums" />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={parentsAreSenior}
                    onChange={(e) => setParentsAreSenior(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Parents are Senior Citizens (60+)
                </label>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="bg-[#172554] hover:bg-[#1E3A8A] dark:bg-[#635BFF] dark:hover:bg-[#7C75FF] text-white"
            >
              {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Calculator className="w-4 h-4 mr-2" />}
              Evaluate Allowed Deductions
            </Button>
          </CardContent>
        </Card>
      </form>

      {result && (
        <div className="space-y-4">
          {result.oldRegime.warnings.some((w) => w.code === "DEDUCTION_CAPPED") && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Some entries exceeded statutory limits and were capped automatically:</p>
                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                  {result.oldRegime.warnings
                    .filter((w) => w.code === "DEDUCTION_CAPPED")
                    .map((w, idx) => (
                      <li key={idx}>
                        Section {w.params?.section}: entered {formatINR(w.params?.entered)}, capped at {formatINR(w.params?.allowed)}
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-[#E5E7EB] dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-base font-bold">New Regime Impact</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Standard Deduction</span>
                  <span className="font-semibold">{formatINR(result.newRegime.standardDeductionApplied)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">80CCD(2) Employer NPS Allowed</span>
                  <span className="font-semibold">{formatINR(result.newRegime.deductionsApplied.sec80CCD2 || 0)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-bold text-sm">
                  <span>Total Tax (New Regime)</span>
                  <span className="text-[#635BFF]">{formatINR(result.newRegime.totalTax)}</span>
                </div>
              </CardContent>
            </Card>

            <Card className="border-[#E5E7EB] dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-base font-bold">Old Regime Deductions Applied</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs tabular-nums">
                {Object.entries(result.oldRegime.deductionsApplied).map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-[#64748B]">{k}</span>
                    <span className="font-semibold">{formatINR(v)}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-bold text-sm">
                  <span>Total Tax (Old Regime)</span>
                  <span>{formatINR(result.oldRegime.totalTax)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
