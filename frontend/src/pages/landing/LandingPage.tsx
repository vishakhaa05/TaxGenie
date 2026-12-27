import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Calculator,
  Receipt,
  FileText,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import ThemeToggle from "@/components/layout/ThemeToggle";
import LanguageSwitch from "@/components/layout/LanguageSwitch";
import Logo from "@/components/logo/logo";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/react";
import { calculateTaxDirect } from "@/features/income-tax/api";
import { ComparisonResult } from "@/features/income-tax/types";

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();

  const [annualSalary, setAnnualSalary] = useState<number>(1500000);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  // Real-time deterministic preview powered strictly by backend /api/tax/calculate
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setCalcError(null);
      try {
        const res = await calculateTaxDirect({
          ageGroup: "below60",
          salaryIncome: annualSalary,
          otherIncome: 0,
          taxYear: "2026-27",
        });
        if (active) setResult(res);
      } catch (err: any) {
        if (active) setCalcError(err?.message || "Unable to connect to tax calculation engine.");
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [annualSalary]);

  const presets = [500000, 1000000, 1200000, 1500000, 2000000];

  const formatINR = (val: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val);

  const newTax = result?.newRegime.totalTax ?? 0;
  const oldTax = result?.oldRegime.totalTax ?? 0;
  const savings = result?.savings ?? 0;
  const recommended =
    result?.recommended === "old" ? "Old" : result?.recommended === "new" ? "New" : "Either";
  const newPct = result?.newRegime.effectiveRatePercent ?? 0;
  const oldPct = result?.oldRegime.effectiveRatePercent ?? 0;

  return (
    <div className="min-h-screen bg-[#F7F8FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      <header className="sticky top-0 z-50 bg-white/90 dark:bg-[#101827]/90 backdrop-blur-md border-b border-[#E5E7EB] dark:border-slate-800 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto h-16 flex items-center justify-between gap-4">
          <Logo url="/" size="md" theme="auto" />

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <Link to="/income-tax" className="hover:text-[#635BFF] transition-colors">
              Income Tax
            </Link>
            <Link to="/gst" className="hover:text-[#635BFF] transition-colors">
              GST
            </Link>
            <Link to="/invoices" className="hover:text-[#635BFF] transition-colors">
              Invoices
            </Link>
            <Link to="/learn" className="hover:text-[#635BFF] transition-colors">
              Learn
            </Link>
            <Link to="/deadlines" className="hover:text-[#635BFF] transition-colors">
              Deadlines
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <LanguageSwitch />
            <ThemeToggle />

            <Show when="signed-in">
              <div className="flex items-center gap-2.5">
                <Link
                  to="/overview"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#172554] dark:bg-[#635BFF] text-white hover:opacity-95 shadow-xs transition-all"
                >
                  Dashboard
                </Link>
                <UserButton />
              </div>
            </Show>
            <Show when="signed-out">
              <div className="flex items-center gap-2">
                <SignInButton mode="modal">
                  <button
                    type="button"
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#635BFF] transition-colors cursor-pointer"
                  >
                    Sign In
                  </button>
                </SignInButton>
                <SignUpButton mode="modal">
                  <button
                    type="button"
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#172554] dark:bg-[#635BFF] text-white hover:opacity-95 shadow-xs transition-all cursor-pointer"
                  >
                    Get Started
                  </button>
                </SignUpButton>
              </div>
            </Show>
          </div>
        </div>
      </header>

      <section className="pt-12 pb-16 sm:pt-16 sm:pb-24 px-4 sm:px-6 max-w-5xl mx-auto w-full text-center">
        <div className="space-y-3 mb-10">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-[#172554] dark:text-white tracking-tight">
            Your tax, made simple.
          </h1>
          <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Understand your taxes, discover eligible savings, manage GST, and make confident financial decisions with an intelligent AI assistant.
          </p>
        </div>

        <div className="bg-white dark:bg-[#101827] rounded-2xl p-6 sm:p-8 border border-[#E5E7EB] dark:border-slate-800 shadow-lg max-w-2xl mx-auto text-left space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB] dark:border-slate-800">
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#635BFF]" />
              Live engine preview: Old vs New Regime
            </span>
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
              FY 2026-27
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Annual Salary (₹)
              </label>
              <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {formatINR(annualSalary)}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {presets.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAnnualSalary(amt)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer tabular-nums ${
                    annualSalary === amt
                      ? "bg-[#172554] dark:bg-[#635BFF] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  ₹{(amt / 100000).toFixed(0)}L
                </button>
              ))}
            </div>
          </div>

          {calcError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 text-xs text-[#DC2626]">
              {calcError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 sm:p-5 rounded-xl bg-[#EEF2FF] dark:bg-[#172554]/50 border border-indigo-200 dark:border-indigo-800 text-left">
              <span className="text-[11px] font-bold text-[#635BFF] dark:text-[#C7D2FE] uppercase tracking-wider block">
                New regime
              </span>
              <div className="text-2xl sm:text-3xl font-bold text-[#172554] dark:text-white mt-1 tabular-nums flex items-center gap-2">
                {loading ? <Loader2 className="w-5 h-5 animate-spin text-[#635BFF]" /> : formatINR(newTax)}
              </div>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 mt-0.5 block tabular-nums">
                Effective rate: {newPct}%
              </span>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-[#F7F8FC] dark:bg-slate-800/70 border border-[#E5E7EB] dark:border-slate-700 text-left">
              <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 uppercase tracking-wider block">
                Old regime (no deductions)
              </span>
              <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {loading ? "..." : formatINR(oldTax)}
              </div>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5 block tabular-nums">
                Effective rate: {oldPct}%
              </span>
            </div>
          </div>

          <div
            onClick={() => navigate(`/income-tax?income=${annualSalary}&step=2`)}
            className="p-4 rounded-xl bg-[#172554] text-white flex items-center justify-between cursor-pointer hover:bg-[#1E3A8A] shadow-sm transition-all group"
          >
            <div>
              <p className="text-[11px] font-semibold text-[#8B7CFF] uppercase tracking-wider">
                Engine Recommendation
              </p>
              <p className="text-sm sm:text-base font-bold mt-0.5 tabular-nums">
                {result
                  ? savings > 0
                    ? `You save ${formatINR(savings)} with the ${recommended} regime`
                    : "Both regimes yield equal tax at this income level"
                  : "Calculating via statutory rules..."}
              </p>
            </div>
            <ArrowRight className="w-5 h-5 text-[#8B7CFF] group-hover:translate-x-1 transition-transform shrink-0" />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#64748B] dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
              Calculators work without login
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
              Deterministic backend rules
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
              Estimates only — consult a CA
            </span>
          </div>
        </div>
      </section>

      <section className="py-10 px-4 sm:px-6 max-w-5xl mx-auto w-full">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            to="/income-tax"
            className="p-6 rounded-2xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 shadow-xs hover:border-[#635BFF] transition-all text-left space-y-3 group"
          >
            <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#172554] text-[#635BFF] flex items-center justify-center">
              <Calculator className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Income Tax</h3>
            <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
              Old vs new regime comparison, 9 income heads, step-by-step slab breakdown, and deduction eligibility.
            </p>
          </Link>

          <Link
            to="/gst"
            className="p-6 rounded-2xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 shadow-xs hover:border-[#635BFF] transition-all text-left space-y-3 group"
          >
            <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#172554] text-[#635BFF] flex items-center justify-center">
              <Receipt className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">GST Management</h3>
            <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
              Inclusive & exclusive GST calculator, CGST/SGST/IGST splits, and GSTIN validation.
            </p>
          </Link>

          <Link
            to="/invoices"
            className="p-6 rounded-2xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 shadow-xs hover:border-[#635BFF] transition-all text-left space-y-3 group"
          >
            <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#172554] text-[#635BFF] flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Invoices & PDF</h3>
            <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
              Generate tax invoices and bills of supply with automatic numbering and downloadable PDFs.
            </p>
          </Link>
        </div>
      </section>

      <section className="py-10 px-4 sm:px-6 max-w-5xl mx-auto w-full">
        <div className="p-8 sm:p-10 rounded-2xl bg-[#172554] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-md">
          <div className="space-y-1">
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Ready to plan your taxes with clarity?
            </h3>
            <p className="text-xs sm:text-sm text-indigo-200">
              Launch the guided workspace or ask TaxGenie AI directly.
            </p>
          </div>

          <button
            onClick={() => navigate("/income-tax")}
            className="px-6 py-3 rounded-lg bg-[#635BFF] hover:bg-[#5249F5] text-white font-semibold text-sm shadow-sm transition-all self-start sm:self-auto shrink-0 cursor-pointer"
          >
            Calculate your tax
          </button>
        </div>
      </section>

      <footer className="py-6 text-center text-xs text-[#64748B] border-t border-[#E5E7EB] dark:border-slate-800">
        <p>Estimates only, consult a Chartered Accountant. © {new Date().getFullYear()} TaxGenie AI.</p>
      </footer>
    </div>
  );
};

export default LandingPage;
