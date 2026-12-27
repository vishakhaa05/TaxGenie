import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAuth as useClerkAuth, useUser as useClerkUser, useClerk } from "@clerk/react";
import {
  getMeApi,
  updateProfileApi,
  deleteAccountApi,
} from "./api";
import { saveCalculationApi } from "@/features/calculations/api";
import { useTheme } from "@/context/theme-provider";
import { setClerkTokenGetter } from "./tokenBridge";

export interface AuthUser {
  id: string;
  _id?: string;
  clerkUserId?: string;
  name: string;
  email: string;
  isEmailVerified: boolean;
  isClerkManaged: boolean;
  profilePicture?: string | null;
  language?: "en" | "hi";
  theme?: "light" | "dark" | "system";
  defaultState?: string;
  ageGroup?: string;
  preferences?: {
    language?: "en" | "hi";
    theme?: "light" | "dark" | "system";
    defaultState?: string;
    defaultAgeGroup?: string;
  };
}

export interface PendingSaveData {
  type: "income_tax" | "gst";
  inputs: Record<string, unknown>;
  name?: string;
  taxYear?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isClerkManaged: boolean;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<AuthUser>) => Promise<unknown>;
  deleteAccount: (confirmText: string) => Promise<unknown>;
  refreshUser: () => Promise<void>;
  openClerkProfile: () => void;
  openSignIn: () => void;
  openSignUp: () => void;
  storePendingSave: (data: PendingSaveData) => void;
  getPendingSave: () => PendingSaveData | null;
  clearPendingSave: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PENDING_SAVE_KEY = "taxgenie_pending_save";
const LOGOUT_SYNC_KEY = "taxgenie_logout_event";

function storePendingSaveHelper(data: PendingSaveData) {
  try {
    sessionStorage.setItem(PENDING_SAVE_KEY, JSON.stringify(data));
  } catch {
    // Storage unavailable
  }
}

