import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";

vi.mock("@clerk/react", () => ({
  SignIn: () => <div data-testid="clerk-signin">SignIn</div>,
  SignUp: () => <div data-testid="clerk-signup">SignUp</div>,
  SignInButton: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  SignUpButton: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  UserButton: () => <div data-testid="clerk-user-btn" />,
  Show: ({ when, children }: { when: "signed-in" | "signed-out"; children: React.ReactNode }) =>
    when === "signed-in" ? <>{children}</> : null,
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: true,
    getToken: async () => "qa-clerk-token",
    signOut: async () => {},
  }),
  useUser: () => ({
    user: {
      id: "clerk_qa_1",
      fullName: "QA Analyst",
      firstName: "QA",
      primaryEmailAddress: { emailAddress: "qa@taxgenie.in" },
      imageUrl: "",
    },
  }),
  useClerk: () => ({
    openSignIn: vi.fn(),
    openSignUp: vi.fn(),
    openUserProfile: vi.fn(),
  }),
}));
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "@/app/store";
import { ThemeProvider } from "@/context/theme-provider";
import { AuthProvider } from "@/auth/AuthContext";
import AppLayout from "@/layouts/app-layout";

// Direct page imports to guarantee zero lazy/chunk failure and catch render-time crashes on any route
import LandingPage from "@/pages/landing/LandingPage";
import Dashboard from "@/pages/dashboard";
import IncomeTaxPage from "@/pages/income-tax/IncomeTaxPage";
import ResultPage from "@/pages/income-tax/ResultPage";
import IncomeBreakdownPage from "@/pages/income-tax/IncomeBreakdownPage";
import DeductionsPage from "@/pages/income-tax/DeductionsPage";
import HistoryPage from "@/pages/history/HistoryPage";
import TaxOptimizer from "@/pages/tax-optimizer";
import GstCalculatorPage from "@/pages/gst/GstCalculatorPage";
import GstDashboardPage from "@/pages/gst/GstDashboardPage";
import GstRegistersPage from "@/pages/gst/GstRegistersPage";
import GstReconciliationPage from "@/pages/gst/GstReconciliationPage";
import InvoiceListPage from "@/pages/invoices/InvoiceListPage";
import InvoiceBuilderPage from "@/pages/invoices/InvoiceBuilderPage";
import CustomersPage from "@/pages/invoices/CustomersPage";
import BusinessProfilePage from "@/pages/invoices/BusinessProfilePage";
import AiAdvisor from "@/pages/ai-advisor";
import DeadlinesPage from "@/pages/deadlines/DeadlinesPage";
import LearnPage from "@/pages/learn/LearnPage";
import TaxDocuments from "@/pages/tax-documents";
import CapitalGainsPage from "@/pages/capital-gains/CapitalGainsPage";
import TdsPage from "@/pages/tds/TdsPage";
import Reports from "@/pages/reports";
import ProfilePage from "@/pages/account/ProfilePage";
import Transactions from "@/pages/transactions";
import BusinessFinance from "@/pages/business";
import ForecastingAndHealth from "@/pages/forecasting";
import AdminPanel from "@/pages/admin";
import LoginPage from "@/pages/auth/LoginPage";
import RegisterPage from "@/pages/auth/RegisterPage";

class TestErrorBoundary extends React.Component<
  { children: React.ReactNode; routeName: string },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, errorMsg: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMsg: error?.message || "Unknown render error" };
  }
  render() {
    if (this.state.hasError) {
      return <div data-testid="route-crash">{`${this.props.routeName}: ${this.state.errorMsg}`}</div>;
    }
    return this.props.children;
  }
}

beforeEach(() => {
  const mkRes = (body: any, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  global.fetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/users/me") || url.includes("/auth/me")) {
      return Promise.resolve(
        mkRes({
          success: true,
          data: {
            user: {
              id: "qa-user-1",
              name: "QA Analyst",
              email: "qa@taxgenie.in",
              isEmailVerified: true,
            },
          },
        })
      );
    }
    if (url.includes("/rules")) {
      return Promise.resolve(
        mkRes({
          success: true,
          data: {
            taxYear: "2026-27",
            cess: 4,
            newRegime: { standardDeduction: 75000, rebate: { incomeLimit: 1200000, maxRebate: "full" }, slabs: [] },
            oldRegime: {
              standardDeduction: 50000,
              rebate: { incomeLimit: 500000, maxRebate: 12500 },
              slabsByAge: { below60: [], senior: [], superSenior: [] },
              deductionLimits: {
                sec80C: 150000,
                sec80CCD1B: 50000,
                sec80D_selfFamily: { normal: 25000, senior: 50000 },
                sec80D_parents: { normal: 25000, senior: 50000 },
                homeLoanInterestSelfOccupied: 200000,
              },
              hra: { metroPercent: 50, nonMetroPercent: 40, rentMinusBasicPercent: 10 },
            },
          },
        })
      );
    }
    if (url.includes("/gst/meta")) {
      return Promise.resolve(
        mkRes({
          success: true,
          data: {
            rules: { supportedRates: [0, 5, 18, 40], defaultRate: 18 },
            states: [{ code: "27", name: "Maharashtra" }],
          },
        })
      );
    }
    if (url.includes("/gst/dashboard")) {
      return Promise.resolve(
        mkRes({
          success: true,
          data: {
            filingPeriod: "All Periods",
            totalSales: 0,
            totalPurchases: 0,
            outputGst: 0,
            inputGst: 0,
            confirmedItc: 0,
            potentialItc: 0,
            netGstLiability: 0,
            invoiceStatusCounts: { draft: 0, issued: 0, paid: 0, cancelled: 0 },
            reconciliationCounts: { confirmed: 0, exactMatched: 0, partialMatched: 0, missingIn2b: 0, unmatched: 0 },
          },
        })
      );
    }
    if (url.includes("/sales-register") || url.includes("/gst/registers") || url.includes("/documents") || url.includes("/calculations") || url.includes("/customers") || url.includes("/conversations") || url.includes("/report")) {
      return Promise.resolve(mkRes({ success: true, data: [] }));
    }
    if (url.includes("/invoices")) {
      return Promise.resolve(mkRes({ success: true, data: { invoices: [], total: 0, totalPages: 1 } }));
    }
    if (url.includes("/capital-gains")) {
      return Promise.resolve(mkRes({ success: true, data: { transactions: [], summary: null } }));
    }
    if (url.includes("/tds")) {
      return Promise.resolve(mkRes({ success: true, data: null }));
    }
    return Promise.resolve(mkRes({ success: true, data: {} }));
  }) as any;
});

