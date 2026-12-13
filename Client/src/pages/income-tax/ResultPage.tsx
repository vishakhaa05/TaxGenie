import React, { useContext, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  WizardContext,
  WizardProvider,
  useWizard,
} from "@/features/income-tax/context/WizardContext";
import HighlightBanner from "@/features/income-tax/components/HighlightBanner";
import RegimeCard from "@/features/income-tax/components/RegimeCard";
import BreakdownAccordion from "@/features/income-tax/components/BreakdownAccordion";
import ComparisonChart from "@/features/income-tax/components/ComparisonChart";
import BreakEvenCard from "@/features/income-tax/components/BreakEvenCard";
import WarningCallout from "@/features/income-tax/components/WarningCallout";
import ActionModals from "@/features/income-tax/components/ActionModals";
import { Calculator, ArrowLeft, ArrowRight, Loader2 } from "lucide-react";

const ResultPageContent: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    result,
    formData,
    updateFormData,
    calculate,
    isCalculating,
    calcError,
    resetWizard,
  } = useWizard();

  const [quickSalary, setQuickSalary] = useState<string>(
    formData.salaryAmount > 0 ? String(formData.salaryAmount) : "1500000"
  );

  const handleEditAnswers = () => {
    navigate("/income-tax?step=2");
  };

  const handleQuickCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    const salaryNum = Math.max(0, Number(quickSalary) || 0);
    const updated = {
      salaryPeriod: "yearly" as const,
      salaryAmount: salaryNum,
    };
    updateFormData(updated);
    await calculate(updated);
  };

  if (!result) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6 animate-in fade-in duration-300">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#635BFF]/10 text-[#635BFF] flex items-center justify-center shrink-0">
              <Calculator className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                {t("incomeTax.result.emptyTitle", "Compare Old vs New Tax Regimes")}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t(
                  "incomeTax.result.emptySubtitle",
                  "No active calculation found in this session. Enter your annual salary for a quick live calculation or launch the full 3-step Tax Calculator."
                )}
              </p>
            </div>
          </div>

          <form onSubmit={handleQuickCalculate} className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 space-y-1.5">
                <label
                  htmlFor="quick-salary-input"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Annual Gross Salary (₹) — FY {formData.taxYear || "2026-27"}
                </label>
                <input
                  id="quick-salary-input"
                  type="number"
                  min={0}
                  step="1000"
                  value={quickSalary}
                  onChange={(e) => setQuickSalary(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
                  placeholder="1500000"
                  required
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={isCalculating}
                  className="w-full sm:w-auto h-11 px-5 rounded-xl bg-[#635BFF] hover:bg-[#5249F5] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isCalculating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Calculating...</span>
                    </>
                  ) : (
                    <>
                      <span>Compare Regimes</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {calcError && (
              <p className="text-xs text-red-600 dark:text-red-400 font-medium">{calcError}</p>
            )}
          </form>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Need to include 80C, 80D, HRA, NPS, or Home Loan deductions?
            </span>
            <Link
              to="/income-tax"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#635BFF] hover:underline"
            >
              <span>Open Full 3-Step Tax Calculator</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { newRegime, oldRegime, recommended, breakEven } = result;
  const isNewRecommended = recommended === "new";
  const isOldRecommended = recommended === "old";
  const allWarnings = [...(newRegime.warnings || []), ...(oldRegime.warnings || [])];
  const fyLabel = formData.taxYear || "2026-27";

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Header with back button */}
      <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleEditAnswers}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Edit answers"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Your tax result
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              FY {fyLabel} (Assessment Year{" "}
              {fyLabel === "2024-25" ? "2025-26" : fyLabel === "2025-26" ? "2026-27" : "2027-28"})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleEditAnswers}
          className="text-xs font-bold text-[#635BFF] hover:underline cursor-pointer"
        >
          Edit answers
        </button>
      </div>

      {/* 1. Recommendation Banner */}
      <HighlightBanner comparison={result} />

      {/* 2. Side-by-Side Regime Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
        <div className={isOldRecommended ? "order-2 md:order-1" : "order-1"}>
          <RegimeCard
            result={newRegime}
            isRecommended={isNewRecommended}
            className="h-full"
          />
        </div>

        <div className={isOldRecommended ? "order-1 md:order-2" : "order-2"}>
          <RegimeCard
            result={oldRegime}
            isRecommended={isOldRecommended}
            className="h-full"
          />
        </div>
      </div>

      {/* 3. Break-Even Deduction Hint */}
      <BreakEvenCard breakEven={breakEven} recommended={recommended} />

      {/* 4. Engine Warnings Callouts */}
      <WarningCallout warnings={allWarnings} />

      {/* 5. Comparison Chart */}
      <ComparisonChart newRegime={newRegime} oldRegime={oldRegime} />

      {/* 6. Expandable Breakdown Accordion */}
      <BreakdownAccordion newRegime={newRegime} oldRegime={oldRegime} />

      {/* 7. Action Buttons & Disclaimer */}
      <ActionModals onEditAnswers={handleEditAnswers} onStartOver={resetWizard} />
    </div>
  );
};

export const ResultPage: React.FC = () => {
  const existing = useContext(WizardContext);
  if (existing) {
    return <ResultPageContent />;
  }
  return (
    <WizardProvider>
      <ResultPageContent />
    </WizardProvider>
  );
};

export default ResultPage;
