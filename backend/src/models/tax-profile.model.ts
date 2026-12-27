import mongoose, { Document, Schema } from "mongoose";

export type AgeCategory = "below60" | "senior" | "superSenior";
export type ResidentialStatus = "resident" | "rnor" | "nonResident";
export type EmploymentType =
  | "salaried"
  | "business"
  | "professional"
  | "retired"
  | "other";

export interface TaxProfileDocument extends Document {
  userId: mongoose.Types.ObjectId | string;
  fullName: string;
  dateOfBirth?: string;
  ageCategory: AgeCategory;
  residentialStatus: ResidentialStatus;
  financialYear: string;
  assessmentYear: string;
  employmentType: EmploymentType;
  incomeSources: string[];
  defaultState: string;
  tdsPaid: number;
  advanceTaxPaid: number;
  preferredRegime: "auto" | "new" | "old";
  aiDocumentConsent: boolean;
  aiConsentUpdatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const taxProfileSchema = new Schema<TaxProfileDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    fullName: {
      type: String,
      trim: true,
      default: "",
    },
    dateOfBirth: {
      type: String,
      trim: true,
      default: "",
    },
    ageCategory: {
      type: String,
      enum: ["below60", "senior", "superSenior"],
      default: "below60",
    },
    residentialStatus: {
      type: String,
      enum: ["resident", "rnor", "nonResident"],
      default: "resident",
    },
    financialYear: {
      type: String,
      default: "2026-27",
    },
    assessmentYear: {
      type: String,
      default: "2027-28",
    },
    employmentType: {
      type: String,
      enum: ["salaried", "business", "professional", "retired", "other"],
      default: "salaried",
    },
    incomeSources: {
      type: [String],
      default: ["salary"],
    },
    defaultState: {
      type: String,
      default: "27",
    },
    tdsPaid: {
      type: Number,
      min: 0,
      default: 0,
    },
    advanceTaxPaid: {
      type: Number,
      min: 0,
      default: 0,
    },
    preferredRegime: {
      type: String,
      enum: ["auto", "new", "old"],
      default: "auto",
    },
    aiDocumentConsent: {
      type: Boolean,
      default: false,
    },
    aiConsentUpdatedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

const TaxProfileModel =
  mongoose.models.TaxProfile ||
  mongoose.model<TaxProfileDocument>("TaxProfile", taxProfileSchema);

export default TaxProfileModel;