const PAGES: Array<{ name: string; path: string; component: React.ReactElement }> = [
  { name: "LandingPage", path: "/landing", component: <LandingPage /> },
  { name: "LoginPage", path: "/login", component: <LoginPage /> },
  { name: "RegisterPage", path: "/register", component: <RegisterPage /> },
  { name: "Dashboard", path: "/overview", component: <Dashboard /> },
  { name: "IncomeTaxPage", path: "/income-tax", component: <IncomeTaxPage /> },
  { name: "ResultPage", path: "/income-tax/result", component: <ResultPage /> },
  { name: "IncomeBreakdownPage", path: "/income-tax/breakdown", component: <IncomeBreakdownPage /> },
  { name: "DeductionsPage", path: "/income-tax/deductions", component: <DeductionsPage /> },
  { name: "HistoryPage", path: "/income-tax/history", component: <HistoryPage /> },
  { name: "TaxOptimizer", path: "/tax-optimizer", component: <TaxOptimizer /> },
  { name: "GstCalculatorPage", path: "/gst", component: <GstCalculatorPage /> },
  { name: "GstDashboardPage", path: "/gst/dashboard", component: <GstDashboardPage /> },
  { name: "GstRegistersPage", path: "/gst/purchase-register", component: <GstRegistersPage /> },
  { name: "GstReconciliationPage", path: "/gst/reconciliation", component: <GstReconciliationPage /> },
  { name: "InvoiceListPage", path: "/invoices", component: <InvoiceListPage /> },
  { name: "InvoiceBuilderPage", path: "/invoices/new", component: <InvoiceBuilderPage /> },
  { name: "CustomersPage", path: "/invoices/customers", component: <CustomersPage /> },
  { name: "BusinessProfilePage", path: "/invoices/settings", component: <BusinessProfilePage /> },
  { name: "AiAdvisor", path: "/ai-advisor", component: <AiAdvisor /> },
  { name: "DeadlinesPage", path: "/deadlines", component: <DeadlinesPage /> },
  { name: "LearnPage", path: "/learn", component: <LearnPage /> },
  { name: "TaxDocuments", path: "/tax-documents", component: <TaxDocuments /> },
  { name: "CapitalGainsPage", path: "/capital-gains", component: <CapitalGainsPage /> },
  { name: "TdsPage", path: "/tds", component: <TdsPage /> },
  { name: "Reports", path: "/reports", component: <Reports /> },
  { name: "ProfilePage", path: "/account/profile", component: <ProfilePage /> },
  { name: "Transactions", path: "/transactions", component: <Transactions /> },
  { name: "BusinessFinance", path: "/business", component: <BusinessFinance /> },
  { name: "ForecastingAndHealth", path: "/forecasting", component: <ForecastingAndHealth /> },
  { name: "AdminPanel", path: "/admin", component: <AdminPanel /> },
];

describe("QA Smoke Check — Every Application Route Renders Without Crashing", () => {
  it("renders all 30 page routes inside Providers without throwing", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const page of PAGES) {
      const { queryByTestId, unmount } = render(
        <Provider store={store}>
          <ThemeProvider>
            <MemoryRouter initialEntries={[page.path]}>
              <AuthProvider>
                <TestErrorBoundary routeName={page.name}>{page.component}</TestErrorBoundary>
              </AuthProvider>
            </MemoryRouter>
          </ThemeProvider>
        </Provider>
      );
      await new Promise((r) => setTimeout(r, 40));
      await waitFor(() => {
        const crash = queryByTestId("route-crash");
        if (crash) {
          throw new Error(`CRASH on ${page.name}: ${crash.textContent}`);
        }
      });
      unmount();
    }
    const reactCrashes = errSpy.mock.calls.filter((args) =>
      String(args[0] || "").includes("The above error occurred")
    );
    errSpy.mockRestore();
    expect(reactCrashes).toHaveLength(0);
  }, 45000);

  it("renders AppLayout shell cleanly", async () => {
    const { container, unmount } = render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/overview"]}>
            <AuthProvider>
              <TestErrorBoundary routeName="AppLayout">
                <AppLayout />
              </TestErrorBoundary>
            </AuthProvider>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );
    expect(container.querySelector("[data-testid='route-crash']")).toBeNull();
    unmount();
  });
});
