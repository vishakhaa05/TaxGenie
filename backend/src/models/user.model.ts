import mongoose, { Document, Schema } from "mongoose";

export enum AccountModeEnum {
  PERSONAL = "PERSONAL",
  BUSINESS = "BUSINESS",
}

export enum RiskAppetiteEnum {
  CONSERVATIVE = "CONSERVATIVE",
  MODERATE = "MODERATE",
  AGGRESSIVE = "AGGRESSIVE",
}

export interface UserDocument extends Document {
  clerkUserId?: string;
  name: string;
  email: string;
  isEmailVerified: boolean;
  language: "en" | "hi";
  theme: "light" | "dark" | "system";
  defaultState?: string;
  ageGroup: "general" | "senior" | "superSenior";
  profilePicture: string | null;
  mode: keyof typeof AccountModeEnum;
  riskAppetite: keyof typeof RiskAppetiteEnum;
  createdAt: Date;
  updatedAt: Date;
  omitPassword: () => Record<string, any>;
}

const userSchema = new Schema<UserDocument>(
  {
    clerkUserId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: true,
      index: true,
    },
    language: {
      type: String,
      enum: ["en", "hi"],
      default: "en",
    },
    theme: {
      type: String,
      enum: ["light", "dark", "system"],
      default: "system",
    },
    defaultState: {
      type: String,
      default: "27", // Maharashtra default
    },
    ageGroup: {
      type: String,
      enum: ["general", "senior", "superSenior"],
      default: "general",
    },
    profilePicture: {
      type: String,
      default: null,
    },
    mode: {
      type: String,
      enum: Object.values(AccountModeEnum),
      default: AccountModeEnum.PERSONAL,
    },
    riskAppetite: {
      type: String,
      enum: Object.values(RiskAppetiteEnum),
      default: RiskAppetiteEnum.MODERATE,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.methods.omitPassword = function (): Record<string, any> {
  const userObject = this.toObject();
  delete userObject.password;
  return userObject;
};

const UserModel = mongoose.models.User || mongoose.model<UserDocument>("User", userSchema);

export default UserModel;
