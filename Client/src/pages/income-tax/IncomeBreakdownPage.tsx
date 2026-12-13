import React, { useState } from "react";
import { Calculator, Loader2, Layers } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calculateTaxDirect } from "@/features/income-tax/api";
import { AgeGroup, ComparisonResult, ResidentialStatus } from "@/features/income-tax/types";
import { toast } from "sonner";

const formatINR = (val?: number) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(val || 0))}`;

export default function IncomeBreakdownPage() {
  const [taxYear, setTaxYear] = useState("2026-27");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>("below60");
  const [residentialStatus, setResidentialStatus] = useState<ResidentialStatus>("resident");

  const [salary, setSalary] = useState("1200000");
  const [houseProperty, setHouseProperty] = useState("0");
  const [business, setBusiness] = useState("0");
  const [professional, setProfessional] = useState("0");
  const [capitalGainsStcg, setCapitalGainsStcg] = useState("0");
  const [capitalGainsLtcg, setCapitalGainsLtcg] = useState("0");
  const [interest, setInterest] = useState("0");
  const [dividend, setDividend] = useState("0");
  const [other, setOther] = useState("0");
  const [foreign, setForeign] = useState("0");
  const [tdsPaid, setTdsPaid] = useState("0");
  const [advanceTaxPaid, setAdvanceTaxPaid] = useState("0");
  const [includeSurcharge, setIncludeSurcharge] = useState(true);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ComparisonResult | null>(null);

  const n = (v: string) => Math.max(0, Math.round(Number(v) || 0));

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await calculateTaxDirect({
        taxYear,
        ageGroup,
        residentialStatus,
        salaryIncome: n(salary),
        otherIncome: 0,
        incomeHeads: {
          salary: n(salary),
          houseProperty: n(houseProperty),
          business: n(business),
          professional: n(professional),
          capitalGainsStcg: n(capitalGainsStcg),
          capitalGainsLtcg: n(capitalGainsLtcg),
          interest: n(interest),
          dividend: n(dividend),
          other: n(other),
          foreign: n(foreign),
        },
        tdsPaid: n(tdsPaid),
        advanceTaxPaid: n(advanceTaxPaid),
        includeSurcharge,
      });
      setResult(data);
    } catch (err: any) {
      toast.error(err?.message || "Failed to calculate multi-head income breakdown");
    } finally {
      setLoading(false);
    }
  };

  const headFields = [
    { id: "hb-salary", label: "Salary Income (₹)", val: salary, set: setSalary },
    { id: "hb-hp", label: "House Property Income (₹)", val: houseProperty, set: setHouseProperty },
    { id: "hb-biz", label: "Business Income (₹)", val: business, set: setBusiness },
    { id: "hb-prof", label: "Professional / 44ADA Income (₹)", val: professional, set: setProfessional },
    { id: "hb-stcg", label: "Capital Gains STCG u/s 111A (₹)", val: capitalGainsStcg, set: setCapitalGainsStcg },
    { id: "hb-ltcg", label: "Capital Gains LTCG u/s 112A (₹)", val: capitalGainsLtcg, set: setCapitalGainsLtcg },
    { id: "hb-int", label: "Interest Income (FD / Savings) (₹)", val: interest, set: setInterest },
    { id: "hb-div", label: "Dividend Income (₹)", val: dividend, set: setDividend },
    { id: "hb-other", label: "Other Sources Income (₹)", val: other, set: setOther },
    { id: "hb-foreign", label: "Foreign Income (₹)", val: foreign, set: setForeign },
  ];

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <Layers className="w-7 h-7 text-[#635BFF]" />
          <span>Multi-Head Income Breakdown</span>
        </h1>
        <p className="text-sm text-[#64748B] dark:text-slate-400 mt-1">
          Compute tax across Salary, House Property, Business/Profession, Special-Rate Capital Gains, Interest, Dividends, Foreign Income, and TDS settlement.
        </p>
      </div>

      <form onSubmit={handleCalculate} className="space-y-6">
        <Card className="border-[#E5E7EB] dark:border-slate-800 shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold">Taxpayer Configuration & Income Heads</CardTitle>
            <CardDescription>All calculations execute deterministically on the backend tax engine.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ib-fy">Financial Year</Label>
                <select
                  id="ib-fy"
                  value={taxYear}
                  onChange={(e) => setTaxYear(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="2026-27">FY 2026-27 (AY 2027-28)</option>
                  <option value="2025-26">FY 2025-26 (AY 2026-27)</option>
                  <option value="2024-25">FY 2024-25 (AY 2025-26)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ib-age">Age Category</Label>
                <select
                  id="ib-age"
                  value={ageGroup}
                  onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="below60">Below 60</option>
                  <option value="senior">Senior Citizen (60–79)</option>
                  <option value="superSenior">Super Senior (80+)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ib-res">Residential Status</Label>
                <select
                  id="ib-res"
                  value={residentialStatus}
                  onChange={(e) => setResidentialStatus(e.target.value as ResidentialStatus)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="resident">Resident (87A eligible)</option>
                  <option value="rnor">RNOR</option>
                  <option value="nonResident">Non-Resident (NRI)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              {headFields.map((f) => (
                <div key={f.id} className="space-y-1.5">
                  <Label htmlFor={f.id}>{f.label}</Label>
                  <Input
                    id={f.id}
                    type="number"
                    min={0}
                    value={f.val}
                    onChange={(e) => f.set(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-1.5">
                <Label htmlFor="ib-tds">TDS Already Paid (₹)</Label>
                <Input
                  id="ib-tds"
                  type="number"
                  min={0}
                  value={tdsPaid}
                  onChange={(e) => setTdsPaid(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ib-adv">Advance Tax Paid (₹)</Label>
                <Input
                  id="ib-adv"
                  type="number"
                  min={0}
                  value={advanceTaxPaid}
                  onChange={(e) => setAdvanceTaxPaid(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSurcharge}
                    onChange={(e) => setIncludeSurcharge(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Include surcharge above ₹50L
                </label>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="bg-[#172554] hover:bg-[#1E3A8A] dark:bg-[#635BFF] dark:hover:bg-[#7C75FF] text-white"
            >
              {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Calculator className="w-4 h-4 mr-2" />}
              Calculate Multi-Head Liability
            </Button>
          </CardContent>
        </Card>
      </form>

      {result && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[result.newRegime, result.oldRegime].map((reg) => (
            <Card key={reg.regime} className="border-[#E5E7EB] dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold capitalize flex items-center justify-between">
                  <span>{reg.regime} Regime</span>
                  <span className="text-lg font-bold text-[#635BFF] tabular-nums">
                    {formatINR(reg.totalTax)}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Gross Total Income</span>
                  <span className="font-semibold">{formatINR(reg.grossIncome)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Taxable Income</span>
                  <span className="font-semibold">{formatINR(reg.taxableIncome)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Special-Rate Capital Gains Tax</span>
                  <span>{formatINR(reg.specialRateTax)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Surcharge</span>
                  <span>{formatINR(reg.surcharge)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Health & Education Cess (4%)</span>
                  <span>{formatINR(reg.cess)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-bold">
                  <span>{(reg.refundDue || 0) > 0 ? "Expected Refund" : "Net Tax Payable"}</span>
                  <span className={(reg.refundDue || 0) > 0 ? "text-[#16A34A]" : "text-[#172554] dark:text-white"}>
                    {(reg.refundDue || 0) > 0 ? formatINR(reg.refundDue) : formatINR(reg.netTaxPayable)}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
