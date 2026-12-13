import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import * as XLSX from "xlsx";
import { GoogleGenAI, createPartFromBase64, createUserContent } from "@google/genai";
import TaxDocumentModel, {
  DOCUMENT_TYPES,
  DocumentStatusEvent,
  DocumentValidationIssue,
  TaxDocumentType,
} from "../models/tax-document.model";
import { getDataDir, isMongoConnected } from "../utils/localStore";
import { getTaxProfileService, upsertTaxProfileService } from "./tax-profile.service";
import { BadRequestException, NotFoundException } from "../utils/app-error";
import { Env } from "../config/env.config";

const DOCS_FILE = path.join(getDataDir(), "tax_documents.json");
const UPLOADS_DIR = path.join(getDataDir(), "uploads");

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

function sanitizeFileName(name: string): string {
  const base = path.basename(name || "document");
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
}

function validateFileIntegrity(file: Express.Multer.File) {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException("Uploaded file is empty.", "EMPTY_FILE");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new BadRequestException("File size exceeds the 10 MB limit.", "FILE_TOO_LARGE");
  }

  const ext = path.extname(file.originalname || "").toLowerCase();
  const buf = file.buffer;

  if (ext === ".pdf" || file.mimetype === "application/pdf") {
    if (!buf.slice(0, 5).toString("ascii").startsWith("%PDF-")) {
      throw new BadRequestException("Invalid or corrupted PDF file header.", "INVALID_PDF");
    }
    return;
  }

  if (ext === ".png" || file.mimetype === "image/png") {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    if (!buf.slice(0, 4).equals(pngSig)) {
      throw new BadRequestException("Invalid PNG image signature.", "INVALID_IMAGE");
    }
    return;
  }

  if (ext === ".jpg" || ext === ".jpeg" || file.mimetype === "image/jpeg") {
    if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) {
      throw new BadRequestException("Invalid JPEG image signature.", "INVALID_IMAGE");
    }
    return;
  }

  if (ext === ".xlsx") {
    if (!(buf[0] === 0x50 && buf[1] === 0x4b)) {
      throw new BadRequestException("Invalid XLSX archive signature.", "INVALID_SPREADSHEET");
    }
    return;
  }

  if (ext === ".xls" || ext === ".csv" || file.mimetype.includes("csv") || file.mimetype.includes("excel")) {
    return;
  }

  throw new BadRequestException(
    "Unsupported file type. Allowed formats: PDF, JPG, JPEG, PNG, CSV, XLS, XLSX.",
    "UNSUPPORTED_FILE_TYPE"
  );
}

function extractIndianNumberAfterLabel(text: string, labelPattern: RegExp): number | undefined {
  const m = text.match(new RegExp(`${labelPattern.source}[^\\d\\n]{0,35}([\\d,]+(?:\\.\\d{1,2})?)`, "i"));
  if (m && m[1]) {
    const val = Number(m[1].replace(/,/g, ""));
    return Number.isFinite(val) ? val : undefined;
  }
  return undefined;
}

function inferDocumentType(fileName: string, rawText: string, requested?: string): TaxDocumentType {
  if (requested && DOCUMENT_TYPES.includes(requested as TaxDocumentType) && requested !== "other") {
    return requested as TaxDocumentType;
  }
  const combined = `${fileName} ${rawText.slice(0, 2000)}`.toLowerCase();
  if (combined.includes("form no. 16a") || combined.includes("form 16a")) return "form_16a";
  if (combined.includes("form no. 16") || combined.includes("form 16") || combined.includes("17(1)")) return "form_16";
  if (combined.includes("26as") || combined.includes("traces")) return "form_26as";
  if (combined.includes("annual information statement") || combined.includes("ais")) return "ais";
  if (combined.includes("taxpayer information summary") || combined.includes("tis")) return "tis";
  if (combined.includes("payslip") || combined.includes("salary slip")) return "salary_slip";
  if (combined.includes("gstr") || combined.includes("tax invoice") || combined.includes("gstin")) return "gst_invoice";
  if (combined.includes("purchase register") || combined.includes("purchases")) return "purchase_register";
  if (combined.includes("sales register")) return "sales_register";
  if (combined.includes("capital gain")) return "capital_gains_statement";
  if (combined.includes("home loan") || combined.includes("interest certificate")) return "home_loan_certificate";
  if (combined.includes("insurance") || combined.includes("80d")) return "insurance_receipt";
  if (combined.includes("bank statement") || combined.includes("account statement")) return "bank_statement";
  return "other";
}

