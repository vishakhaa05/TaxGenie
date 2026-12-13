import { useState, useEffect } from "react";
import PageLayout from "@/components/page-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  Calculator,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Info,
  RefreshCw,
  IndianRupee,
  Sliders,
  BookOpen,
  RotateCcw,
} from "lucide-react";
import {
  useLazyAutoPullDeductionsQuery,
  useSimulateTaxOptimizationMutation,
} from "@/features/tax/taxAPI";
import { OptimizeTaxResponse } from "@/features/tax/taxType";

export default function TaxOptimizer() {
  const [taxYear, setTaxYear] = useState("2026-27");
  const [ageGroup, setAgeGroup] = useState<"below60" | "senior" | "superSenior">("below60");
  const [residentialStatus, setResidentialStatus] = useState<"resident" | "rnor" | "nonResident">("resident");

  const [salaryIncome, setSalaryIncome] = useState<number>(1800000);
  const [otherIncome, setOtherIncome] = useState<number>(50000);

  // Simulation deductions
  const [sec80C, setSec80C] = useState<number>(75000);
  const [sec80D_self, setSec80D_self] = useState<number>(0);
  const [sec80D_parents, setSec80D_parents] = useState<number>(0);
  const [parentsAreSenior, setParentsAreSenior] = useState<boolean>(false);
  const [sec80CCD1B, setSec80CCD1B] = useState<number>(0);
  const [sec80CCD2, setSec80CCD2] = useState<number>(0);
  const [hraExemption, setHraExemption] = useState<number>(0);
  const [homeLoanInterest, setHomeLoanInterest] = useState<number>(0);

  const [simulation, setSimulation] = useState<OptimizeTaxResponse | null>(null);

  const [triggerAutoPull, { isFetching: isPulling }] = useLazyAutoPullDeductionsQuery();
  const [simulateOptimization, { isLoading: isSimulating }] = useSimulateTaxOptimizationMutation();

  const runSimulation = async () => {
    try {
      const res = await simulateOptimization({
        taxYear,
        ageGroup,
        residentialStatus,
        salaryIncome,
        otherIncome,
        sec80C,
        sec80D_selfFamily: sec80D_self,
        sec80D_parents,
        parentsAreSenior,
        sec80CCD1B,
        sec80CCD2,
        hraExemption,
        homeLoanInterest,
      }).unwrap();
      if (res.success && Array.isArray(res.data?.scenarios)) {
        setSimulation(res.data);
      }
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to run deterministic tax simulation");
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      runSimulation();
    }, 250);
    return () => clearTimeout(timer);
  }, [
    taxYear,
    ageGroup,
    residentialStatus,
    salaryIncome,
    otherIncome,
    sec80C,
    sec80D_self,
    sec80D_parents,
    parentsAreSenior,
    sec80CCD1B,
    sec80CCD2,
    hraExemption,
    homeLoanInterest,
  ]);

  const handleAutoPull = async () => {
    try {
      const res = await triggerAutoPull(taxYear).unwrap();
      if (res.success && res.deductions) {
        const d = res.deductions;
        setSec80C(d.sec80C);
        setSec80D_self(d.sec80D);
        setHraExemption(d.hraExemption);
        setHomeLoanInterest(d.homeLoanInterest);
        toast.success(`Pulled ${d.totalPulledCount} tax-deductible transaction records!`);
      }
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to auto-pull transactions");
    }
  };

  const applySuggestedScenario = (recId: string, suggestedValue: number) => {
    if (recId === "rec-80ccd2") setSec80CCD2(suggestedValue);
    else if (recId === "rec-80c") setSec80C(suggestedValue);
    else if (recId === "rec-80ccd1b") setSec80CCD1B(suggestedValue);
    else if (recId === "rec-80d") {
      setSec80D_self(ageGroup === "below60" ? 25000 : 50000);
      setSec80D_parents(parentsAreSenior ? 50000 : 25000);
    }
    toast.success("Applied to what-if simulator & recalculated tax.");
  };

  const handleResetDeductions = () => {
    setSec80C(0);
    setSec80D_self(0);
    setSec80D_parents(0);
    setSec80CCD1B(0);
    setSec80CCD2(0);
    setHraExemption(0);
    setHomeLoanInterest(0);
  };

  const formatINR = (val?: number) =>
    `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(val || 0))}`;

  const baselineScenario = simulation?.scenarios?.[0];

  return (
    <PageLayout
      title="Intelligent Tax Optimiser"
      subtitle="Run deterministic what-if simulations across regimes and discover verified deduction headroom"
      addMarginTop
      rightAction={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleResetDeductions} className="gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Deductions
          </Button>
          <Button
            size="sm"
            onClick={handleAutoPull}
            disabled={isPulling}
            className="bg-[#635BFF] hover:bg-[#5249F5] text-white gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPulling ? "animate-spin" : ""}`} />
            {isPulling ? "Pulling..." : "Auto-Pull Expenses"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Top Summary KPI Strip */}
        {simulation && baselineScenario && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="border-border/80 bg-[#172554] text-white">
              <CardContent className="p-5">
                <div className="text-xs text-slate-300 uppercase tracking-wider">Current Best Tax</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  {formatINR(simulation.baselineBestTax)}
                </div>
                <div className="text-xs text-indigo-200 mt-1">
                  Recommended: {baselineScenario.bestRegime.toUpperCase()} Regime
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase tracking-wider">After Legal Optimization</div>
                <div className="text-2xl font-bold text-[#16A34A] tabular-nums mt-1">
                  {formatINR(simulation.optimizedBestTax)}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Optimal post-sim: {(simulation.bestRegimeAfterOptimization || "new").toUpperCase()}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase tracking-wider">Simulated Additional Savings</div>
                <div className="text-2xl font-bold text-[#635BFF] tabular-nums mt-1">
                  {formatINR(simulation.maxPotentialSavings)}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {(simulation.recommendations || []).length} eligible lever(s) analyzed
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground uppercase tracking-wider">Old vs New Gap (Baseline)</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  {formatINR(Math.abs(baselineScenario.newRegimeTax - baselineScenario.oldRegimeTax))}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  New: {formatINR(baselineScenario.newRegimeTax)} • Old: {formatINR(baselineScenario.oldRegimeTax)}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: What-if Scenario Controls */}
          <div className="lg:col-span-5 space-y-5">
            <Card className="border-border/80 shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-[#635BFF]" />
                  Taxpayer Profile & Income
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Financial Year</Label>
                    <Select value={taxYear} onValueChange={setTaxYear}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="2026-27">FY 2026-27</SelectItem>
                        <SelectItem value="2025-26">FY 2025-26</SelectItem>
                        <SelectItem value="2024-25">FY 2024-25</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Age Group</Label>
                    <Select value={ageGroup} onValueChange={(v: any) => setAgeGroup(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="below60">Below 60 yrs</SelectItem>
                        <SelectItem value="senior">Senior (60–79)</SelectItem>
                        <SelectItem value="superSenior">Super Senior (80+)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Residential Status (87A Eligibility)</Label>
                  <Select value={residentialStatus} onValueChange={(v: any) => setResidentialStatus(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="resident">Resident (ROR)</SelectItem>
                      <SelectItem value="rnor">RNOR</SelectItem>
                      <SelectItem value="nonResident">Non-Resident (NRI)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Annual Salary (₹)</Label>
                    <div className="relative">
                      <IndianRupee className="w-3.5 h-3.5 absolute left-2.5 top-3 text-muted-foreground" />
                      <Input
                        type="number"
                        min={0}
                        value={salaryIncome}
                        onChange={(e) => setSalaryIncome(Number(e.target.value) || 0)}
                        className="pl-7 tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Other Income (₹)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={otherIncome}
                      onChange={(e) => setOtherIncome(Number(e.target.value) || 0)}
                      className="tabular-nums"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/80 shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#635BFF]" />
                  Interactive What-If Sliders
                </CardTitle>
                <CardDescription>
                  Adjust deductions to trigger live recalculation via TaxGenie's deterministic engine
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  {
                    label: "Employer NPS u/s 80CCD(2) [Both Regimes]",
                    val: sec80CCD2,
                    set: setSec80CCD2,
                    max: Math.round(salaryIncome * 0.14),
                  },
                  {
                    label: "Section 80C (PPF, ELSS, EPF, Life)",
                    val: sec80C,
                    set: setSec80C,
                    max: 150000,
                  },
                  {
                    label: "Self NPS u/s 80CCD(1B)",
                    val: sec80CCD1B,
                    set: setSec80CCD1B,
                    max: 50000,
                  },
                  {
                    label: "80D Health Insurance (Self/Family)",
                    val: sec80D_self,
                    set: setSec80D_self,
                    max: ageGroup === "below60" ? 25000 : 50000,
                  },
                  {
                    label: "80D Health Insurance (Parents)",
                    val: sec80D_parents,
                    set: setSec80D_parents,
                    max: parentsAreSenior ? 50000 : 25000,
                  },
                  {
                    label: "HRA Exemption u/s 10(13A)",
                    val: hraExemption,
                    set: setHraExemption,
                    max: Math.round(salaryIncome * 0.5),
                  },
                  {
                    label: "Home Loan Interest u/s 24(b)",
                    val: homeLoanInterest,
                    set: setHomeLoanInterest,
                    max: 200000,
                  },
                ].map((item) => (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{item.label}</span>
                      <span className="font-semibold tabular-nums text-[#635BFF]">
                        {formatINR(item.val)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(item.max, 50000)}
                      step={2500}
                      value={item.val}
                      onChange={(e) => item.set(Number(e.target.value))}
                      className="w-full accent-[#635BFF] cursor-pointer"
                    />
                  </div>
                ))}

                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <Label className="text-xs">Parents are Senior Citizens (60+)</Label>
                  <Switch checked={parentsAreSenior} onCheckedChange={setParentsAreSenior} />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Panel: Scenario Comparison Table + Structured Recommendations */}
          <div className="lg:col-span-7 space-y-6">
            {/* Side-by-Side Scenario Comparison */}
            <Card className="border-border/80 shadow-xs">
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                    Side-by-Side Scenario Comparison
                  </CardTitle>
                  <CardDescription>
                    Every scenario below is recomputed live through FY {taxYear} slab and rebate rules
                  </CardDescription>
                </div>
                {isSimulating && <Badge variant="secondary">Recalculating...</Badge>}
              </CardHeader>
              <CardContent>
                {simulation && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="text-left py-2.5 pr-3 font-semibold">Scenario</th>
                          <th className="text-right py-2.5 px-3 font-semibold">New Regime</th>
                          <th className="text-right py-2.5 px-3 font-semibold">Old Regime</th>
                          <th className="text-right py-2.5 pl-3 font-semibold">Savings vs Baseline</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(simulation.scenarios || []).map((row) => (
                          <tr key={row.id} className="border-b border-border/40 last:border-0">
                            <td className="py-3 pr-3">
                              <div className="font-semibold text-foreground">{row.label}</div>
                              <div className="text-[11px] text-muted-foreground">{row.description}</div>
                            </td>
                            <td className="text-right py-3 px-3 tabular-nums font-medium">
                              {formatINR(row.newRegimeTax)}
                              {row.bestRegime === "new" && (
                                <Badge className="ml-1.5 text-[10px] bg-emerald-600 text-white">Best</Badge>
                              )}
                            </td>
                            <td className="text-right py-3 px-3 tabular-nums font-medium">
                              {formatINR(row.oldRegimeTax)}
                              {row.bestRegime === "old" && (
                                <Badge className="ml-1.5 text-[10px] bg-indigo-600 text-white">Best</Badge>
                              )}
                            </td>
                            <td className="text-right py-3 pl-3 tabular-nums font-bold text-[#16A34A]">
                              {row.savingsVsBaseline > 0 ? `+${formatINR(row.savingsVsBaseline)}` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Structured Recommendation Cards */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#635BFF]" />
                  Verified Optimization Opportunities
                </h3>
                <Badge variant="outline" className="text-xs">
                  Computed Tax Impact
                </Badge>
              </div>

              {(simulation?.recommendations || []).length === 0 ? (
                <Card className="border-border/80">
                  <CardContent className="p-6 text-center text-sm text-muted-foreground">
                    <CheckCircle2 className="w-8 h-8 text-[#16A34A] mx-auto mb-2" />
                    No additional statutory deduction headroom reduces your optimal tax under current parameters.
                  </CardContent>
                </Card>
              ) : (
                (simulation?.recommendations || []).map((rec) => (
                  <Card key={rec.id} className="border-border/80 shadow-xs">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="secondary" className="text-[11px] bg-indigo-50 text-[#172554] dark:bg-indigo-950/50 dark:text-indigo-200">
                              {rec.category}
                            </Badge>
                            <Badge
                              variant="outline"
                              className={`text-[11px] ${
                                rec.appliesInNewRegime
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                  : "border-amber-300 bg-amber-50 text-amber-800"
                              }`}
                            >
                              {rec.appliesInNewRegime ? "Valid in Both Regimes" : "Old Regime Only"}
                            </Badge>
                          </div>
                          <h4 className="text-sm font-bold pt-1">{rec.title}</h4>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <div className="text-[11px] text-muted-foreground">Calculated Tax Impact</div>
                          <div className="text-lg font-bold text-[#16A34A] tabular-nums">
                            {formatINR(rec.estimatedTaxImpact)}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground">{rec.reason}</p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-muted/30 p-3 rounded-xl border border-border/50">
                        <div>
                          <span className="font-semibold text-foreground">Current Situation: </span>
                          <span className="text-muted-foreground">{rec.currentFinancialSituation}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-foreground">Applicable Limit: </span>
                          <span className="text-muted-foreground">{rec.applicableLimit}</span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="font-semibold text-foreground">Suggested Action: </span>
                          <span className="text-muted-foreground">{rec.suggestedAction}</span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="font-semibold text-foreground">Eligibility: </span>
                          <span className="text-muted-foreground">{rec.eligibilityConditions}</span>
                        </div>
                      </div>

                      {rec.assumptions.length > 0 && (
                        <ul className="text-[11px] text-muted-foreground list-disc pl-4 space-y-0.5">
                          {rec.assumptions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
                        <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-[#635BFF]" />
                          {rec.reference}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => applySuggestedScenario(rec.id, rec.suggestedValue)}
                        >
                          Simulate in Calculator
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}

              <div className="p-3.5 rounded-xl border border-border/70 bg-muted/30 text-xs text-muted-foreground flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#635BFF] shrink-0 mt-0.5" />
                <span>{simulation?.disclaimer || "Estimates only — consult a Chartered Accountant before formal tax or investment decisions."}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
