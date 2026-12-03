import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useWizard } from "@/features/income-tax/context/WizardContext";
import HighlightBanner from "@/features/income-tax/components/HighlightBanner";
import RegimeCard from "@/features/income-tax/components/RegimeCard";
import BreakdownAccordion from "@/features/income-tax/components/BreakdownAccordion";
import ComparisonChart from "@/features/income-tax/components/ComparisonChart";
import BreakEvenCard from "@/features/income-tax/components/BreakEvenCard";
import WarningCallout from "@/features/income-tax/components/WarningCallout";
import ActionModals from "@/features/income-tax/components/ActionModals";
import { Calculator, ArrowLeft, CheckCircle2, ChevronRight, Bookmark, Check } from "lucide-react";
import { formatINR } from "@/features/income-tax/utils/formatINR";

export const ResultPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { result, goToStep, resetWizard } = useWizard();
  const [preferredRegime, setPreferredRegime] = useState<string | null>(null);

  // If no result exists in context or sessionStorage, provide fallback matching mockup
  const fallbackResult = {
    newRegime: {
      regime: "new" as const,
      grossIncome: 1200000,
      standardDeductionApplied: 75000,
      deductionsApplied: {},
      taxableIncome: 1125000,
      taxBeforeRebate: 93750,
      rebateApplied: 0,
      marginalReliefApplied: 0,
      taxAfterRebate: 93750,
      cess: 3750,
      totalTax: 97500,
      effectiveRatePercent: 8.1,
      monthlyTax: 8125,
      steps: [],
      warnings: [],
      slabBreakdown: [],
    },
    oldRegime: {
      regime: "old" as const,
      grossIncome: 1200000,
      standardDeductionApplied: 50000,
      deductionsApplied: {},
      taxableIncome: 1150000,
      taxBeforeRebate: 247500,
      rebateApplied: 0,
      marginalReliefApplied: 0,
      taxAfterRebate: 247500,
      cess: 9900,
      totalTax: 257400,
      effectiveRatePercent: 21.4,
      monthlyTax: 21450,
      steps: [],
      warnings: [],
      slabBreakdown: [],
    },
    recommended: "new" as const,
    savings: 159900,
    breakEven: 375000,
    savingsPercent: 62.1,
  };

  const activeResult = result || fallbackResult;
  const { newRegime, oldRegime, recommended, savings, breakEven } = activeResult;

  const isNewRecommended = recommended === "new";
  const isOldRecommended = recommended === "old";
  const allWarnings = [...(newRegime.warnings || []), ...(oldRegime.warnings || [])];

  const handleEditAnswers = () => {
    navigate("/income-tax?step=2");
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Header with back button */}
      <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleEditAnswers}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Edit answers"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Your tax result
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              FY 2026-27 (Assessment Year 2027-28)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleEditAnswers}
          className="text-xs font-bold text-[#0B3B2C] dark:text-[#34D399] hover:underline"
        >
          Edit answers
        </button>
      </div>

      {/* 1. Giant Deep Forest Green Recommendation Banner (Matching Screen 4) */}
      <HighlightBanner comparison={activeResult} />

      {/* 2. Side-by-Side Regime Cards (Mint Green vs Peach) */}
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

      {/* 3. Break-Even Deduction Hint (Gold card matching Screen 4) */}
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

export default ResultPage;
