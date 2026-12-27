import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "@/app/store";
import { ThemeProvider } from "@/context/theme-provider";
import { AuthProvider } from "@/auth/AuthContext";
import { useAuth } from "@/auth/useAuth";
import LoginPage from "@/pages/auth/LoginPage";
import RegisterPage from "@/pages/auth/RegisterPage";
import ProtectedRoute from "@/auth/ProtectedRoute";

const mockGetToken = vi.fn(async () => "mock_clerk_session_jwt");
const mockSignOut = vi.fn(async () => {});
const mockOpenUserProfile = vi.fn();
const mockClerkUserObj = {
  id: "user_clerk_999",
  fullName: "Priya Verma",
  firstName: "Priya",
  primaryEmailAddress: { emailAddress: "priya@example.com" },
  imageUrl: "https://img.clerk.com/priya.png",
};
const mockClerkApi = {
  openSignIn: vi.fn(),
  openSignUp: vi.fn(),
  openUserProfile: mockOpenUserProfile,
};
let mockIsSignedIn = true;

vi.mock("@clerk/react", () => ({
  SignIn: () => <div data-testid="clerk-signin-widget">Clerk SignIn Widget</div>,
  SignUp: () => <div data-testid="clerk-signup-widget">Clerk SignUp Widget</div>,
  SignInButton: ({ children }: { children?: React.ReactNode }) => <>{children || <button>Sign In</button>}</>,
  SignUpButton: ({ children }: { children?: React.ReactNode }) => <>{children || <button>Sign Up</button>}</>,
  UserButton: () => <div data-testid="clerk-user-button">UserButton</div>,
  Show: ({ when, children }: { when: "signed-in" | "signed-out"; children: React.ReactNode }) => {
    if (when === "signed-in" && mockIsSignedIn) return <>{children}</>;
    if (when === "signed-out" && !mockIsSignedIn) return <>{children}</>;
    return null;
  },
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: mockIsSignedIn,
    getToken: mockGetToken,
    signOut: mockSignOut,
  }),
  useUser: () => ({
    user: mockIsSignedIn ? mockClerkUserObj : null,
  }),
  useClerk: () => mockClerkApi,
}));

const AuthProbe: React.FC = () => {
  const { user, isClerkManaged, isLoading } = useAuth();
  if (isLoading) return <div>loading</div>;
  return (
    <div>
      <span data-testid="clerk-managed">{String(isClerkManaged)}</span>
      <span data-testid="clerk-email">{user?.email || ""}</span>
    </div>
  );
};

describe("Clerk Authentication UI & Session Bridge (@clerk/react)", () => {
  beforeEach(() => {
    mockIsSignedIn = true;
    vi.clearAllMocks();
    global.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/users/me")) {
        const headers = new Headers(init?.headers as HeadersInit);
        expect(headers.get("Authorization")).toBe("Bearer mock_clerk_session_jwt");
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: "taxgenie-user-999",
                clerkUserId: "user_clerk_999",
                name: "Priya Verma",
                email: "priya@example.com",
                isEmailVerified: true,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 });
    }) as typeof fetch;
  });

  it("renders Clerk SignIn and SignUp widgets", () => {
    render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/login"]}>
            <LoginPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );
    expect(screen.getByTestId("clerk-signin-widget")).toBeInTheDocument();

    render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/register"]}>
            <RegisterPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );
    expect(screen.getByTestId("clerk-signup-widget")).toBeInTheDocument();
  });

  it("forwards Clerk Bearer token to /api/users/me and hydrates AuthContext", async () => {
    render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter>
            <AuthProvider>
              <AuthProbe />
            </AuthProvider>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("clerk-managed")).toHaveTextContent("true");
      expect(screen.getByTestId("clerk-email")).toHaveTextContent("priya@example.com");
    });
  });

  it("redirects signed-out users from ProtectedRoute to /login", async () => {
    mockIsSignedIn = false;
    render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/settings"]}>
            <AuthProvider>
              <Routes>
                <Route element={<ProtectedRoute />}>
                  <Route path="/settings" element={<div data-testid="protected-content">Secret</div>} />
                </Route>
                <Route path="/login" element={<div data-testid="login-redirect">Login Page</div>} />
              </Routes>
            </AuthProvider>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("login-redirect")).toBeInTheDocument();
      expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
    });
  });
});
