import { getAuthBearerToken } from "./tokenBridge";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

/**
 * Universal API fetch client with automatic Clerk Bearer token attachment and CSRF headers.
 */
export async function apiFetch<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data: T; error?: { code: string; message: string } }> {
  const url = endpoint.startsWith("http")
    ? endpoint
    : `${BASE_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

  const bearerToken = await getAuthBearerToken();

  const defaultHeaders: Record<string, string> = {
    "x-requested-with": "XMLHttpRequest",
    "x-taxgenie-csrf": "1",
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    ...(options.body ? { "Content-Type": "application/json" } : {}),
  };

  const config: RequestInit = {
    ...options,
    credentials: "include",
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  };

  const res = await fetch(url, config);
  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(
      json?.error?.message || json?.message || `Request failed with status ${res.status}`
    ) as Error & { status?: number; code?: string; data?: unknown };
    err.status = res.status;
    err.code = json?.error?.code || json?.errorCode || "REQUEST_FAILED";
    err.data = json;
    throw err;
  }

  return json;
}

export async function getMeApi() {
  return apiFetch<{ user: Record<string, unknown> }>("/users/me", {
    method: "GET",
  });
}

export async function updateProfileApi(payload: {
  name?: string;
  language?: "en" | "hi";
  theme?: "light" | "dark" | "system";
  defaultState?: string;
  ageGroup?: string;
}) {
  return apiFetch<{ user: Record<string, unknown>; message: string }>("/users/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteAccountApi(payload: { confirmText?: string }) {
  return apiFetch<{ message: string }>("/users/me", {
    method: "DELETE",
    body: JSON.stringify(payload),
  });
}
