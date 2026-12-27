import React, { useMemo, useState } from "react";
import { Calendar, CheckCircle2, Clock, Filter, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface DeadlineItem {
  id: string;
  title: string;
  category: "Income Tax" | "Advance Tax" | "GST" | "TDS";
  dueDate: string;
  frequency: string;
  appliesTo: string;
  description: string;
}

const TAX_DEADLINES: DeadlineItem[] = [
  {
    id: "gstr-1-monthly",
    title: "GSTR-1 (Outward Supplies)",
    category: "GST",
    dueDate: "11th of every month",
    frequency: "Monthly",
    appliesTo: "Regular GST taxpayers (turnover > ₹5 Cr or monthly filers)",
    description: "Details of all outward sales invoices and debit/credit notes issued during the month.",
  },
  {
    id: "gstr-3b-monthly",
    title: "GSTR-3B Summary & Tax Payment",
    category: "GST",
    dueDate: "20th of every month",
    frequency: "Monthly",
    appliesTo: "Regular GST registered businesses",
    description: "Self-assessed summary return declaring output GST, eligible ITC claimed, and net GST payment.",
  },
  {
    id: "tds-payment",
    title: "Monthly TDS Deposit (Challan 281)",
    category: "TDS",
    dueDate: "7th of following month",
    frequency: "Monthly",
    appliesTo: "Employers & businesses deducting TDS (March TDS due by 30 Apr)",
    description: "Deposit tax deducted at source during the preceding month to the government.",
  },
  {
    id: "adv-q1",
    title: "Advance Tax — Installment 1 (15%)",
    category: "Advance Tax",
    dueDate: "15 June",
    frequency: "Quarterly",
    appliesTo: "Taxpayers with net tax liability ≥ ₹10,000 after TDS",
    description: "Pay at least 15% of estimated annual income tax liability to avoid Section 234C interest.",
  },
  {
    id: "itr-non-audit",
    title: "Income Tax Return (ITR) — Non-Audit",
    category: "Income Tax",
    dueDate: "31 July",
    frequency: "Annual",
    appliesTo: "Salaried individuals, freelancers (44ADA), and non-audit taxpayers",
    description: "Annual return filing deadline for the preceding Financial Year without late fee u/s 234F.",
  },
  {
    id: "adv-q2",
    title: "Advance Tax — Installment 2 (45% cumulative)",
    category: "Advance Tax",
    dueDate: "15 September",
    frequency: "Quarterly",
    appliesTo: "Taxpayers liable for advance tax",
    description: "Cumulative advance tax paid should reach at least 45% of annual estimated tax.",
  },
  {
    id: "tds-q2",
    title: "Quarterly TDS Return (24Q / 26Q)",
    category: "TDS",
    dueDate: "31 July / 31 Oct / 31 Jan / 31 May",
    frequency: "Quarterly",
    appliesTo: "Deductors filing salary (24Q) & non-salary (26Q) statements",
    description: "Quarterly statement reporting PAN-wise TDS deductions so credits appear in Form 26AS & AIS.",
  },
  {
    id: "adv-q3",
    title: "Advance Tax — Installment 3 (75% cumulative)",
    category: "Advance Tax",
    dueDate: "15 December",
    frequency: "Quarterly",
    appliesTo: "Taxpayers liable for advance tax",
    description: "Cumulative advance tax paid should reach at least 75% of annual estimated tax.",
  },
  {
    id: "adv-q4",
    title: "Advance Tax — Final Installment (100%)",
    category: "Advance Tax",
    dueDate: "15 March",
    frequency: "Quarterly",
    appliesTo: "All taxpayers with net tax liability ≥ ₹10,000",
    description: "Complete 100% of estimated advance tax before financial year close on 31 March.",
  },
  {
    id: "belated-itr",
    title: "Belated / Revised ITR Deadline",
    category: "Income Tax",
    dueDate: "31 December",
    frequency: "Annual",
    appliesTo: "Taxpayers revising returns or filing after 31 July",
    description: "Final window to file a belated or revised return for the relevant Assessment Year.",
  },
];

const CATEGORIES = ["All", "Income Tax", "Advance Tax", "GST", "TDS"] as const;

export default function DeadlinesPage() {
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>("All");

  const filtered = useMemo(() => {
    if (selectedCategory === "All") return TAX_DEADLINES;
    return TAX_DEADLINES.filter((d) => d.category === selectedCategory);
  }, [selectedCategory]);

  const badgeStyles: Record<DeadlineItem["category"], string> = {
    "Income Tax": "bg-indigo-50 text-[#172554] border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    "Advance Tax": "bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    GST: "bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    TDS: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Calendar className="w-7 h-7 text-[#635BFF]" />
            <span>Indian Tax & GST Calendar</span>
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400 mt-1">
            Statutory due dates for Income Tax Returns, Advance Tax installments, TDS deposits, and GST filings.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter deadlines by category">
          <Filter className="w-4 h-4 text-[#64748B] mr-1" />
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? "bg-[#172554] text-white border-[#172554] dark:bg-[#635BFF] dark:border-[#635BFF]"
                  : "bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300 border-[#E5E7EB] dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => (
          <Card key={item.id} className="border-[#E5E7EB] dark:border-slate-800 shadow-xs">
            <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3">
              <div>
                <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full border mb-2 ${badgeStyles[item.category]}`}>
                  {item.category} • {item.frequency}
                </span>
                <CardTitle className="text-base font-bold text-slate-900 dark:text-white">
                  {item.title}
                </CardTitle>
              </div>
              <div className="text-right shrink-0">
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F8FC] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 text-xs font-bold text-[#172554] dark:text-[#8B7CFF]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{item.dueDate}</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#64748B] dark:text-slate-400">
              <p className="leading-relaxed text-slate-700 dark:text-slate-300">{item.description}</p>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                <span><strong className="text-slate-700 dark:text-slate-200">Applies to:</strong> {item.appliesTo}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
        <Info className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
        <p>
          Due dates shown reflect standard statutory schedules and may be extended via CBDT or CBIC notifications. Always verify current extensions on <span className="font-semibold">incometax.gov.in</span> or <span className="font-semibold">gst.gov.in</span>.
        </p>
      </div>
    </div>
  );
}