function parseStructuredFieldsFromText(text: string): {
  fields: Record<string, any>;
  issues: DocumentValidationIssue[];
  confidence: number;
} {
  const fields: Record<string, any> = {};
  const issues: DocumentValidationIssue[] = [];

  const panMatch = text.match(/\b([A-Z]{5}[0-9]{4}[A-Z])\b/);
  if (panMatch) fields.pan = panMatch[1];

  const tanMatch = text.match(/\b([A-Z]{4}[0-9]{5}[A-Z])\b/);
  if (tanMatch) fields.tan = tanMatch[1];

  const gstinMatch = text.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/);
  if (gstinMatch) fields.gstin = gstinMatch[1];

  const fyMatch = text.match(/(?:FY|Financial\s*Year)\s*[:\-]?\s*(20\d{2}\s*[-–]\s*\d{2,4})/i);
  if (fyMatch && fyMatch[1]) fields.financialYearDetected = fyMatch[1].replace(/\s+/g, "");

  const grossSalary = extractIndianNumberAfterLabel(text, /(?:Gross\s*Salary|Salary\s*u\/s\s*17\(1\)|Total\s*Gross\s*Pay)/);
  if (grossSalary !== undefined) fields.grossSalary = grossSalary;

  const stdDeduction = extractIndianNumberAfterLabel(text, /(?:Standard\s*Deduction)/);
  if (stdDeduction !== undefined) fields.standardDeduction = stdDeduction;

  const sec80C = extractIndianNumberAfterLabel(text, /(?:Section\s*80C|80C\s*Deduction)/);
  if (sec80C !== undefined) {
    fields.sec80C = sec80C;
    if (sec80C > 150000) {
      issues.push({
        field: "sec80C",
        severity: "warning",
        message: `Extracted 80C value (₹${sec80C.toLocaleString("en-IN")}) exceeds statutory ₹1,50,000 limit.`,
      });
    }
  }

  const sec80D = extractIndianNumberAfterLabel(text, /(?:Section\s*80D|80D\s*Deduction|Health\s*Insurance)/);
  if (sec80D !== undefined) fields.sec80D = sec80D;

  const tds = extractIndianNumberAfterLabel(text, /(?:Total\s*TDS\s*Deducted|Tax\s*Deducted\s*at\s*Source|TDS\s*Deposited|Total\s*Tax\s*Deducted)/);
  if (tds !== undefined) fields.tdsDeducted = tds;

  const interestIncome = extractIndianNumberAfterLabel(text, /(?:Interest\s*Income|Savings\s*Interest|Interest\s*Paid)/);
  if (interestIncome !== undefined) fields.interestIncome = interestIncome;

  const invoiceTotal = extractIndianNumberAfterLabel(text, /(?:Grand\s*Total|Invoice\s*Total|Total\s*Amount)/);
  if (invoiceTotal !== undefined) fields.totalAmount = invoiceTotal;

  const extractedCount = Object.keys(fields).length;
  const confidence = extractedCount >= 4 ? 85 : extractedCount >= 2 ? 68 : extractedCount === 1 ? 45 : 25;

  if (extractedCount === 0) {
    issues.push({
      field: "general",
      severity: "warning",
      message: "No standard structured tax figures detected automatically. Please enter or verify fields manually.",
    });
  }

  return { fields, issues, confidence };
}

async function parseSpreadsheet(buffer: Buffer, fileName: string) {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return {
      fields: {},
      issues: [{ field: "sheet", severity: "error" as const, message: "No readable worksheet found." }],
      confidence: 10,
      headerText: fileName,
    };
  }
  const sheet = wb.Sheets[sheetName]!;
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: "" });
  const headers = rows.length > 0 ? Object.keys(rows[0]!) : [];

  let sumTaxable = 0;
  let sumTax = 0;
  let sumTotal = 0;
  let sumTds = 0;

  for (const row of rows) {
    for (const [k, v] of Object.entries(row)) {
      const kl = k.toLowerCase();
      const num = Number(String(v).replace(/[₹,\s]/g, ""));
      if (!Number.isFinite(num)) continue;
      if (kl.includes("taxable")) sumTaxable += num;
      else if (kl.includes("tds")) sumTds += num;
      else if (kl.includes("cgst") || kl.includes("sgst") || kl.includes("igst") || kl === "gst" || kl.includes("tax amount")) {
        sumTax += num;
      } else if (kl.includes("total") || kl.includes("grand") || kl === "amount") {
        sumTotal += num;
      }
    }
  }

  return {
    fields: {
      sheetName,
      rowCount: rows.length,
      headers,
      sampleRows: rows.slice(0, 5),
      totalTaxableValue: Math.round(sumTaxable * 100) / 100,
      totalGstAmount: Math.round(sumTax * 100) / 100,
      totalAmount: Math.round(sumTotal * 100) / 100,
      tdsDeducted: Math.round(sumTds * 100) / 100,
    },
    issues:
      rows.length === 0
        ? [{ field: "rows", severity: "warning" as const, message: "Spreadsheet contains headers but zero data rows." }]
        : [],
    confidence: rows.length > 0 ? 88 : 40,
    headerText: `${fileName} ${headers.join(" ")}`,
  };
}

