export interface AiChatMetrics {
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  transactionCount: number;
}

export interface AiToolCallRecord {
  name: string;
  args: Record<string, any>;
  summary: string;
}

export interface AiChatResponse {
  success: boolean;
  conversationId?: string | null;
  answer: string;
  citations?: string[];
  toolCalls?: AiToolCallRecord[];
  isEstimate?: boolean;
  consentUsed?: boolean;
  disclaimer?: string;
  tokenUsage?: {
    promptTokens: number;
    candidateTokens: number;
    totalTokens: number;
  };
  metrics: AiChatMetrics;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  financialYear: string;
  messageCount: number;
  tokenUsage: {
    promptTokens: number;
    candidateTokens: number;
    totalTokens: number;
  };
  updatedAt: string;
  createdAt: string;
}

export interface AiConversationMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: string[];
  toolCalls?: AiToolCallRecord[];
  isEstimate?: boolean;
  createdAt: string;
}

export interface AiConversationDetail extends AiConversationSummary {
  messages: AiConversationMessage[];
}

export interface SavingsAdviceInput {
  monthlyIncome: number;
  fixedExpenses: number;
  existingSavings: number;
  riskAppetite?: "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE";
  goal?: string;
}

export interface SavingsAdviceResult {
  monthlyIncome: number;
  fixedExpenses: number;
  disposableIncome: number;
  recommendedMonthlySavings: number;
  emergencyFund: {
    target6Months: number;
    currentSavings: number;
    deficit: number;
    monthsCovered: string;
  };
  suggestedAssetAllocation: {
    riskProfile: string;
    breakdownPercent: {
      emergencyOrFd: number;
      debtOrGovt: number;
      equity: number;
      goldOrLiquid: number;
    };
    monthlyAllocationAmount: {
      emergencyOrFd: number;
      debtOrGovt: number;
      equity: number;
      goldOrLiquid: number;
    };
  };
  disclaimer: string;
}

export interface SpendingAnomaly {
  title: string;
  category: string;
  amount: number;
  reason: string;
}

export interface SpendingAnomaliesResult {
  success: boolean;
  anomalyCount: number;
  anomalies: SpendingAnomaly[];
}
