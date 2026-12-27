import mongoose, { Schema, Document } from "mongoose";

export const TDS_SECTIONS = ["192", "194A", "194C", "194H", "194I", "194J", "194IA", "194S", "206C", "OTHER"] as const;

export interface TdsRecordDocument extends Document {
  userId: mongoose.Types.ObjectId;
  financialYear: string;
  quarter: "Q1" | "Q2" | "Q3" | "Q4";
  section: (typeof TDS_SECTIONS)[number];
  deductorName: string;
  deductorTan: string;
  grossAmountPaid: number;
  tdsDeducted: number;
  tdsClaimedIn26AS: number;
  certificateNumber: string;
  reconciled: boolean;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const tdsRecordSchema = new Schema<TdsRecordDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    financialYear: { type: String, default: "2026-27", index: true },
    quarter: { type: String, enum: ["Q1", "Q2", "Q3", "Q4"], default: "Q4" },
    section: { type: String, enum: TDS_SECTIONS, default: "192" },
    deductorName: { type: String, required: true, trim: true, maxlength: 160 },
    deductorTan: { type: String, default: "", uppercase: true, trim: true },
    grossAmountPaid: { type: Number, required: true, min: 0 },
    tdsDeducted: { type: Number, required: true, min: 0 },
    tdsClaimedIn26AS: { type: Number, default: 0, min: 0 },
    certificateNumber: { type: String, default: "", trim: true },
    reconciled: { type: Boolean, default: false },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

const TdsRecordModel =
  (mongoose.models.TdsRecord as mongoose.Model<TdsRecordDocument>) ||
  mongoose.model<TdsRecordDocument>("TdsRecord", tdsRecordSchema);

export default TdsRecordModel;