export class TaxDocumentService {
  public static async uploadAndProcessDocument(params: {
    userId: string;
    file: Express.Multer.File;
    documentType?: string;
    financialYear?: string;
    useAiExtraction?: boolean;
  }) {
    const { userId, file, financialYear = "2026-27", useAiExtraction = true } = params;
    validateFileIntegrity(file);

    const sha256Hash = crypto.createHash("sha256").update(file.buffer).digest("hex");
    const existingDocs = await this.listDocuments(userId);
    const duplicate = existingDocs.find((d: any) => d.sha256Hash === sha256Hash);

    const safeName = sanitizeFileName(file.originalname);
    const userUploadDir = path.join(UPLOADS_DIR, String(userId));
    if (!fs.existsSync(userUploadDir)) fs.mkdirSync(userUploadDir, { recursive: true });
    const storedFileName = `${Date.now()}_${sha256Hash.slice(0, 8)}_${safeName}`;
    const storagePath = path.join(userUploadDir, storedFileName);
    fs.writeFileSync(storagePath, file.buffer);

    const now = () => new Date();
    const statusHistory: DocumentStatusEvent[] = [
      { status: "uploading", timestamp: now(), note: "Validated file signature and size" },
      { status: "processing", timestamp: now(), note: "Computed SHA-256 fingerprint and stored safely" },
      { status: "extracting", timestamp: now(), note: "Extracting structured tax fields" },
    ];

    let extractedFields: Record<string, any> = {};
    const validationIssues: DocumentValidationIssue[] = [];
    let confidenceScore = 30;
    let rawHintText = safeName;
    let aiExtractionUsed = false;

    const ext = path.extname(safeName).toLowerCase();

    try {
      if (ext === ".pdf" || file.mimetype === "application/pdf") {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const pdfParse = require("pdf-parse");
        const parsed = await pdfParse(file.buffer);
        const text = String(parsed?.text || "");
        rawHintText += " " + text.slice(0, 2000);
        const parsedRes = parseStructuredFieldsFromText(text);
        extractedFields = {
          ...parsedRes.fields,
          pageCount: parsed?.numpages || 1,
          textPreview: text.trim().slice(0, 500),
        };
        validationIssues.push(...parsedRes.issues);
        confidenceScore = parsedRes.confidence;
      } else if ([".csv", ".xls", ".xlsx"].includes(ext) || file.mimetype.includes("csv") || file.mimetype.includes("excel") || file.mimetype.includes("spreadsheet")) {
        const sheetRes = await parseSpreadsheet(file.buffer, safeName);
        extractedFields = sheetRes.fields;
        validationIssues.push(...sheetRes.issues);
        confidenceScore = sheetRes.confidence;
        rawHintText += " " + sheetRes.headerText;
      } else {
        // Image (JPG/JPEG/PNG): consent-gated optional Gemini OCR extraction
        const profile = await getTaxProfileService(userId);
        const apiKey = Env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;

        if (
          useAiExtraction &&
          profile.aiDocumentConsent &&
          apiKey &&
          !(process.env.NODE_ENV === "test" && process.env.TEST_LIVE_GEMINI !== "1")
        ) {
          try {
            const ai = new GoogleGenAI({ apiKey });
            const base64 = file.buffer.toString("base64");
            const resp = await ai.models.generateContent({
              model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
              contents: [
                createUserContent([
                  `Extract Indian tax document fields as strict JSON with keys among: documentType, pan, tan, gstin, financialYear, grossSalary, tdsDeducted, sec80C, sec80D, totalAmount, vendorOrEmployerName. Omit uncertain keys.`,
                  createPartFromBase64(base64, file.mimetype || "image/png"),
                ]),
              ],
            });
            const rawJson = (resp.text || "").replace(/```json|```/g, "").trim();
            const parsed = JSON.parse(rawJson || "{}");
            if (parsed && typeof parsed === "object") {
              extractedFields = parsed;
              aiExtractionUsed = true;
              confidenceScore = Object.keys(parsed).length > 0 ? 78 : 30;
            }
          } catch {
            validationIssues.push({
              field: "ocr",
              severity: "warning",
              message: "Image OCR could not auto-extract fields; please fill or verify fields below.",
            });
          }
        } else {
          validationIssues.push({
            field: "consent",
            severity: "warning",
            message: !profile.aiDocumentConsent
              ? "Image saved without AI OCR because AI Document Consent is disabled in Profile Settings. Review and enter fields manually."
              : "Image saved for manual field entry.",
          });
        }
      }

      if (duplicate) {
        validationIssues.push({
          field: "file",
          severity: "warning",
          message: `Duplicate document detected: matches earlier upload "${duplicate.fileName}".`,
        });
      }

      statusHistory.push(
        { status: "validating", timestamp: now(), note: `Completed validation (${validationIssues.length} notice(s))` },
        { status: "review_required", timestamp: now(), note: "Awaiting user verification before applying to calculations" }
      );
    } catch (err: any) {
      statusHistory.push({
        status: "failed",
        timestamp: now(),
        note: err?.message || "Document extraction failed",
      });

      return this.persistNewDocument({
        userId,
        fileName: safeName,
        mimeType: file.mimetype || "application/octet-stream",
        fileSize: file.size,
        sha256Hash,
        storagePath,
        documentType: inferDocumentType(safeName, rawHintText, params.documentType),
        status: "failed",
        statusHistory,
        financialYear,
        aiExtractionUsed,
        extractedFields,
        verifiedFields: null,
        validationIssues: [
          ...validationIssues,
          { field: "parser", severity: "error", message: err?.message || "Failed to parse document." },
        ],
        confidenceScore: 0,
        duplicateOfId: duplicate ? String(duplicate.id) : null,
      });
    }

    const inferredType = inferDocumentType(safeName, rawHintText, params.documentType);

    return this.persistNewDocument({
      userId,
      fileName: safeName,
      mimeType: file.mimetype || "application/octet-stream",
      fileSize: file.size,
      sha256Hash,
      storagePath,
      documentType: inferredType,
      status: "review_required",
      statusHistory,
      financialYear,
      aiExtractionUsed,
      extractedFields,
      verifiedFields: null,
      validationIssues,
      confidenceScore,
      duplicateOfId: duplicate ? String(duplicate.id) : null,
    });
  }

