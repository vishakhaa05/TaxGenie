import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { clerkMiddleware } from "@clerk/express";
import { Env } from "./src/config/env.config";
import { HTTPSTATUS } from "./src/config/http.config";
import { errorHandler } from "./src/middlewares/errorHandler.middleware";
import { asyncHandler } from "./src/middlewares/asyncHandler.middleware";
import { requireAuth } from "./src/middlewares/security.middleware";
import connctDatabase from "./src/config/database.config";
import webhookRoutes from "./src/routes/webhook.routes";
import userRoutes from "./src/routes/user.routes";
import calculationRoutes from "./src/routes/calculation.routes";
import dashboardRoutes from "./src/routes/dashboard.routes";
import transactionRoutes from "./src/routes/transaction.routes";
import { initializeCrons } from "./src/cron/index";
import reportRoutes from "./src/routes/report.routes";
import { getDateRange } from "./src/utils/date";
import analyticsRoutes from "./src/routes/analytics.routes";
import taxRoutes from "./src/routes/tax.routes";
import gstRoutes from "./src/routes/gst.routes";
import rulesRoutes from "./src/routes/rules.routes";
import aiAdvisorRoutes from "./src/routes/ai-advisor.routes";
import subscriptionRoutes from "./src/routes/subscription.routes";
import businessProfileRoutes from "./src/routes/business-profile.routes";
import customerRoutes from "./src/routes/customer.routes";
import invoiceRoutes from "./src/routes/invoice.routes";
import taxProfileRoutes from "./src/routes/tax-profile.routes";
import documentsRoutes from "./src/routes/documents.routes";
import capitalGainsRoutes from "./src/routes/capital-gains.routes";
import tdsRoutes from "./src/routes/tds.routes";
import reportsExportRoutes from "./src/routes/reports-export.routes";

export const app = express();
const BASE_PATH = Env.BASE_PATH;

app.use(helmet({ contentSecurityPolicy: false }));

const allowedOrigins = new Set(
  [
    Env.FRONTEND_ORIGIN,
    ...Env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean),
    ...(Env.NODE_ENV !== "production"
      ? ["http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173"]
      : []),
  ].filter(Boolean)
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS origin not allowed`), false);
    },
    credentials: true,
  })
);

// Clerk webhooks must be mounted BEFORE express.json() so raw request body is preserved for Svix verification
app.use(`${BASE_PATH}/webhooks`, webhookRoutes);

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Attach Clerk session context (req.auth / getAuth(req)) globally
if (process.env.CLERK_SECRET_KEY) {
  app.use(clerkMiddleware());
} else if (process.env.NODE_ENV === "production") {
  throw new Error("CLERK_SECRET_KEY environment variable is required in production");
}

// Rate limiters
const publicEngineLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many calculation requests. Please try again after 15 minutes.",
    },
  },
});

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many API requests. Please try again later.",
    },
  },
});

app.get(
  "/",
  asyncHandler(async (_req: Request, res: Response, _next: NextFunction) => {
    res.status(HTTPSTATUS.OK).json({
      success: true,
      service: "TaxGenie API Engine",
      version: "2.0.0",
      status: "operational",
    });
  })
);

// Public Calculation Engine & Rules Routes (work without login)
app.use(`${BASE_PATH}/rules`, publicEngineLimiter, rulesRoutes);
app.use(`${BASE_PATH}/tax`, publicEngineLimiter, taxRoutes);
app.use(`${BASE_PATH}/gst`, publicEngineLimiter, gstRoutes);

// Protected Feature Routes (enforced via Clerk getAuth)
app.use(`${BASE_PATH}/user`, apiRateLimiter, userRoutes);
app.use(`${BASE_PATH}/users`, apiRateLimiter, userRoutes);
app.use(`${BASE_PATH}/calculations`, apiRateLimiter, calculationRoutes);
app.use(`${BASE_PATH}/dashboard`, apiRateLimiter, dashboardRoutes);
app.use(`${BASE_PATH}/tax-profile`, apiRateLimiter, taxProfileRoutes);
app.use(`${BASE_PATH}/documents`, apiRateLimiter, documentsRoutes);
app.use(`${BASE_PATH}/capital-gains`, apiRateLimiter, capitalGainsRoutes);
app.use(`${BASE_PATH}/tds`, apiRateLimiter, tdsRoutes);
app.use(`${BASE_PATH}/reports`, apiRateLimiter, reportsExportRoutes);
app.use(`${BASE_PATH}/business-profile`, apiRateLimiter, businessProfileRoutes);
app.use(`${BASE_PATH}/customers`, apiRateLimiter, customerRoutes);
app.use(`${BASE_PATH}/invoices`, apiRateLimiter, invoiceRoutes);
app.use(`${BASE_PATH}/transaction`, apiRateLimiter, requireAuth, transactionRoutes);
app.use(`${BASE_PATH}/report`, apiRateLimiter, requireAuth, reportRoutes);
app.use(`${BASE_PATH}/analytics`, apiRateLimiter, requireAuth, analyticsRoutes);
app.use(`${BASE_PATH}/ai-advisor`, apiRateLimiter, aiAdvisorRoutes);
app.use(`${BASE_PATH}/subscription`, apiRateLimiter, requireAuth, subscriptionRoutes);

app.use(errorHandler);

if (process.env.NODE_ENV !== "test") {
  getDateRange("lastMonth");

  app.listen(Env.PORT, async () => {
    await connctDatabase();

    if (Env.NODE_ENV === "development") {
      await initializeCrons();
    }

    console.log(`Server is running on port ${Env.PORT} in ${Env.NODE_ENV} mode`);
  });
}

export default app;
