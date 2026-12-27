import mongoose, { Schema, Document } from "mongoose";

export const ASSET_CLASSES = [
  "equity",
  "equity_mf",
  "debt_mf",
  "property",
  "vda",
  "fno_intraday",
  "other",
] as const;

export type CapitalAssetClass = (typeof ASSET_CLASSES)[number];

export interface CapitalGainDocument extends Document {
  userId: mongoose.Types.ObjectId;
  financialYear: string;
  assetClass: CapitalAssetClass;
  assetName: string;
  buyDate: string;
  sellDate: string;
  holdingDays: number;
  gainClassification: "STCG" | "LTCG" | "VDA_FLAT_30" | "BUSINESS_SLAB";
  buyValue: number;
  sellValue: number;
  transferExpenses: number;
  exemptionSec54: number;
  tds194S: number;
  grossGain: number;
  taxableGain: number;
  estimatedTaxBeforeCess: number;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const capitalGainSchema = new Schema<CapitalGainDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    financialYear: { type: String, default: "2026-27", index: true },
    assetClass: { type: String, enum: ASSET_CLASSES, required: true },
    assetName: { type: String, required: true, trim: true, maxlength: 160 },
    buyDate: { type: String, required: true },
    sellDate: { type: String, required: true },
    holdingDays: { type: Number, default: 0 },
    gainClassification: {
      type: String,
      enum: ["STCG", "LTCG", "VDA_FLAT_30", "BUSINESS_SLAB"],
      required: true,
    },
    buyValue: { type: Number, required: true, min: 0 },
    sellValue: { type: Number, required: true, min: 0 },
    transferExpenses: { type: Number, default: 0, min: 0 },
    exemptionSec54: { type: Number, default: 0, min: 0 },
    tds194S: { type: Number, default: 0, min: 0 },
    grossGain: { type: Number, required: true },
    taxableGain: { type: Number, required: true },
    estimatedTaxBeforeCess: { type: Number, required: true, min: 0 },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

const CapitalGainModel =
  (mongoose.models.CapitalGain as mongoose.Model<CapitalGainDocument>) ||
  mongoose.model<CapitalGainDocument>("CapitalGain", capitalGainSchema);

export default CapitalGainModel;
