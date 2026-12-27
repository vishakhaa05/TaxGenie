export interface StatutoryDeadline {
  id: string;
  category: "ITR" | "ADVANCE_TAX" | "GST" | "TDS";
  title: string;
  dueDate: string;
  frequency: "Monthly" | "Quarterly" | "Annual";
  applicability: string;
  penaltyNote: string;
  reference: string;
}

const STATUTORY_DEADLINES: StatutoryDeadline[] = [
  {
    id: "gst-gstr1-monthly",
    category: "GST",
    title: "GSTR-1 Monthly Return",
    dueDate: "11th of every following month",
    frequency: "Monthly",
    applicability: "Regular GST taxpayers (non-QRMP) reporting outward supplies",
    penaltyNote: "Late fee of ₹50/day (₹20/day for nil returns) under Section 47 CGST Act",
    reference: "Section 37 CGST Act",
  },
  {
    id: "gst-gstr3b-monthly",
    category: "GST",
    title: "GSTR-3B Monthly Summary & Tax Payment",
    dueDate: "20th of every following month",
    frequency: "Monthly",
    applicability: "Regular GST taxpayers paying monthly GST liability",
    penaltyNote: "18% p.a. interest on net cash tax + ₹50/day late fee (₹20/day for nil)",
    reference: "Section 39 CGST Act",
  },
  {
    id: "gst-gstr2b-auto",
    category: "GST",
    title: "GSTR-2B ITC Statement Generation",
    dueDate: "14th of every following month",
    frequency: "Monthly",
    applicability: "Auto-drafted ITC statement for reconciliation before GSTR-3B filing",
    reference: "Rule 60(7) CGST Rules",
    penaltyNote: "ITC claim restricted to eligible credits appearing in GSTR-2B u/s 16(2)(aa)",
  },
  {
    id: "tds-payment-monthly",
    category: "TDS",
    title: "Monthly TDS / TCS Deposit",
    dueDate: "7th of every following month (30th April for March)",
    frequency: "Monthly",
    applicability: "Deductors depositing tax deducted at source to Government account",
    penaltyNote: "1.5% per month interest for late deposit u/s 201(1A)",
    reference: "Section 200 / Rule 30 Income-tax Rules",
  },
  {
    id: "tds-quarterly-return",
    category: "TDS",
    title: "Quarterly TDS Returns (24Q / 26Q)",
    dueDate: "31 Jul (Q1), 31 Oct (Q2), 31 Jan (Q3), 31 May (Q4)",
    frequency: "Quarterly",
    applicability: "Employers & deductors filing salary/non-salary TDS statements",
    penaltyNote: "₹200/day late fee u/s 234E capped at TDS amount",
    reference: "Section 200(3) / Rule 31A",
  },
  {
    id: "adv-tax-q1",
    category: "ADVANCE_TAX",
    title: "Advance Tax Q1 (15% cumulative)",
    dueDate: "15 June",
    frequency: "Quarterly",
    applicability: "Taxpayers with estimated net tax liability ≥ ₹10,000 after TDS",
    penaltyNote: "1% per month simple interest u/s 234C on shortfall",
    reference: "Section 211 Income-tax Act",
  },
  {
    id: "adv-tax-q2",
    category: "ADVANCE_TAX",
    title: "Advance Tax Q2 (45% cumulative)",
    dueDate: "15 September",
    frequency: "Quarterly",
    applicability: "Taxpayers with estimated net tax liability ≥ ₹10,000 after TDS",
    penaltyNote: "1% per month simple interest u/s 234C on shortfall",
    reference: "Section 211 Income-tax Act",
  },
  {
    id: "adv-tax-q3",
    category: "ADVANCE_TAX",
    title: "Advance Tax Q3 (75% cumulative)",
    dueDate: "15 December",
    frequency: "Quarterly",
    applicability: "Taxpayers with estimated net tax liability ≥ ₹10,000 after TDS",
    penaltyNote: "1% per month simple interest u/s 234C on shortfall",
    reference: "Section 211 Income-tax Act",
  },
  {
    id: "adv-tax-q4",
    category: "ADVANCE_TAX",
    title: "Advance Tax Q4 (100% cumulative)",
    dueDate: "15 March",
    frequency: "Quarterly",
    applicability: "Taxpayers with estimated net tax liability ≥ ₹10,000 after TDS",
    penaltyNote: "1% per month interest u/s 234C + u/s 234B if <90% paid by 31 March",
    reference: "Section 211 Income-tax Act",
  },
  {
    id: "itr-non-audit",
    category: "ITR",
    title: "Income Tax Return (Non-Audit Individuals / HUF)",
    dueDate: "31 July following the Financial Year",
    frequency: "Annual",
    applicability: "Salaried individuals, freelancers, and non-audit taxpayers",
    penaltyNote: "Late fee up to ₹5,000 u/s 234F (₹1,000 if total income ≤ ₹5L)",
    reference: "Section 139(1) Income-tax Act",
  },
  {
    id: "itr-audit",
    category: "ITR",
    title: "Tax Audit Report & Audit ITR",
    dueDate: "30 September (Audit Report) / 31 October (ITR)",
    frequency: "Annual",
    applicability: "Businesses/professionals subject to Section 44AB tax audit",
    penaltyNote: "0.5% of turnover up to ₹1,50,000 u/s 271B for audit report delay",
    reference: "Section 44AB & 139(1)",
  },
  {
    id: "itr-belated-revised",
    category: "ITR",
    title: "Belated / Revised Return Deadline",
    dueDate: "31 December following the Financial Year",
    frequency: "Annual",
    applicability: "Last date to file belated or revised ITR for the assessment year",
    penaltyNote: "After 31 Dec, only ITR-U (Updated Return) allowed with additional tax",
    reference: "Section 139(4) & 139(5)",
  },
];

export function getStatutoryDeadlines(category?: string): StatutoryDeadline[] {
  const cat = (category || "ALL").toUpperCase();
  if (cat === "ALL") return STATUTORY_DEADLINES;
  return STATUTORY_DEADLINES.filter((d) => d.category === cat);
}
