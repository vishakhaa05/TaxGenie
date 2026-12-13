import mongoose, { Schema, Document } from "mongoose";

export const DOCUMENT_TYPES = [
  "form_16",
  "form_16a",
  "ais",
  "tis",
  "form_26as",
  "salary_slip",
  "bank_statement",
  "investment_statement",
  "insurance_receipt",
  "home_loan_certificate",
  "capital_gains_statement",
  "gst_invoice",
  "purchase_register",
  "sales_register",
  "other",
] as const;

export type TaxDocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = [
  "uploading",
  "processing",
  "extracting",
  "validating",
  "review_required",
  "completed",
  "failed",
] as const;

export type TaxDocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export interface DocumentStatusEvent {
  status: TaxDocumentStatus;
  timestamp: Date;
  note?: string;
}

export interface DocumentValidationIssue {
  field: string;
  severity: "warning" | "error";
  message: string;
}

export interface TaxDocumentRecord extends Document {
  userId: mongoose.Types.ObjectId;
  fileName: string;
  mimeType: string;
  fileSize: number;
  sha256Hash: string;
  storagePath: string;
  documentType: TaxDocumentType;
  status: TaxDocumentStatus;
  statusHistory: DocumentStatusEvent[];
  financialYear: string;
  aiExtractionUsed: boolean;
  extractedFields: Record<string, any>;
  verifiedFields: Record<string, any> | null;
  validationIssues: DocumentValidationIssue[];
  confidenceScore: number;
  duplicateOfId: string | null;
  reviewNotes: string;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const statusEventSchema = new Schema(
  {
    status: { type: String, enum: DOCUMENT_STATUSES, required: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, default: "" },
  },
  { _id: false }
);

const validationIssueSchema = new Schema(
  {
    field: { type: String, required: true },
    severity: { type: String, enum: ["warning", "error"], default: "warning" },
    message: { type: String, required: true },
  },
  { _id: false }
);

const taxDocumentSchema = new Schema<TaxDocumentRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    fileName: { type: String, required: true, trim: true, maxlength: 260 },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true, min: 1 },
    sha256Hash: { type: String, required: true, index: true },
    storagePath: { type: String, required: true },
    documentType: { type: String, enum: DOCUMENT_TYPES, default: "other" },
    status: { type: String, enum: DOCUMENT_STATUSES, default: "uploading" },
    statusHistory: { type: [statusEventSchema], default: [] },
    financialYear: { type: String, default: "2026-27" },
    aiExtractionUsed: { type: Boolean, default: false },
    extractedFields: { type: Schema.Types.Mixed, default: {} },
    verifiedFields: { type: Schema.Types.Mixed, default: null },
    validationIssues: { type: [validationIssueSchema], default: [] },
    confidenceScore: { type: Number, default: 0, min: 0, max: 100 },
    duplicateOfId: { type: String, default: null },
    reviewNotes: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

taxDocumentSchema.index({ userId: 1, sha256Hash: 1 });

const TaxDocumentModel =
  (mongoose.models.TaxDocument as mongoose.Model<TaxDocumentRecord>) ||
  mongoose.model<TaxDocumentRecord>("TaxDocument", taxDocumentSchema);

export default TaxDocumentModel;
