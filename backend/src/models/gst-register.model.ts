import mongoose, { Schema, Document } from "mongoose";

export type GstRegisterEntryType = "purchase" | "gstr2b";

export type ReconciliationStatus =
  | "unmatched"
  | "exact_match"
  | "partial_match"
  | "missing_in_2b"
  | "missing_in_books"
  | "duplicate"
  | "confirmed";

export interface GstRegisterDocument extends Document {
  userId: mongoose.Types.ObjectId;
  entryType: GstRegisterEntryType;
  supplierName: string;
  supplierGstin: string;
  invoiceNumber: string;
  normalizedInvoiceNumber: string;
  invoiceDate: string;
  period: string; // YYYY-MM
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  totalValue: number;
  hsnOrSac: string;
  itcEligible: boolean;
  source: "manual" | "import";
  reconciliationStatus: ReconciliationStatus;
  matchedRecordId: string | null;
  matchNotes: string;
  createdAt: Date;
  updatedAt: Date;
}

const gstRegisterSchema = new Schema<GstRegisterDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    entryType: { type: String, enum: ["purchase", "gstr2b"], required: true, index: true },
    supplierName: { type: String, default: "", trim: true, maxlength: 160 },
    supplierGstin: { type: String, required: true, uppercase: true, trim: true },
    invoiceNumber: { type: String, required: true, trim: true, maxlength: 64 },
    normalizedInvoiceNumber: { type: String, required: true, index: true },
    invoiceDate: { type: String, required: true },
    period: { type: String, required: true, index: true },
    taxableValue: { type: Number, required: true, min: 0 },
    cgst: { type: Number, default: 0, min: 0 },
    sgst: { type: Number, default: 0, min: 0 },
    igst: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, required: true, min: 0 },
    totalValue: { type: Number, required: true, min: 0 },
    hsnOrSac: { type: String, default: "" },
    itcEligible: { type: Boolean, default: true },
    source: { type: String, enum: ["manual", "import"], default: "manual" },
    reconciliationStatus: {
      type: String,
      enum: [
        "unmatched",
        "exact_match",
        "partial_match",
        "missing_in_2b",
        "missing_in_books",
        "duplicate",
        "confirmed",
      ],
      default: "unmatched",
    },
    matchedRecordId: { type: String, default: null },
    matchNotes: { type: String, default: "" },
  },
  { timestamps: true }
);

const GstRegisterModel =
  (mongoose.models.GstRegister as mongoose.Model<GstRegisterDocument>) ||
  mongoose.model<GstRegisterDocument>("GstRegister", gstRegisterSchema);

export default GstRegisterModel;
