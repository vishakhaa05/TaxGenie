# TaxGenie AI — Indian Tax, GST & Financial Intelligence Platform

**TaxGenie AI** is a full-stack MERN + TypeScript + Vite platform for Indian Income Tax planning, deterministic tax computation, document extraction & verification, GST invoicing, GSTR-2B ITC reconciliation, Capital Gains tracking, TDS credit management, and financial reporting, powered by **Clerk Authentication**.

---

## Project Structure

```text
TaxGenie/
├── frontend/     # React 19 + Vite + TypeScript + @clerk/react
├── backend/      # Express 5 + TypeScript + Mongoose + @clerk/express
├── .gitignore
└── README.md
```

---

## Implemented Features

* **Clerk Authentication & Webhook Sync**: `@clerk/react` (`<ClerkProvider>`, `<SignIn />`, `<SignUp />`, `<UserButton />`, `<Show>`) on frontend; `@clerk/express` (`clerkMiddleware()`, `getAuth(req)`, `verifyWebhook(req)`) on backend syncing `user.created`, `user.updated`, and `user.deleted` into `User.clerkUserId` idempotently.
* **Income Tax Engine & Optimiser (`/income-tax`, `/tax-optimizer`)**: Versioned statutory rules (`2026-27`, `2025-26`, `2024-25`), 9 income heads, full deductions (`80C`, `80CCD`, `80D`, `80E`, `80G`, `80TTA/TTB`, `24(b)`, `10(13A)` HRA), and what-if optimisation.
* **AI Tax Assistant (`/ai-advisor`)**: Server-side Gemini function calling invoked against deterministic tax/GST/deadline engines with persistent user-isolated threads.
* **Document Intelligence (`/tax-documents`)**: Drag-and-drop PDF/image/CSV/XLSX extraction with file-signature checks, duplicate detection, and mandatory human review before profile sync.
* **GST Workspace, Invoicing & ITC Reconciliation (`/gst`, `/gst/dashboard`, `/gst/reconciliation`, `/invoices`)**: Integer-paise GST engine, GSTIN Mod-36 validation, sequential PDF tax invoices/bills of supply, sales & purchase registers, GSTR-2B matching, and CSV/PDF/XLSX exports.
* **Capital Gains, TDS & Reports (`/capital-gains`, `/tds`, `/reports`)**: Asset-class capital gains & VDA u/s 115BBH, TDS reconciliation, and downloadable reports.

---

## Prerequisites

* **Node.js `>= 20.9.0`** (required by `@clerk/express` and `@clerk/react`)
* **MongoDB** (MongoDB Atlas or local MongoDB; local JSON fallback exists in `backend/data/` for development)
* **Clerk Account** ([dashboard.clerk.com](https://dashboard.clerk.com))

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`:

### `backend/.env`
* `PORT=8000`
* `NODE_ENV=development` (or `production`)
* `BASE_PATH=/api`
* `MONGO_URI` — MongoDB connection string
* `FRONTEND_ORIGIN` — Strict CORS origin (e.g. `http://localhost:5173` locally or `https://your-app.vercel.app` in production)
* `CLERK_PUBLISHABLE_KEY` — Clerk Publishable Key (`pk_...`)
* `CLERK_SECRET_KEY` — Clerk Secret Key (`sk_...`)
* `CLERK_WEBHOOK_SIGNING_SECRET` — Svix Webhook Signing Secret (`whsec_...`) from Clerk Webhooks
* Optional integrations: `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLOUDINARY_*`, `RESEND_*`

### `frontend/.env`
* `VITE_API_URL=http://localhost:8000/api`
* `VITE_CLERK_PUBLISHABLE_KEY=pk_test_...`

---

## Clerk Dashboard & Webhook Setup

1. Create an application in the [Clerk Dashboard](https://dashboard.clerk.com) and enable your preferred sign-in methods (Email + OTP code / Password / Social OAuth).
2. Copy the **Publishable Key** into both `frontend/.env` (`VITE_CLERK_PUBLISHABLE_KEY`) and `backend/.env` (`CLERK_PUBLISHABLE_KEY`), and the **Secret Key** into `backend/.env` (`CLERK_SECRET_KEY`).
3. Under **Clerk Dashboard → Webhooks → Add Endpoint**, point to:
   * Local (via tunnel such as ngrok): `https://<your-tunnel-url>/api/webhooks/clerk`
   * Production: `https://<your-backend-domain>/api/webhooks/clerk`
4. Subscribe to **`user.created`**, **`user.updated`**, and **`user.deleted`**, then copy the **Signing Secret** into `CLERK_WEBHOOK_SIGNING_SECRET`.

---

## Install, Run & Verify Locally

### 1. Backend
```bash
cd backend
npm install
npm run lint
npm run build
npm test
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install --legacy-peer-deps
npm run lint
npm run build
npm test
npm run dev
```

---

## Deployment

### Backend (Render / Railway / Fly.io)
* **Root Directory**: `backend`
* **Build Command**: `npm install && npm run build`
* **Start Command**: `npm start`
* **Required Env Vars**: `NODE_ENV=production`, `MONGO_URI`, `FRONTEND_ORIGIN=https://<your-frontend>.vercel.app`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, `GEMINI_API_KEY`, `CLOUDINARY_*`

### Frontend (Vercel)
* **Root Directory**: `frontend`
* **Build Command**: `npm run build`
* **Output Directory**: `dist`
* **Env Vars**: `VITE_API_URL=https://<your-backend-domain>/api`, `VITE_CLERK_PUBLISHABLE_KEY=pk_...`
* `frontend/vercel.json` is configured for SPA client-side routing (`/(.*) -> /index.html`).

---

## Compliance Notice
TaxGenie AI provides **computational estimates and educational decision support** based on versioned statutory rules. **Consult a qualified Chartered Accountant before formal filing.** Official ITR submission and GSTN portal filing require authorized government portal integration and are not performed directly by this application.