function getPendingSaveHelper(): PendingSaveData | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearPendingSaveHelper() {
  try {
    sessionStorage.removeItem(PENDING_SAVE_KEY);
  } catch {
    // Storage unavailable
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoaded, isSignedIn, getToken, signOut } = useClerkAuth();
  const { user: clerkUser } = useClerkUser();
  const clerk = useClerk();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const { i18n, t } = useTranslation();
  const { setTheme } = useTheme();

  const syncUserPreferences = useCallback(
    (userData: AuthUser) => {
      if (userData.language && (userData.language === "en" || userData.language === "hi")) {
        if (i18n.language !== userData.language) {
          i18n.changeLanguage(userData.language);
          localStorage.setItem("taxgenie_language", userData.language);
        }
      }
      if (
        userData.theme &&
        (userData.theme === "light" || userData.theme === "dark" || userData.theme === "system")
      ) {
        setTheme(userData.theme);
      }
    },
    [i18n, setTheme]
  );

  const processPendingSave = useCallback(async () => {
    const pending = getPendingSaveHelper();
    if (!pending) return;

    try {
      clearPendingSaveHelper();
      const res = await saveCalculationApi(pending);
      const item = res.data;
      const itemName = item?.name || "Calculation";
      toast.success(
        <div className="flex flex-col gap-1">
          <span className="font-semibold text-sm">
            {t("history.saveSuccess") || "Calculation saved to your account!"}
          </span>
          <span className="text-xs text-slate-300">{itemName}</span>
          <a
            href={
              item?.type === "income_tax"
                ? `/income-tax/result?savedId=${item._id || item.id}`
                : `/gst?savedId=${item._id || item.id}`
            }
            className="text-xs text-indigo-400 underline font-medium mt-1"
          >
            {t("common.viewInHistory") || "View saved calculation →"}
          </a>
        </div>,
        { duration: 6000 }
      );
    } catch (err) {
      console.warn("Could not process pending save:", err);
    }
  }, [t]);

  useEffect(() => {
    setClerkTokenGetter(() => getToken());
    return () => setClerkTokenGetter(null);
  }, [getToken]);

  const clerkUserId = clerkUser?.id || "";
  const clerkFullName = clerkUser?.fullName || clerkUser?.firstName || "TaxGenie User";
  const clerkPrimaryEmail = clerkUser?.primaryEmailAddress?.emailAddress || "";
  const clerkImageUrl = clerkUser?.imageUrl || null;

  const syncClerkUserWithBackend = useCallback(async () => {
    if (!isLoaded) {
      setIsLoading(true);
      return;
    }

    if (!isSignedIn) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const res = await getMeApi();
      const backendUser = res?.data?.user as Record<string, unknown> | undefined;
      if (backendUser) {
        const enriched: AuthUser = {
          id: String(backendUser.id || backendUser._id || clerkUserId),
          _id: String(backendUser._id || backendUser.id || ""),
          clerkUserId: String(backendUser.clerkUserId || clerkUserId),
          name: String(backendUser.name || clerkFullName),
          email: String(backendUser.email || clerkPrimaryEmail),
          isEmailVerified: Boolean(backendUser.isEmailVerified ?? true),
          isClerkManaged: true,
          profilePicture:
            (backendUser.profilePicture as string | null) || clerkImageUrl,
          language: backendUser.language as "en" | "hi" | undefined,
          theme: backendUser.theme as "light" | "dark" | "system" | undefined,
          defaultState: backendUser.defaultState as string | undefined,
          ageGroup: backendUser.ageGroup as string | undefined,
        };
        setUser(enriched);
        syncUserPreferences(enriched);
        await processPendingSave();
      }
    } catch {
      if (clerkUserId) {
        const fallbackUser: AuthUser = {
          id: clerkUserId,
          clerkUserId,
          name: clerkFullName,
          email: clerkPrimaryEmail,
          isEmailVerified: true,
          isClerkManaged: true,
          profilePicture: clerkImageUrl,
        };
        setUser(fallbackUser);
      } else {
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, isSignedIn, clerkUserId, clerkFullName, clerkPrimaryEmail, clerkImageUrl, syncUserPreferences, processPendingSave]);

  useEffect(() => {
    syncClerkUserWithBackend();
  }, [syncClerkUserWithBackend]);

  const logout = async () => {
    try {
      await signOut();
    } catch (e) {
      console.warn("Clerk signOut error:", e);
    } finally {
      setUser(null);
      clearPendingSaveHelper();
      try {
        localStorage.setItem(LOGOUT_SYNC_KEY, Date.now().toString());
      } catch {
        // Storage unavailable
      }
    }
  };

  const updateProfile = async (data: Partial<AuthUser>) => {
    const res = await updateProfileApi(data);
    const updated = (res.data.user || res.data) as Partial<AuthUser>;
    setUser((prev) => (prev ? { ...prev, ...updated, isClerkManaged: true } : null));
    if (updated) {
      syncUserPreferences({
        id: user?.id || "",
        name: updated.name || user?.name || "",
        email: updated.email || user?.email || "",
        isEmailVerified: true,
        isClerkManaged: true,
        ...updated,
      });
    }
    return res;
  };

  const deleteAccount = async (confirmText: string) => {
    const res = await deleteAccountApi({ confirmText });
    await logout();
    return res;
  };

  const refreshUser = useCallback(async () => {
    await syncClerkUserWithBackend();
  }, [syncClerkUserWithBackend]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        isClerkManaged: true,
        logout,
        updateProfile,
        deleteAccount,
        refreshUser,
        openClerkProfile: () => clerk.openUserProfile(),
        openSignIn: () => clerk.openSignIn(),
        openSignUp: () => clerk.openSignUp(),
        storePendingSave: storePendingSaveHelper,
        getPendingSave: getPendingSaveHelper,
        clearPendingSave: clearPendingSaveHelper,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

const defaultGuestAuth: AuthContextType = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isClerkManaged: true,
  logout: async () => {},
  updateProfile: async () => ({}),
  deleteAccount: async () => ({}),
  refreshUser: async () => {},
  openClerkProfile: () => {},
  openSignIn: () => {},
  openSignUp: () => {},
  storePendingSave: () => {},
  getPendingSave: () => null,
  clearPendingSave: () => {},
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  return context || defaultGuestAuth;
}
