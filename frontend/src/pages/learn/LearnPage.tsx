import React, { useMemo, useState } from "react";
import { BookOpen, Search, Tag } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface GlossaryTerm {
  term: string;
  category: "Income Tax" | "Deductions" | "GST" | "Forms & Compliance";
  summary: string;
  example: string;
  reference: string;
}

const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    term: "Financial Year (FY) vs Assessment Year (AY)",
    category: "Forms & Compliance",
    summary:
      "Financial Year (1 April – 31 March) is the year in which income is earned. Assessment Year is the immediately following year in which that income is evaluated and ITR is filed.",
    example: "Income earned in FY 2026-27 (Apr 2026–Mar 2027) is assessed in AY 2027-28.",
    reference: "Income-tax Act",
  },
  {
    term: "Old vs New Tax Regime (Section 115BAC)",
    category: "Income Tax",
    summary:
      "The New Regime offers lower slab rates and a higher ₹75,000 standard deduction for salaried taxpayers, while foregoing most Chapter VI-A deductions. The Old Regime has higher slab rates but allows 80C, 80D, HRA, and Home Loan interest claims.",
    example: "At ₹12L salary with low deductions, New Regime typically results in zero tax after Section 87A rebate.",
    reference: "Section 115BAC",
  },
  {
    term: "Section 87A Rebate",
    category: "Income Tax",
    summary:
      "A direct tax rebate reducing tax liability to zero for resident individuals whose net taxable income does not exceed the statutory threshold for that regime and financial year.",
    example: "Under Old Regime, resident individuals with taxable income up to ₹5,00,000 receive up to ₹12,500 rebate.",
    reference: "Section 87A",
  },
  {
    term: "Section 80C Deductions",
    category: "Deductions",
    summary:
      "Allows deduction up to ₹1,50,000 in the Old Tax Regime for specified investments and expenses such as EPF, PPF, ELSS mutual funds, life insurance premiums, NSC, and home loan principal.",
    example: "Investing ₹1,00,000 in ELSS + ₹50,000 in EPF maxes out the ₹1,50,000 limit.",
    reference: "Section 80C",
  },
  {
    term: "Section 80D (Health Insurance)",
    category: "Deductions",
    summary:
      "Covers medical insurance premiums and preventive health check-ups for self, spouse, children, and parents under the Old Regime (₹25,000 base limit, ₹50,000 for senior citizens).",
    example: "₹25,000 for family + ₹50,000 for senior citizen parents = ₹75,000 total deduction.",
    reference: "Section 80D",
  },
  {
    term: "HRA Exemption (House Rent Allowance)",
    category: "Deductions",
    summary:
      "Salaried employees receiving HRA and paying rent can claim exemption equal to the least of: actual HRA received, rent paid minus 10% of salary, or 50% (metro) / 40% (non-metro) of basic salary (Old Regime).",
    example: "Only available under the Old Tax Regime with valid rent receipts and landlord PAN above ₹1L/year rent.",
    reference: "Section 10(13A) & Rule 2A",
  },
  {
    term: "NPS Additional Deduction (80CCD(1B))",
    category: "Deductions",
    summary:
      "Provides an extra ₹50,000 deduction over and above the ₹1,50,000 80C ceiling for individual contributions to the National Pension System Tier-I account (Old Regime).",
    example: "Separate employer NPS contribution u/s 80CCD(2) is eligible under both New and Old regimes.",
    reference: "Section 80CCD",
  },
  {
    term: "CGST, SGST & IGST",
    category: "GST",
    summary:
      "Intra-state supplies (seller and buyer in the same state) split GST equally into CGST (Central) and SGST (State). Inter-state supplies charge IGST equal to the full combined rate.",
    example: "18% GST on ₹10,000 intra-state = ₹900 CGST + ₹900 SGST; inter-state = ₹1,800 IGST.",
    reference: "CGST / IGST Act",
  },
  {
    term: "Input Tax Credit (ITC) & GSTR-2B",
    category: "GST",
    summary:
      "Businesses can offset GST paid on eligible business purchases against GST collected on sales, provided the supplier filed GSTR-1 and the invoice reflects in auto-drafted GSTR-2B.",
    example: "Collected ₹18,000 output GST minus ₹10,000 verified GSTR-2B ITC = ₹8,000 net GST payable.",
    reference: "Section 16, CGST Act",
  },
  {
    term: "Form 16, Form 26AS & AIS",
    category: "Forms & Compliance",
    summary:
      "Form 16 is your employer's salary & TDS certificate. Form 26AS is your consolidated tax credit statement, while AIS (Annual Information Statement) captures interest, dividends, mutual funds, and high-value transactions.",
    example: "Always reconcile Form 16 Part B and AIS interest/capital gains before filing ITR.",
    reference: "Income Tax Portal",
  },
  {
    term: "TDS (Tax Deducted at Source)",
    category: "Forms & Compliance",
    summary:
      "Tax deducted upfront by an employer, bank, or client before paying you salary, interest, rent, or professional fees. Appears as tax credit reducing final payable tax.",
    example: "Section 192 (Salary), 194J (Professional fees at 10%), 194A (Bank interest).",
    reference: "Chapter XVII-B",
  },
];

export default function LearnPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((item) => {
      const catMatch = category === "All" || item.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.reference.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <BookOpen className="w-7 h-7 text-[#635BFF]" />
          <span>Plain-Language Tax & GST Glossary</span>
        </h1>
        <p className="text-sm text-[#64748B] dark:text-slate-400 mt-1">
          Understand Indian Income Tax, deductions, GST, Form 16, AIS, and TDS without confusing jargon.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ITR, 80C, HRA, ITC, Form 16..."
            className="pl-9 bg-white dark:bg-[#101827] border-[#E5E7EB] dark:border-slate-800"
            aria-label="Search glossary terms"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {["All", "Income Tax", "Deductions", "GST", "Forms & Compliance"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                category === cat
                  ? "bg-[#172554] text-white border-[#172554] dark:bg-[#635BFF] dark:border-[#635BFF]"
                  : "bg-white dark:bg-[#101827] text-slate-600 dark:text-slate-300 border-[#E5E7EB] dark:border-slate-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => (
          <Card key={item.term} className="border-[#E5E7EB] dark:border-slate-800 shadow-xs">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-semibold text-[#635BFF] dark:text-[#8B7CFF] uppercase tracking-wider">
                  {item.category}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <Tag className="w-3 h-3" />
                  {item.reference}
                </span>
              </div>
              <CardTitle className="text-base font-bold text-slate-900 dark:text-white">
                {item.term}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{item.summary}</p>
              <div className="p-2.5 rounded-lg bg-[#F7F8FC] dark:bg-slate-800/70 border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-[#172554] dark:text-[#8B7CFF]">Example: </span>
                {item.example}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12 bg-white dark:bg-[#101827] rounded-xl border border-[#E5E7EB] dark:border-slate-800">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No glossary terms match "{query}".
          </p>
        </div>
      )}
    </div>
  );
}
