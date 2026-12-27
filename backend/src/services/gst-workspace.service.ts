import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import GstRegisterModel, {
  GstRegisterEntryType,
  ReconciliationStatus,
} from "../models/gst-register.model";
import { validateGstin } from "../engine/gst/gstin";
import { getDataDir, isMongoConnected, listUserInvoices } from "../utils/localStore";
import { BadRequestException, NotFoundException } from "../utils/app-error";
import { Env } from "../config/env.config";
import { GoogleGenAI } from "@google/genai";

const REGISTERS_FILE = path.join(getDataDir(), "gst_registers.json");

function readJsonArr<T>(filePath: string): T[] {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(filePath)) return [];
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8") || "[]");
  } catch {
    return [];
  }
}

function writeJsonArr<T>(filePath: string, data: T[]) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

export function normalizeInvoiceNumber(invNo: string): string {
  return String(invNo || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^0+(?=\d)/, "");
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export interface RegisterEntryInput {
  entryType: GstRegisterEntryType;
  supplierName?: string;
  supplierGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  taxableValue: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  hsnOrSac?: string;
  itcEligible?: boolean;
  source?: "manual" | "import";
}

const HSN_SAC_CATALOG = [
  { keywords: ["software", "saas", "it", "development", "consulting", "cloud"], code: "998314", rate: 18, type: "SAC", desc: "Information technology design and development services" },
  { keywords: ["accounting", "audit", "tax", "chartered", "bookkeeping"], code: "998221", rate: 18, type: "SAC", desc: "Accounting, auditing and bookkeeping services" },
  { keywords: ["legal", "advocate", "law"], code: "998211", rate: 18, type: "SAC", desc: "Legal advisory and representation services" },
  { keywords: ["marketing", "advertising", "seo", "design"], code: "998361", rate: 18, type: "SAC", desc: "Advertising and digital marketing services" },
  { keywords: ["rent", "lease", "commercial property", "office"], code: "997212", rate: 18, type: "SAC", desc: "Rental or leasing services involving commercial property" },
  { keywords: ["laptop", "computer", "hardware", "monitor", "server"], code: "8471", rate: 18, type: "HSN", desc: "Automatic data processing machines and units" },
  { keywords: ["furniture", "desk", "chair"], code: "9403", rate: 18, type: "HSN", desc: "Office and domestic furniture" },
  { keywords: ["paper", "stationery", "notebook"], code: "4820", rate: 18, type: "HSN", desc: "Registers, account books, notebooks and stationery" },
  { keywords: ["tea", "coffee", "food", "grains", "milk"], code: "0902", rate: 5, type: "HSN", desc: "Essential food / beverage items (varies by packaging)" },
  { keywords: ["transport", "freight", "logistics", "courier"], code: "996511", rate: 5, type: "SAC", desc: "Road transport / Goods Transport Agency services" },
];

export class GstWorkspaceService {
  private static formatEntry(e: any) {
    return {
      id: String(e._id || e.id),
      entryType: e.entryType,
      supplierName: e.supplierName || "",
      supplierGstin: e.supplierGstin,
      invoiceNumber: e.invoiceNumber,
      normalizedInvoiceNumber: e.normalizedInvoiceNumber,
      invoiceDate: e.invoiceDate,
      period: e.period,
      taxableValue: Number(e.taxableValue || 0),
      cgst: Number(e.cgst || 0),
      sgst: Number(e.sgst || 0),
      igst: Number(e.igst || 0),
      totalTax: Number(e.totalTax || 0),
      totalValue: Number(e.totalValue || 0),
      hsnOrSac: e.hsnOrSac || "",
      itcEligible: e.itcEligible !== false,
      source: e.source || "manual",
      reconciliationStatus: e.reconciliationStatus || "unmatched",
      matchedRecordId: e.matchedRecordId || null,
      matchNotes: e.matchNotes || "",
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    };
  }

  public static async addRegisterEntry(userId: string, raw: RegisterEntryInput) {
    const normalizedGstin = String(raw.supplierGstin || "").trim().toUpperCase();
    const gstinCheck = validateGstin(normalizedGstin);
    if (!gstinCheck.valid) {
      throw new BadRequestException(
        `Invalid supplier GSTIN (${raw.supplierGstin}): ${gstinCheck.reason || "must match 15-character GSTIN format"}`,
        "GSTIN_INVALID"
      );
    }

    const invoiceNumber = String(raw.invoiceNumber || "").trim();
    if (!invoiceNumber) {
      throw new BadRequestException("Invoice number is required.", "VALIDATION_ERROR");
    }

    const taxableValue = round2(Math.max(0, Number(raw.taxableValue) || 0));
    const cgst = round2(Math.max(0, Number(raw.cgst) || 0));
    const sgst = round2(Math.max(0, Number(raw.sgst) || 0));
    const igst = round2(Math.max(0, Number(raw.igst) || 0));
    const totalTax = round2(cgst + sgst + igst);
    const totalValue = round2(taxableValue + totalTax);
    const invoiceDate = String(raw.invoiceDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const period = invoiceDate.slice(0, 7);

    const payload = {
      userId,
      entryType: raw.entryType,
      supplierName: String(raw.supplierName || "").trim(),
      supplierGstin: normalizedGstin,
      invoiceNumber,
      normalizedInvoiceNumber: normalizeInvoiceNumber(invoiceNumber),
      invoiceDate,
      period,
      taxableValue,
      cgst,
      sgst,
      igst,
      totalTax,
      totalValue,
      hsnOrSac: String(raw.hsnOrSac || "").trim(),
      itcEligible: raw.itcEligible !== false,
      source: raw.source || "manual",
      reconciliationStatus: (raw.entryType === "gstr2b" ? "missing_in_books" : "unmatched") as ReconciliationStatus,
      matchedRecordId: null,
      matchNotes: "",
    };

    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const created = await (GstRegisterModel as any).create(payload);
      return this.formatEntry(created.toObject());
    }

    const rows = readJsonArr<any>(REGISTERS_FILE);
    const id = crypto.randomBytes(12).toString("hex");
    const now = new Date().toISOString();
    const record = { _id: id, id, ...payload, createdAt: now, updatedAt: now };
    rows.push(record);
    writeJsonArr(REGISTERS_FILE, rows);
    return this.formatEntry(record);
  }

  public static async importRegisterEntries(
    userId: string,
    entryType: GstRegisterEntryType,
    entries: Array<Omit<RegisterEntryInput, "entryType">>
  ) {
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new BadRequestException("Provide at least one register row to import.", "VALIDATION_ERROR");
    }

    const inserted = [];
    const errors: Array<{ index: number; invoiceNumber: string; error: string }> = [];

    for (let i = 0; i < entries.length; i++) {
      try {
        const row = entries[i]!;
        const saved = await this.addRegisterEntry(userId, {
          ...row,
          entryType,
          source: "import",
        });
        inserted.push(saved);
      } catch (err: any) {
        errors.push({
          index: i,
          invoiceNumber: entries[i]?.invoiceNumber || `#${i + 1}`,
          error: err?.message || "Invalid row",
        });
      }
    }

    return { insertedCount: inserted.length, errorCount: errors.length, inserted, errors };
  }

  public static async listRegisterEntries(
    userId: string,
    filters?: { entryType?: GstRegisterEntryType; period?: string }
  ) {
    let rows: any[] = [];
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const query: any = { userId };
      if (filters?.entryType) query.entryType = filters.entryType;
      if (filters?.period) query.period = filters.period;
      rows = await (GstRegisterModel as any).find(query).sort({ invoiceDate: -1, createdAt: -1 }).lean();
    } else {
      rows = readJsonArr<any>(REGISTERS_FILE)
        .filter((r) => String(r.userId) === String(userId))
        .filter((r) => (!filters?.entryType ? true : r.entryType === filters.entryType))
        .filter((r) => (!filters?.period ? true : r.period === filters.period))
        .sort((a, b) => String(b.invoiceDate).localeCompare(String(a.invoiceDate)));
    }
    return rows.map((r) => this.formatEntry(r));
  }

  public static async deleteRegisterEntry(userId: string, entryId: string) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      if (!mongoose.Types.ObjectId.isValid(entryId)) {
        throw new NotFoundException("Register entry not found.", "RESOURCE_NOT_FOUND");
      }
      const deleted = await (GstRegisterModel as any).findOneAndDelete({ _id: entryId, userId });
      if (!deleted) throw new NotFoundException("Register entry not found.", "RESOURCE_NOT_FOUND");
      return true;
    }

    const rows = readJsonArr<any>(REGISTERS_FILE);
    const exists = rows.some((r) => String(r._id || r.id) === String(entryId) && String(r.userId) === String(userId));
    if (!exists) throw new NotFoundException("Register entry not found.", "RESOURCE_NOT_FOUND");
    writeJsonArr(
      REGISTERS_FILE,
      rows.filter((r) => !(String(r._id || r.id) === String(entryId) && String(r.userId) === String(userId)))
    );
    return true;
  }

  public static async getSalesRegister(userId: string, period?: string) {
    const res = await listUserInvoices(userId, { limit: 500 });
    const allInvoices: any[] = res?.invoices || [];

    const filtered = allInvoices
      .filter((inv) => inv.status !== "draft")
      .filter((inv) => (!period ? true : String(inv.invoiceDate || "").startsWith(period)));

    return filtered.map((inv) => {
      const r = inv.engineResult || {};
      return {
        id: String(inv._id || inv.id),
        invoiceNumber: inv.invoiceNumber || "DRAFT",
        invoiceDate: inv.invoiceDate,
        period: String(inv.invoiceDate || "").slice(0, 7),
        customerName: inv.buyer?.name || "Customer",
        customerGstin: inv.buyer?.gstin || "",
        placeOfSupply: inv.buyer?.state || "",
        taxableValue: Number(r.subtotal || 0),
        cgst: Number(r.totalCgst || 0),
        sgst: Number(r.totalSgst || 0),
        igst: Number(r.totalIgst || 0),
        totalTax: Number(r.totalGst || 0),
        totalValue: Number(r.grandTotal || 0),
        status: inv.status,
      };
    });
  }

  private static async updateRegisterStatus(
    userId: string,
    entryId: string,
    patch: { reconciliationStatus: ReconciliationStatus; matchedRecordId: string | null; matchNotes: string }
  ) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      await (GstRegisterModel as any).updateOne({ _id: entryId, userId }, { $set: patch });
      return;
    }

    const rows = readJsonArr<any>(REGISTERS_FILE);
    const idx = rows.findIndex((r) => String(r._id || r.id) === String(entryId) && String(r.userId) === String(userId));
    if (idx !== -1) {
      rows[idx] = { ...rows[idx], ...patch, updatedAt: new Date().toISOString() };
      writeJsonArr(REGISTERS_FILE, rows);
    }
  }

  public static async runItcReconciliation(userId: string, period?: string) {
    const purchases = await this.listRegisterEntries(userId, {
      entryType: "purchase",
      ...(period ? { period } : {}),
    });
    const gstr2b = await this.listRegisterEntries(userId, {
      entryType: "gstr2b",
      ...(period ? { period } : {}),
    });

    const summary = {
      exactMatched: 0,
      partialMatched: 0,
      confirmed: 0,
      missingIn2b: 0,
      missingInBooks: 0,
      duplicates: 0,
      confirmedItcAmount: 0,
      suggestedItcAmount: 0,
      atRiskItcAmount: 0,
    };

    const items: Array<{
      purchaseId: string | null;
      gstr2bId: string | null;
      supplierGstin: string;
      supplierName: string;
      invoiceNumber: string;
      invoiceDate: string;
      booksTax: number;
      gstr2bTax: number;
      taxDiff: number;
      taxableDiff: number;
      status: ReconciliationStatus;
      note: string;
    }> = [];

    // Detect duplicates within purchases & gstr2b
    const seenPurchaseKeys = new Set<string>();
    const dupPurchaseIds = new Set<string>();
    for (const p of purchases) {
      const k = `${p.supplierGstin}::${p.normalizedInvoiceNumber}`;
      if (seenPurchaseKeys.has(k)) dupPurchaseIds.add(p.id);
      else seenPurchaseKeys.add(k);
    }

    const used2bIds = new Set<string>();

    for (const p of purchases) {
      if (dupPurchaseIds.has(p.id)) {
        await this.updateRegisterStatus(userId, p.id, {
          reconciliationStatus: "duplicate",
          matchedRecordId: null,
          matchNotes: "Duplicate invoice number under same supplier GSTIN in Purchase Register.",
        });
        summary.duplicates++;
        items.push({
          purchaseId: p.id,
          gstr2bId: null,
          supplierGstin: p.supplierGstin,
          supplierName: p.supplierName,
          invoiceNumber: p.invoiceNumber,
          invoiceDate: p.invoiceDate,
          booksTax: p.totalTax,
          gstr2bTax: 0,
          taxDiff: p.totalTax,
          taxableDiff: p.taxableValue,
          status: "duplicate",
          note: "Duplicate supplier invoice in Purchase Register",
        });
        continue;
      }

      // Respect already manually confirmed matches
      if (p.reconciliationStatus === "confirmed" && p.matchedRecordId) {
        const g = gstr2b.find((x) => x.id === p.matchedRecordId);
        if (g) {
          used2bIds.add(g.id);
          summary.confirmed++;
          if (p.itcEligible) summary.confirmedItcAmount = round2(summary.confirmedItcAmount + p.totalTax);
          items.push({
            purchaseId: p.id,
            gstr2bId: g.id,
            supplierGstin: p.supplierGstin,
            supplierName: p.supplierName || g.supplierName,
            invoiceNumber: p.invoiceNumber,
            invoiceDate: p.invoiceDate,
            booksTax: p.totalTax,
            gstr2bTax: g.totalTax,
            taxDiff: round2(p.totalTax - g.totalTax),
            taxableDiff: round2(p.taxableValue - g.taxableValue),
            status: "confirmed",
            note: "Manually confirmed ITC claim",
          });
          continue;
        }
      }

      const candidate = gstr2b.find(
        (g) =>
          !used2bIds.has(g.id) &&
          g.supplierGstin === p.supplierGstin &&
          g.normalizedInvoiceNumber === p.normalizedInvoiceNumber
      );

      if (!candidate) {
        await this.updateRegisterStatus(userId, p.id, {
          reconciliationStatus: "missing_in_2b",
          matchedRecordId: null,
          matchNotes: "Not reflected in imported GSTR-2B; ITC cannot be claimed u/s 16(2)(aa) until supplier files.",
        });
        summary.missingIn2b++;
        if (p.itcEligible) summary.atRiskItcAmount = round2(summary.atRiskItcAmount + p.totalTax);
        items.push({
          purchaseId: p.id,
          gstr2bId: null,
          supplierGstin: p.supplierGstin,
          supplierName: p.supplierName,
          invoiceNumber: p.invoiceNumber,
          invoiceDate: p.invoiceDate,
          booksTax: p.totalTax,
          gstr2bTax: 0,
          taxDiff: p.totalTax,
          taxableDiff: p.taxableValue,
          status: "missing_in_2b",
          note: "Missing in GSTR-2B (follow up with supplier)",
        });
        continue;
      }

      used2bIds.add(candidate.id);
      const taxableDiff = round2(p.taxableValue - candidate.taxableValue);
      const taxDiff = round2(p.totalTax - candidate.totalTax);
      const daysDiff =
        Math.abs(new Date(p.invoiceDate).getTime() - new Date(candidate.invoiceDate).getTime()) /
        (1000 * 60 * 60 * 24);

      const isExact = Math.abs(taxableDiff) <= 2 && Math.abs(taxDiff) <= 2 && daysDiff <= 3;
      const status: ReconciliationStatus = isExact ? "exact_match" : "partial_match";
      const note = isExact
        ? "Suggested exact match (approve manually to confirm ITC)"
        : `Mismatch: Taxable diff ₹${taxableDiff}, Tax diff ₹${taxDiff}`;

      await this.updateRegisterStatus(userId, p.id, {
        reconciliationStatus: status,
        matchedRecordId: candidate.id,
        matchNotes: note,
      });
      await this.updateRegisterStatus(userId, candidate.id, {
        reconciliationStatus: status,
        matchedRecordId: p.id,
        matchNotes: note,
      });

      if (isExact) {
        summary.exactMatched++;
        if (p.itcEligible) summary.suggestedItcAmount = round2(summary.suggestedItcAmount + candidate.totalTax);
      } else {
        summary.partialMatched++;
        if (p.itcEligible) summary.atRiskItcAmount = round2(summary.atRiskItcAmount + Math.abs(taxDiff));
      }

      items.push({
        purchaseId: p.id,
        gstr2bId: candidate.id,
        supplierGstin: p.supplierGstin,
        supplierName: p.supplierName || candidate.supplierName,
        invoiceNumber: p.invoiceNumber,
        invoiceDate: p.invoiceDate,
        booksTax: p.totalTax,
        gstr2bTax: candidate.totalTax,
        taxDiff,
        taxableDiff,
        status,
        note,
      });
    }

    // GSTR-2B records not present in Purchase Register
    for (const g of gstr2b) {
      if (used2bIds.has(g.id)) continue;
      await this.updateRegisterStatus(userId, g.id, {
        reconciliationStatus: "missing_in_books",
        matchedRecordId: null,
        matchNotes: "Appears in GSTR-2B but missing from Purchase Register.",
      });
      summary.missingInBooks++;
      items.push({
        purchaseId: null,
        gstr2bId: g.id,
        supplierGstin: g.supplierGstin,
        supplierName: g.supplierName,
        invoiceNumber: g.invoiceNumber,
        invoiceDate: g.invoiceDate,
        booksTax: 0,
        gstr2bTax: g.totalTax,
        taxDiff: -g.totalTax,
        taxableDiff: -g.taxableValue,
        status: "missing_in_books",
        note: "Present in GSTR-2B only (missing in Purchase Register)",
      });
    }

    return {
      period: period || "ALL",
      summary,
      items,
      notice:
        "Suggested exact/partial matches require explicit approval before being treated as confirmed ITC.",
    };
  }

  public static async confirmReconciliationMatch(
    userId: string,
    purchaseId: string,
    action: "confirm" | "reject" = "confirm",
    gstr2bId?: string
  ) {
    const purchases = await this.listRegisterEntries(userId, { entryType: "purchase" });
    const p = purchases.find((x) => x.id === purchaseId);
    if (!p) throw new NotFoundException("Purchase register entry not found.", "RESOURCE_NOT_FOUND");

    const newStatus: ReconciliationStatus = action === "confirm" ? "confirmed" : "unmatched";
    const targetGstrId = gstr2bId || p.matchedRecordId;

    await this.updateRegisterStatus(userId, p.id, {
      reconciliationStatus: newStatus,
      matchedRecordId: action === "confirm" ? targetGstrId : null,
      matchNotes:
        action === "confirm" ? "Confirmed ITC claim after user verification" : "Rejected suggested match",
    });

    if (targetGstrId) {
      await this.updateRegisterStatus(userId, targetGstrId, {
        reconciliationStatus: action === "confirm" ? "confirmed" : "missing_in_books",
        matchedRecordId: action === "confirm" ? p.id : null,
        matchNotes:
          action === "confirm" ? "Confirmed ITC match with Purchase Register" : "Match rejected by user",
      });
    }

    return { purchaseId: p.id, gstr2bId: targetGstrId, status: newStatus };
  }

  public static async getGstDashboard(userId: string, period?: string) {
    const sales = await this.getSalesRegister(userId, period);
    const purchases = await this.listRegisterEntries(userId, {
      entryType: "purchase",
      ...(period ? { period } : {}),
    });
    const invListRes = await listUserInvoices(userId, { limit: 500 });
    const allInvoices: any[] = invListRes?.invoices || [];

    const invoiceStatusCounts = { draft: 0, issued: 0, paid: 0, cancelled: 0 };
    for (const inv of allInvoices) {
      const s = inv.status as keyof typeof invoiceStatusCounts;
      if (invoiceStatusCounts[s] !== undefined) invoiceStatusCounts[s]++;
    }

    const totalSales = round2(sales.reduce((acc, s) => acc + s.taxableValue, 0));
    const outputGst = round2(sales.reduce((acc, s) => acc + s.totalTax, 0));
    const totalPurchases = round2(purchases.reduce((acc, p) => acc + p.taxableValue, 0));
    const inputGst = round2(purchases.reduce((acc, p) => acc + p.totalTax, 0));

    const confirmedItc = round2(
      purchases
        .filter((p) => p.reconciliationStatus === "confirmed" && p.itcEligible)
        .reduce((acc, p) => acc + p.totalTax, 0)
    );
    const potentialItc = round2(
      purchases
        .filter(
          (p) =>
            p.itcEligible &&
            ["confirmed", "exact_match", "partial_match"].includes(p.reconciliationStatus)
        )
        .reduce((acc, p) => acc + p.totalTax, 0)
    );
    const netGstLiability = round2(Math.max(0, outputGst - confirmedItc));

    return {
      filingPeriod: period || "All Periods",
      totalSales,
      totalPurchases,
      outputGst,
      inputGst,
      confirmedItc,
      potentialItc,
      netGstLiability,
      invoiceStatusCounts,
      reconciliationCounts: {
        confirmed: purchases.filter((p) => p.reconciliationStatus === "confirmed").length,
        exactMatched: purchases.filter((p) => p.reconciliationStatus === "exact_match").length,
        partialMatched: purchases.filter((p) => p.reconciliationStatus === "partial_match").length,
        missingIn2b: purchases.filter((p) => p.reconciliationStatus === "missing_in_2b").length,
        unmatched: purchases.filter((p) => p.reconciliationStatus === "unmatched").length,
      },
    };
  }

  public static async suggestHsnSac(description: string) {
    const cleanDesc = String(description || "").trim();
    if (!cleanDesc) {
      throw new BadRequestException("Provide a product or service description.", "VALIDATION_ERROR");
    }

    const lower = cleanDesc.toLowerCase();
    for (const item of HSN_SAC_CATALOG) {
      if (item.keywords.some((kw) => lower.includes(kw))) {
        return {
          productDescription: cleanDesc,
          suggestedCode: item.code,
          codeType: item.type,
          suggestedGstRate: item.rate,
          officialDescription: item.desc,
          reason: `Matched description keywords against TaxGenie's Indian GST ${item.type} reference table.`,
          confidence: "High (Catalog Match)",
          reviewStatus: "review_required",
          authoritative: false,
          disclaimer:
            "Advisory classification only — verify HSN/SAC and applicable notifications on the official CBIC GST portal before issuing invoices.",
        };
      }
    }

    const apiKey = Env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
    if (apiKey && !(process.env.NODE_ENV === "test" && process.env.TEST_LIVE_GEMINI !== "1")) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const resp = await ai.models.generateContent({
          model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
          contents: `Suggest an Indian GST HSN or SAC code and typical GST slab rate (0, 5, 18, or 40%) for: "${cleanDesc}". Reply in strict JSON: {"code":"string","codeType":"HSN|SAC","rate":number,"reason":"string","confidence":"Low|Medium"}.`,
        });
        const parsed = JSON.parse((resp.text || "{}").replace(/```json|```/g, "").trim());
        if (parsed?.code) {
          return {
            productDescription: cleanDesc,
            suggestedCode: String(parsed.code),
            codeType: parsed.codeType === "SAC" ? "SAC" : "HSN",
            suggestedGstRate: Number(parsed.rate) || 18,
            officialDescription: cleanDesc,
            reason: String(parsed.reason || "AI classification estimate based on product/service text."),
            confidence: String(parsed.confidence || "Medium (AI Estimate)"),
            reviewStatus: "review_required",
            authoritative: false,
            disclaimer:
              "Non-authoritative AI suggestion — verify HSN/SAC and GST notifications on CBIC portal before filing.",
          };
        }
      } catch {
        // fall through to manual fallback
      }
    }

    return {
      productDescription: cleanDesc,
      suggestedCode: "999799",
      codeType: "SAC",
      suggestedGstRate: 18,
      officialDescription: "Other services / general taxable supply (verify HSN/SAC directory)",
      reason: "No exact catalog match; default 18% residual classification returned for manual review.",
      confidence: "Low (Manual Review Required)",
      reviewStatus: "review_required",
      authoritative: false,
      disclaimer:
        "Non-authoritative fallback suggestion — verify exact HSN/SAC code on the official CBIC portal.",
    };
  }
}