  private static async persistNewDocument(payload: any) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(payload.userId)) {
      const doc = await (TaxDocumentModel as any).create(payload);
      return this.formatDoc(doc.toObject());
    }

    const docs = readJsonArr<any>(DOCS_FILE);
    const id = crypto.randomBytes(12).toString("hex");
    const nowIso = new Date().toISOString();
    const record = {
      _id: id,
      id,
      ...payload,
      reviewNotes: "",
      reviewedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    docs.push(record);
    writeJsonArr(DOCS_FILE, docs);
    return this.formatDoc(record);
  }

  public static async listDocuments(
    userId: string,
    filters?: { documentType?: string; status?: string }
  ) {
    let items: any[] = [];
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const query: any = { userId };
      if (filters?.documentType) query.documentType = filters.documentType;
      if (filters?.status) query.status = filters.status;
      items = await (TaxDocumentModel as any).find(query).sort({ createdAt: -1 }).lean();
    } else {
      items = readJsonArr<any>(DOCS_FILE)
        .filter((d) => String(d.userId) === String(userId))
        .filter((d) => (!filters?.documentType ? true : d.documentType === filters.documentType))
        .filter((d) => (!filters?.status ? true : d.status === filters.status))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return items.map((d) => this.formatDoc(d));
  }

  public static async getDocument(userId: string, docId: string) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      if (!mongoose.Types.ObjectId.isValid(docId)) {
        throw new NotFoundException("Document not found.", "DOCUMENT_NOT_FOUND");
      }
      const doc = await (TaxDocumentModel as any).findOne({ _id: docId, userId }).lean();
      if (!doc) throw new NotFoundException("Document not found.", "DOCUMENT_NOT_FOUND");
      return this.formatDoc(doc);
    }

    const found = readJsonArr<any>(DOCS_FILE).find(
      (d) => String(d._id || d.id) === String(docId) && String(d.userId) === String(userId)
    );
    if (!found) throw new NotFoundException("Document not found.", "DOCUMENT_NOT_FOUND");
    return this.formatDoc(found);
  }

  public static async reviewAndConfirmDocument(
    userId: string,
    docId: string,
    payload: {
      verifiedFields: Record<string, any>;
      documentType?: TaxDocumentType;
      financialYear?: string;
      reviewNotes?: string;
      applyToProfile?: boolean;
    }
  ) {
    const existing = await this.getDocument(userId, docId);
    const now = new Date();
    const updatedHistory = [
      ...(existing.statusHistory || []),
      {
        status: "completed" as const,
        timestamp: now,
        note: "User reviewed and confirmed extracted fields",
      },
    ];

    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const doc = await (TaxDocumentModel as any).findOneAndUpdate(
        { _id: docId, userId },
        {
          $set: {
            verifiedFields: payload.verifiedFields,
            documentType: payload.documentType || existing.documentType,
            financialYear: payload.financialYear || existing.financialYear,
            reviewNotes: payload.reviewNotes || "",
            status: "completed",
            reviewedAt: now,
            statusHistory: updatedHistory,
          },
        },
        { new: true }
      );
      if (!doc) throw new NotFoundException("Document not found.", "DOCUMENT_NOT_FOUND");

      if (payload.applyToProfile) {
        await this.syncVerifiedFieldsToProfile(userId, payload.verifiedFields, payload.financialYear);
      }
      return this.formatDoc(doc.toObject());
    }

    const docs = readJsonArr<any>(DOCS_FILE);
    const idx = docs.findIndex(
      (d) => String(d._id || d.id) === String(docId) && String(d.userId) === String(userId)
    );
    if (idx === -1) throw new NotFoundException("Document not found.", "DOCUMENT_NOT_FOUND");

    docs[idx] = {
      ...docs[idx],
      verifiedFields: payload.verifiedFields,
      documentType: payload.documentType || docs[idx].documentType,
      financialYear: payload.financialYear || docs[idx].financialYear,
      reviewNotes: payload.reviewNotes || "",
      status: "completed",
      reviewedAt: now.toISOString(),
      statusHistory: updatedHistory,
      updatedAt: now.toISOString(),
    };
    writeJsonArr(DOCS_FILE, docs);

    if (payload.applyToProfile) {
      await this.syncVerifiedFieldsToProfile(userId, payload.verifiedFields, payload.financialYear);
    }

    return this.formatDoc(docs[idx]);
  }

  private static async syncVerifiedFieldsToProfile(
    userId: string,
    verifiedFields: Record<string, any>,
    financialYear?: string
  ) {
    try {
      const profile = await getTaxProfileService(userId);
      const patch: any = {};
      if (typeof verifiedFields.tdsDeducted === "number" && verifiedFields.tdsDeducted >= 0) {
        patch.tdsPaid = verifiedFields.tdsDeducted;
      }
      if (financialYear && ["2026-27", "2025-26", "2024-25"].includes(financialYear)) {
        patch.financialYear = financialYear;
      }
      if (Object.keys(patch).length > 0) {
        await upsertTaxProfileService(userId, { ...profile, ...patch });
      }
    } catch {
      // Non-blocking sync
    }
  }

  public static async deleteDocument(userId: string, docId: string) {
    const existing = await this.getDocument(userId, docId);

    if (existing.storagePath && fs.existsSync(existing.storagePath)) {
      try {
        fs.unlinkSync(existing.storagePath);
      } catch {
        // Ignore cleanup failures
      }
    }

    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(userId)) {
      const res = await (TaxDocumentModel as any).findOneAndDelete({ _id: docId, userId });
      if (!res) throw new NotFoundException("Document not found.", "DOCUMENT_NOT_FOUND");
      return true;
    }

    const docs = readJsonArr<any>(DOCS_FILE);
    writeJsonArr(
      DOCS_FILE,
      docs.filter((d) => !(String(d._id || d.id) === String(docId) && String(d.userId) === String(userId)))
    );
    return true;
  }

  private static formatDoc(d: any) {
    return {
      id: String(d._id || d.id),
      fileName: d.fileName,
      mimeType: d.mimeType,
      fileSize: d.fileSize,
      sha256Hash: d.sha256Hash,
      storagePath: d.storagePath,
      documentType: d.documentType,
      status: d.status,
      statusHistory: d.statusHistory || [],
      financialYear: d.financialYear,
      aiExtractionUsed: Boolean(d.aiExtractionUsed),
      extractedFields: d.extractedFields || {},
      verifiedFields: d.verifiedFields || null,
      validationIssues: d.validationIssues || [],
      confidenceScore: d.confidenceScore ?? 0,
      duplicateOfId: d.duplicateOfId || null,
      reviewNotes: d.reviewNotes || "",
      reviewedAt: d.reviewedAt || null,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    };
  }
}
