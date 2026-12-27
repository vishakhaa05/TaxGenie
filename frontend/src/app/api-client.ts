import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { getAuthBearerToken } from "@/auth/tokenBridge";

const baseQuery = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL || "http://localhost:8000/api",
  credentials: "include",
  prepareHeaders: async (headers) => {
    headers.set("x-requested-with", "XMLHttpRequest");
    headers.set("x-taxgenie-csrf", "1");
    const clerkToken = await getAuthBearerToken();
    if (clerkToken) {
      headers.set("Authorization", `Bearer ${clerkToken}`);
    }
    return headers;
  },
});

export const apiClient = createApi({
  reducerPath: "api",
  baseQuery,
  refetchOnMountOrArgChange: true,
  tagTypes: ["transactions", "analytics", "billingSubscription", "tax", "aiAdvisor", "subscription"],
  endpoints: () => ({}),
});
