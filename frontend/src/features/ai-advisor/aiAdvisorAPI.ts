import { apiClient } from "@/app/api-client";
import { getAuthBearerToken } from "@/auth/tokenBridge";
import {
  AiChatResponse,
  AiConversationDetail,
  AiConversationSummary,
  SavingsAdviceInput,
  SavingsAdviceResult,
  SpendingAnomaliesResult,
} from "./aiAdvisorType";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

export const aiAdvisorAPI = apiClient.injectEndpoints({
  endpoints: (builder) => ({
    askAiChat: builder.mutation<
      AiChatResponse,
      { question: string; conversationId?: string; financialYear?: string; includeContext?: boolean }
    >({
      query: (body) => ({
        url: "/ai-advisor/chat",
        method: "POST",
        body,
      }),
      invalidatesTags: ["aiAdvisor"],
    }),
    listConversations: builder.query<{ success: boolean; data: AiConversationSummary[] }, void>({
      query: () => "/ai-advisor/conversations",
      providesTags: ["aiAdvisor"],
    }),
    createConversation: builder.mutation<
      { success: boolean; data: AiConversationDetail },
      { title?: string; financialYear?: string }
    >({
      query: (body) => ({
        url: "/ai-advisor/conversations",
        method: "POST",
        body,
      }),
      invalidatesTags: ["aiAdvisor"],
    }),
    getConversation: builder.query<{ success: boolean; data: AiConversationDetail }, string>({
      query: (id) => `/ai-advisor/conversations/${id}`,
      providesTags: ["aiAdvisor"],
    }),
    deleteConversation: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `/ai-advisor/conversations/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["aiAdvisor"],
    }),
    getSavingsAdvice: builder.mutation<{ success: boolean; advice: SavingsAdviceResult }, SavingsAdviceInput>({
      query: (body) => ({
        url: "/ai-advisor/savings-advice",
        method: "POST",
        body,
      }),
      invalidatesTags: ["aiAdvisor"],
    }),
    getSpendingAnomalies: builder.query<SpendingAnomaliesResult, void>({
      query: () => "/ai-advisor/anomalies",
      providesTags: ["aiAdvisor"],
    }),
  }),
});

export interface StreamEventDone {
  conversationId?: string | null;
  citations?: string[];
  toolCalls?: Array<{ name: string; args: Record<string, any>; summary: string }>;
  isEstimate?: boolean;
  consentUsed?: boolean;
  disclaimer?: string;
}

export async function streamAiChatMessage(
  payload: { question: string; conversationId?: string; financialYear?: string; includeContext?: boolean },
  handlers: {
    onChunk: (chunk: string) => void;
    onDone: (meta: StreamEventDone) => void;
  }
) {
  const bearerToken = await getAuthBearerToken();
  const res = await fetch(`${BASE_URL}/ai-advisor/chat/stream`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-requested-with": "XMLHttpRequest",
      "x-taxgenie-csrf": "1",
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok || !res.body) {
    throw new Error("Streaming response unavailable.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith("data:")) continue;
      const rawJson = line.slice(5).trim();
      try {
        const evt = JSON.parse(rawJson);
        if (evt.type === "chunk" && evt.text) {
          handlers.onChunk(evt.text);
        } else if (evt.type === "done") {
          handlers.onDone(evt);
        }
      } catch {
        // Ignore partial chunk JSON
      }
    }
  }
}

export const {
  useAskAiChatMutation,
  useListConversationsQuery,
  useCreateConversationMutation,
  useLazyGetConversationQuery,
  useDeleteConversationMutation,
  useGetSavingsAdviceMutation,
  useGetSpendingAnomaliesQuery,
} = aiAdvisorAPI;
