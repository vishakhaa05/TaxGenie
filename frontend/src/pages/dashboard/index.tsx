import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Sparkles,
  Calculator,
  Receipt,
  Calendar,
  ArrowRight,
  TrendingUp,
  Clock,
  FileText,
  UploadCloud,
  Sliders,
  CheckCircle2,
  UserCheck,
  IndianRupee,
  Wallet,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from "recharts";
import { useAuth } from "@/auth/useAuth";
import { getDashboardSummaryApi, DashboardSummaryData } from "@/features/calculations/api";

function formatINR(amount: number): string {
  return `₹${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0))}`;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [activeTaxYear, setActiveTaxYear] = useState<string>("2026-27");
  const [dashboardData, setDashboardData] = useState<DashboardSummaryData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function fetchDashboard() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await getDashboardSummaryApi(activeTaxYear);
        if (isMounted && res.data) {
          setDashboardData(res.data);
        }
      } catch (err: any) {
        if (isMounted) {
          setErrorMsg(err?.message || "Unable to load your dashboard summary.");
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    fetchDashboard();
    return () => {
      isMounted = false;
    };
  }, [user, activeTaxYear]);

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  })();

  const displayName = user?.name
    ? user.name.split(" ")[0]
    : dashboardData?.userName
    ? dashboardData.userName.split(" ")[0]
    : null;

  const isRealUserData = Boolean(
    user && dashboardData && dashboardData.hasData && !dashboardData.isSample
  );
  const taxSummary = isRealUserData ? dashboardData?.taxSummary : undefined;
  const profileCompletion = dashboardData?.profileCompletion;

  const quickActions = [
    { label: "Calculate My Tax", href: "/income-tax", icon: Calculator },
    { label: "Compare Tax Regimes", href: "/income-tax/result", icon: Sliders },
    { label: "Ask AI Assistant", href: "/ai-advisor", icon: Sparkles },
    { label: "Upload Form 16", href: "/tax-documents", icon: FileText },
    { label: "Upload Tax Documents", href: "/tax-documents", icon: UploadCloud },
    { label: "Create GST Invoice", href: "/invoices/new", icon: Receipt },
    { label: "Check GST", href: "/gst", icon: IndianRupee },
    { label: "Explore Tax Savings", href: "/tax-optimizer", icon: TrendingUp },
  ];

  const incomeDonutSegments = (() => {
    const d = dashboardData?.charts?.incomeDonut;
    if (!isRealUserData || !d || !d.hasData) return [];
    return [
      { name: "Salary", value: d.salary, color: "#635BFF" },
      { name: "Business", value: d.business, color: "#172554" },
      { name: "Capital Gains", value: d.capitalGains, color: "#8B7CFF" },
      { name: "Other", value: d.other, color: "#16A34A" },
    ].filter((s) => s.value > 0);
  })();

  const taxOverTimeData = (() => {
    const t = dashboardData?.charts?.taxOverTime;
    if (!isRealUserData || !t) return [];
    return t.months.map((m, idx) => ({
      month: m,
      tax: t.currentYearData[idx] || 0,
    }));
  })();

  const deadlinesPreview = [
    { title: "GSTR-1 Outward Supplies", date: "11th Monthly", category: "GST" },
    { title: "GSTR-3B Summary & Tax", date: "20th Monthly", category: "GST" },
    { title: "ITR Filing (Non-Audit)", date: "31 Jul", category: "ITR" },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {displayName ? `${greeting}, ${displayName}` : `${greeting}, welcome to TaxGenie`}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-400 mt-1">
            Understand your taxes, compare regimes deterministically, and track GST compliance for FY {activeTaxYear}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user && profileCompletion && (
            <Link
              to="/account/profile"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:border-[#635BFF] transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#635BFF]" />
              <span>Profile {profileCompletion.percent}% complete</span>
            </Link>
          )}

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 text-xs font-semibold">
            <Calendar className="w-3.5 h-3.5 text-[#635BFF]" />
            <select
              aria-label="Select Financial Year"
              value={activeTaxYear}
              onChange={(e) => setActiveTaxYear(e.target.value)}
              className="bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="2026-27" className="dark:bg-[#101827]">FY 2026-27</option>
              <option value="2025-26" className="dark:bg-[#101827]">FY 2025-26</option>
              <option value="2024-25" className="dark:bg-[#101827]">FY 2024-25</option>
            </select>
          </div>

          <Link
            to="/income-tax"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#172554] hover:bg-[#1E3A8A] dark:bg-[#635BFF] dark:hover:bg-[#7C75FF] transition-colors shadow-xs"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Calculate Tax</span>
          </Link>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.label}
              to={action.href}
              className="group p-3 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 hover:border-[#635BFF] transition-all flex flex-col items-start gap-2 shadow-2xs"
            >
              <div className="p-2 rounded-lg bg-[#EEF2FF] dark:bg-[#172554] text-[#635BFF] dark:text-[#8B7CFF] group-hover:bg-[#635BFF] group-hover:text-white transition-colors">
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug">
                {action.label}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-[#DC2626] dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Onboarding Empty State (Zero invented financial numbers) */}
      {!isLoading && !isRealUserData && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="rounded-2xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800 p-6 sm:p-8 shadow-xs"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EEF2FF] dark:bg-[#172554] text-[#635BFF] dark:text-[#C7D2FE]">
                <Sparkles className="w-3.5 h-3.5" />
                {user ? "Complete Your First Assessment" : "No Login Required for Calculators"}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {user
                  ? "Enter your income or upload Form 16 to generate your live tax summary"
                  : "Calculate your Income Tax or GST in under 60 seconds"}
              </h2>
              <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed max-w-2xl">
                TaxGenie never displays dummy tax balances on your dashboard. Once you run and save an income tax calculation or create a GST invoice, your real tax liability, regime savings, and charts appear here automatically.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  to="/income-tax"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#635BFF] hover:bg-[#5249F5] text-white text-xs font-semibold transition-colors"
                >
                  <Calculator className="w-4 h-4" />
                  <span>Calculate My Tax</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                {user ? (
                  <Link
                    to="/account/profile"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F7F8FC] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:border-[#635BFF] transition-colors"
                  >
                    <UserCheck className="w-4 h-4 text-[#635BFF]" />
                    <span>Set Up Tax Profile</span>
                  </Link>
                ) : (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F7F8FC] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:border-[#635BFF] transition-colors"
                  >
                    <span>Sign In to Save Progress</span>
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 rounded-xl bg-[#172554] text-white p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#C7D2FE]">
                Quick Onboarding Checklist
              </p>
              <ul className="space-y-2.5 text-xs">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#8B7CFF] shrink-0" />
                  <span>1. Choose Financial Year & Age Group</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#8B7CFF] shrink-0" />
                  <span>2. Enter Salary / Business Income & 80C/80D</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#8B7CFF] shrink-0" />
                  <span>3. Compare Regimes & Ask TaxGenie AI</span>
                </li>
              </ul>
            </div>
          </div>
        </motion.div>
      )}

      {/* Real User Financial Overview (Only shown when real saved data exists) */}
      {!isLoading && isRealUserData && dashboardData && (
        <>
          {taxSummary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="p-5 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
                <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                  Total Annual Income
                </span>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatINR(taxSummary.grossIncome)}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1">
                  Eligible deductions & exemptions: <span className="font-semibold tabular-nums">{formatINR(taxSummary.totalDeductions)}</span>
                </p>
              </div>

              <div className="p-5 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                    Estimated Taxable Income
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EEF2FF] dark:bg-[#172554] text-[#635BFF] dark:text-[#C7D2FE]">
                    {taxSummary.recommendedRegime === "new" ? "New Regime" : "Old Regime"}
                  </span>
                </div>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatINR(taxSummary.taxableIncome)}
                </p>
                <p className="text-[11px] text-[#16A34A] mt-1 font-medium tabular-nums">
                  Regime savings: {formatINR(taxSummary.savings)}
                </p>
              </div>

              <div className="p-5 rounded-xl bg-[#172554] text-white border border-[#1E3A8A]">
                <span className="text-xs font-semibold text-[#C7D2FE]">
                  Estimated Tax Liability
                </span>
                <p className="text-2xl font-bold mt-1 tabular-nums">
                  {formatINR(taxSummary.estimatedTaxLiability)}
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-200 mt-2 pt-2 border-t border-white/10 tabular-nums">
                  <span>Paid (TDS + Adv): {formatINR(taxSummary.taxAlreadyPaid)}</span>
                  <span className="font-semibold">
                    {taxSummary.netPayableOrRefund >= 0
                      ? `Payable: ${formatINR(taxSummary.netPayableOrRefund)}`
                      : `Refund: ${formatINR(Math.abs(taxSummary.netPayableOrRefund))}`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* GST KPI Row when user has invoices */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                  GST Collected (This Month)
                </span>
                <Wallet className="w-4 h-4 text-[#635BFF]" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {dashboardData.kpis.gstCalculated.formattedValue}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1">
                {dashboardData.kpis.gstCalculated.badgeText}
              </p>
            </div>

            {taxSummary && (
              <div className="md:col-span-2 p-5 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Old vs New Regime Breakdown (Saved Calculation)
                  </h3>
                  <Link
                    to="/income-tax/result"
                    className="text-xs font-semibold text-[#635BFF] hover:underline"
                  >
                    Full breakdown →
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] dark:border-slate-800 text-[#64748B] dark:text-slate-400">
                        <th className="py-1.5 font-semibold">Component</th>
                        <th className="py-1.5 font-semibold text-right">New Regime</th>
                        <th className="py-1.5 font-semibold text-right">Old Regime</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                      <tr>
                        <td className="py-1.5 text-slate-700 dark:text-slate-300">Taxable Income</td>
                        <td className="py-1.5 text-right font-semibold">{formatINR(taxSummary.newRegime.taxableIncome)}</td>
                        <td className="py-1.5 text-right font-semibold">{formatINR(taxSummary.oldRegime.taxableIncome)}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-slate-700 dark:text-slate-300">Deductions & Exemptions</td>
                        <td className="py-1.5 text-right">{formatINR(taxSummary.newRegime.deductionsAndExemptions)}</td>
                        <td className="py-1.5 text-right">{formatINR(taxSummary.oldRegime.deductionsAndExemptions)}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-slate-700 dark:text-slate-300">Cess & Surcharge</td>
                        <td className="py-1.5 text-right">{formatINR(taxSummary.newRegime.cess + taxSummary.newRegime.surcharge)}</td>
                        <td className="py-1.5 text-right">{formatINR(taxSummary.oldRegime.cess + taxSummary.oldRegime.surcharge)}</td>
                      </tr>
                      <tr className="font-bold text-slate-900 dark:text-white">
                        <td className="py-1.5">Total Estimated Tax</td>
                        <td className="py-1.5 text-right text-[#635BFF] dark:text-[#8B7CFF]">{formatINR(taxSummary.newRegime.totalTax)}</td>
                        <td className="py-1.5 text-right">{formatINR(taxSummary.oldRegime.totalTax)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Charts Row from Real Saved Data */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Saved Regime Comparisons
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Generated from your saved tax calculations
                  </p>
                </div>
              </div>
              {dashboardData.charts.regimeComparison.length > 0 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboardData.charts.regimeComparison} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" opacity={0.6} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val) => `₹${Math.round(val / 1000)}k`}
                      />
                      <Tooltip
                        formatter={(val: any) => [formatINR(Number(val)), "Tax"]}
                        contentStyle={{
                          backgroundColor: "#101827",
                          borderRadius: "8px",
                          border: "1px solid #1E293B",
                          color: "#fff",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="newTax" fill="#635BFF" radius={[4, 4, 0, 0]} name="New Regime" />
                      <Bar dataKey="oldTax" fill="#172554" radius={[4, 4, 0, 0]} name="Old Regime" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-52 flex flex-col items-center justify-center text-center text-xs text-[#64748B]">
                  <p>No saved income tax calculations yet.</p>
                  <Link to="/income-tax" className="text-[#635BFF] font-semibold mt-1 hover:underline">
                    Run your first calculation →
                  </Link>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Income Distribution
                </h3>
                {incomeDonutSegments.length > 0 && (
                  <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                    {formatINR(dashboardData.charts.incomeDonut.total)}
                  </span>
                )}
              </div>
              {incomeDonutSegments.length > 0 ? (
                <>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={incomeDonutSegments}
                          cx="50%"
                          cy="50%"
                          innerRadius={42}
                          outerRadius={64}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {incomeDonutSegments.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: any) => [formatINR(Number(val)), "Amount"]}
                          contentStyle={{
                            backgroundColor: "#101827",
                            borderRadius: "8px",
                            border: "1px solid #1E293B",
                            color: "#fff",
                            fontSize: "12px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3 text-xs pt-2">
                    {incomeDonutSegments.map((seg) => (
                      <span key={seg.name} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                        {seg.name}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <div className="h-52 flex items-center justify-center text-xs text-[#64748B]">
                  Save a tax calculation to view your income split.
                </div>
              )}
            </div>
          </div>

          {/* Monthly Trend + Recent Activity + Deadlines */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 p-5 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Tax Trend Across FY
              </h3>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={taxOverTimeData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" opacity={0.5} />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: any) => [formatINR(Number(val)), "Tax"]}
                      contentStyle={{
                        backgroundColor: "#101827",
                        borderRadius: "8px",
                        border: "1px solid #1E293B",
                        color: "#fff",
                        fontSize: "12px",
                      }}
                    />
                    <Area type="monotone" dataKey="tax" stroke="#635BFF" fill="#635BFF" fillOpacity={0.18} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#635BFF]" />
                  Recent Activity
                </h3>
                <Link to="/history" className="text-xs font-semibold text-[#635BFF] hover:underline">
                  View all
                </Link>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-2">
                {dashboardData.recentActivity.slice(0, 5).map((act) => (
                  <Link
                    key={act.id}
                    to={act.route}
                    className="py-2.5 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1 rounded transition-colors"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{act.name}</p>
                      <p className="text-[11px] text-[#64748B]">{act.date} • {act.badge}</p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-bold text-slate-900 dark:text-white">{formatINR(act.amount)}</p>
                      <span className="text-[10px] font-semibold text-[#16A34A]">{act.status}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 p-5 rounded-xl bg-white dark:bg-[#101827] border border-[#E5E7EB] dark:border-slate-800">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#635BFF]" />
                  Upcoming Deadlines
                </h3>
                <Link to="/deadlines" className="text-xs font-semibold text-[#635BFF] hover:underline">
                  Calendar
                </Link>
              </div>
              <div className="space-y-3 mt-3">
                {deadlinesPreview.map((d) => (
                  <div key={d.title} className="flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{d.title}</p>
                      <p className="text-[11px] text-[#64748B]">{d.date}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EEF2FF] dark:bg-[#172554] text-[#172554] dark:text-[#C7D2FE]">
                      {d.category}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
