import React, { useState } from "react";
import { NavLink, useLocation, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LayoutDashboard,
  Calculator,
  Receipt,
  Sparkles,
  Calendar,
  BookOpen,
  Settings,
  ChevronDown,
  ChevronRight,
  X,
  ArrowLeftRight,
  Briefcase,
  TrendingUp,
  FolderLock,
  FileBarChart,
  FileCheck,
} from "lucide-react";
import Logo from "../logo/logo";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
  subItems?: { label: string; href: string }[];
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const location = useLocation();

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    overview: true,
    incomeTax: true,
    gst: false,
  });

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const primaryNavItems: NavItem[] = [
    {
      key: "overview",
      label: t("nav.overview", "Overview"),
      href: "/overview",
      icon: LayoutDashboard,
    },
    {
      key: "aiAssistant",
      label: t("nav.aiAssistant", "AI Tax Assistant"),
      href: "/ai-advisor",
      icon: Sparkles,
      badge: "Gemini",
    },
    {
      key: "incomeTax",
      label: t("nav.incomeTax", "Income Tax"),
      href: "/income-tax",
      icon: Calculator,
      subItems: [
        { label: t("nav.calculator", "Tax Calculator"), href: "/income-tax" },
        { label: t("nav.compareRegimes", "Old vs New Regime"), href: "/income-tax/result" },
        { label: "Tax Optimiser", href: "/tax-optimizer" },
        { label: "Income Breakdown", href: "/income-tax/breakdown" },
        { label: "Deductions", href: "/income-tax/deductions" },
        { label: t("nav.history", "Saved Calculations"), href: "/income-tax/history" },
      ],
    },
    {
      key: "documents",
      label: "Documents",
      href: "/tax-documents",
      icon: FolderLock,
      subItems: [
        { label: "Document Upload", href: "/tax-documents" },
        { label: "Form 16", href: "/tax-documents?tab=form_16" },
        { label: "AIS / TIS", href: "/tax-documents?tab=ais" },
        { label: "Form 26AS", href: "/tax-documents?tab=form_26as" },
        { label: "Review Queue", href: "/tax-documents?tab=review" },
      ],
    },
    {
      key: "gst",
      label: t("nav.gstAndInvoices", "GST & Invoices"),
      href: "/gst/dashboard",
      icon: Receipt,
      subItems: [
        { label: "GST Dashboard", href: "/gst/dashboard" },
        { label: t("nav.gstCalculator", "GST Calculator"), href: "/gst" },
        { label: t("nav.invoices", "Invoice Management"), href: "/invoices" },
        { label: "Sales Register", href: "/gst/sales-register" },
        { label: "Purchase Register", href: "/gst/purchase-register" },
        { label: "ITC Reconciliation", href: "/gst/reconciliation" },
        { label: "GST Reports", href: "/gst/reports" },
        { label: t("nav.customers", "Customers"), href: "/invoices/customers" },
        { label: t("nav.businessProfile", "Business Profile"), href: "/invoices/settings" },
      ],
    },
    {
      key: "capitalGains",
      label: "Capital Gains",
      href: "/capital-gains",
      icon: TrendingUp,
    },
    {
      key: "tds",
      label: "TDS",
      href: "/tds",
      icon: FileCheck,
    },
    {
      key: "deadlines",
      label: t("nav.deadlines", "Tax Calendar"),
      href: "/deadlines",
      icon: Calendar,
    },
    {
      key: "reports",
      label: "Reports",
      href: "/reports",
      icon: FileBarChart,
    },
    {
      key: "learn",
      label: t("nav.learn", "Tax Glossary"),
      href: "/learn",
      icon: BookOpen,
    },
  ];

  const workspaceItems: NavItem[] = [
    {
      key: "transactions",
      label: "Transactions",
      href: "/transactions",
      icon: ArrowLeftRight,
    },
    {
      key: "business",
      label: "Business Finance",
      href: "/business",
      icon: Briefcase,
    },
    {
      key: "forecasting",
      label: "Cash Flow & Health",
      href: "/forecasting",
      icon: TrendingUp,
    },
    {
      key: "settings",
      label: "Settings & Profile",
      href: "/settings",
      icon: Settings,
    },
  ];

  const renderNavGroup = (items: NavItem[]) => (
    <ul className="space-y-1">
      {items.map((item) => {
        const Icon = item.icon;
        const isItemActive =
          location.pathname === item.href ||
          (item.href === "/overview" && location.pathname === "/") ||
          (item.href === "/settings" && location.pathname === "/account/profile") ||
          (item.subItems && item.subItems.some((sub) => location.pathname === sub.href));
        const hasSubItems = Boolean(item.subItems && item.subItems.length > 0);
        const isExpanded = expandedSections[item.key];

        return (
          <li key={item.key} className="relative">
            <div
              className={`group flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isItemActive
                  ? "bg-[#172554] text-white font-semibold border border-[#635BFF]/40 shadow-xs"
                  : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
              }`}
            >
              <NavLink
                to={item.href}
                onClick={() => {
                  if (!hasSubItems && window.innerWidth < 1024) onClose();
                }}
                className="flex items-center gap-3 flex-1 overflow-hidden"
              >
                <Icon
                  className={`w-4 h-4 transition-colors shrink-0 ${
                    isItemActive ? "text-[#8B7CFF]" : "text-slate-400 group-hover:text-[#8B7CFF]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </NavLink>

              {item.badge && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 bg-[#635BFF]/20 text-[#C7D2FE] border border-[#635BFF]/40">
                  {item.badge}
                </span>
              )}

              {hasSubItems && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleSection(item.key);
                  }}
                  className="p-1 text-slate-400 hover:text-white transition-colors"
                  aria-label={`Toggle ${item.label} sub-items`}
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            {hasSubItems && isExpanded && (
              <ul className="mt-1 pl-9 pr-2 space-y-1">
                {item.subItems!.map((sub) => {
                  const isSubActive = location.pathname === sub.href;
                  return (
                    <li key={sub.href}>
                      <NavLink
                        to={sub.href}
                        onClick={() => {
                          if (window.innerWidth < 1024) onClose();
                        }}
                        className={`block py-1.5 px-2.5 rounded-md text-xs transition-colors ${
                          isSubActive
                            ? "text-white font-semibold bg-[#635BFF]/25 border-l-2 border-[#635BFF]"
                            : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                        }`}
                      >
                        {sub.label}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-40 lg:hidden backdrop-blur-xs"
          onClick={onClose}
        />
      )}

      <aside
        aria-label="Primary Navigation"
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-[#101827] text-slate-300 border-r border-slate-800 flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <Logo url="/overview" theme="dark" />

          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
          <div>
            <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2 block">
              Tax & Compliance
            </span>
            {renderNavGroup(primaryNavItems)}
          </div>

          <div>
            <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2 block">
              Finance & Workspace
            </span>
            {renderNavGroup(workspaceItems)}
          </div>
        </div>

        <div className="p-3.5 border-t border-slate-800 bg-[#0B1120]">
          <div className="flex items-center justify-between text-xs text-slate-400 px-2 py-1">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
              FY 2026-27 Active
            </span>
            <Link to="/income-tax" className="text-[#8B7CFF] font-semibold hover:underline">
              Calculate
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
