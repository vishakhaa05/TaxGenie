import mongoose, { Schema, Document } from "mongoose";

export interface AiToolCallRecord {
  name: string;
  args: Record<string, any>;
  summary: string;
}

export interface AiMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: string[];
  toolCalls?: AiToolCallRecord[];
  isEstimate?: boolean;
  createdAt: Date;
}

export interface AiConversationDocument extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  financialYear: string;
  messages: AiMessageItem[];
  tokenUsage: {
    promptTokens: number;
    candidateTokens: number;
    totalTokens: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const aiToolCallSchema = new Schema(
  {
    name: { type: String, required: true },
    args: { type: Schema.Types.Mixed, default: {} },
    summary: { type: String, required: true },
  },
  { _id: false }
);

const aiMessageSchema = new Schema(
  {
    id: { type: String, required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    citations: { type: [String], default: [] },
    toolCalls: { type: [aiToolCallSchema], default: [] },
    isEstimate: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const aiConversationSchema = new Schema<AiConversationDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, default: "New Tax Conversation", trim: true, maxlength: 140 },
    financialYear: { type: String, default: "2026-27" },
    messages: { type: [aiMessageSchema], default: [] },
    tokenUsage: {
      promptTokens: { type: Number, default: 0 },
      candidateTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

const AiConversationModel =
  (mongoose.models.AiConversation as mongoose.Model<AiConversationDocument>) ||
  mongoose.model<AiConversationDocument>("AiConversation", aiConversationSchema);

export default AiConversationModel;
