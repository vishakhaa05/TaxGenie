# 🧞 TaxGenie AI — Indian Tax, GST & Financial Intelligence Platform

**TaxGenie AI** is a full-stack MERN + TypeScript + Vite platform for Indian Income Tax planning, deterministic tax computation, document extraction & verification, GST invoicing, GSTR-2B ITC reconciliation, Capital Gains tracking, TDS credit management, and financial reporting.

---

## ✨ Implemented Features

### 🏛️ 1. Income Tax Engine & Optimiser (`/income-tax`, `/tax-optimizer`)
* **Multi-Year Versioned Tax Rules (`2026-27`, `2025-26`, `2024-25`)**: Version-controlled statutory slabs, standard deductions, rebates (Section 87A + marginal relief), surcharge + marginal relief, 4% health & education cess, and residential status checks (`resident`, `rnor`, `nonResident`).
* **9-Head Income & Full Deductions**: Supports Salary, House Property, Business, Professional, STCG (111A), LTCG (112A), Interest, Dividend, Foreign income, plus Sections `80C`, `80CCD(1B)`, `80CCD(2)` (both regimes), `80D`, `80E`, `80G`, `80TTA/80TTB`, `24(b)`, and `10(13A)` HRA.
* **Intelligent Tax Optimiser**: Interactive what-if sliders running deterministic re-calculations across baseline and alternative deduction scenarios with structured eligibility cards and official tax citations.

### 🤖 2. AI Tax Assistant (`/ai-advisor`)
* **Gemini Tool/Function Calling (`@google/genai`)**: Server-side integration calling TaxGenie's deterministic Income Tax, GST, and Statutory Deadlines engines instead of free-form LLM math.
* **Streaming & Persistent Threads**: Real-time SSE streaming chat with multi-turn MongoDB/local persistence, rule citations, copy/new-chat controls, and explicit `aiDocumentConsent` privacy gating.

### 📂 3. Document Intelligence (`/tax-documents`)
* **Multi-Format Upload**: Drag-and-drop PDF, JPG, JPEG, PNG, CSV, XLS, and XLSX (10 MB max) with file signature verification and SHA-256 duplicate detection.
* **Human-in-the-Loop Verification**: Extraction pipeline tracks status (`uploading → processing → extracting → validating → review_required → completed`) and always requires user review/confirmation before syncing verified TDS or salary figures.

### 🧾 4. GST Workspace, Invoicing & ITC Reconciliation (`/gst`, `/gst/dashboard`, `/gst/reconciliation`, `/invoices`)
* **Integer-Paise GST Engine**: Exact CGST+SGST / IGST calculations (0%, 5%, 18%, 40%), GSTIN Mod-36 checksum validation, sequential PDF tax invoices / bills of supply, customer ledger, and CSV export.
* **Sales & Purchase Registers + GSTR-2B Reconciliation**: Normalizes invoice numbers, identifies exact matches, partial value/tax mismatches, missing-in-2B/missing-in-books items, and duplicates — separating suggested matches from user-confirmed ITC claims.
* **HSN/SAC Helper**: Advisory lookup clearly flagged as non-authoritative for manual verification.

### 📈 5. Capital Gains, TDS & Reports (`/capital-gains`, `/tds`, `/reports`)
* **Capital Gains & VDA**: Asset-class holding period rules (Equity 111A/112A with ₹1.25L exemption, Property, Debt MF, F&O, and VDA u/s 115BBH 30% flat with disallowed loss set-off) + STCL/LTCL carry-forward.
* **TDS Credit Reconciliation**: Tracks Section 192/194A/194C/194I/194J/194S deductions, validates TAN format, compares Form 26AS credits, and syncs confirmed credits to Tax Profile.
* **Comprehensive Exports**: Compiles saved Tax Profile, Income Tax computations, Capital Gains, TDS, GST summary, and document status into downloadable **PDF**, **CSV** (formula-injection protected), and **XLSX** workbooks.

---

## 🛠️ Technology Stack
* **Frontend**: React 19, Vite 6, TypeScript, Redux Toolkit / RTK Query, React Router v7, Tailwind CSS, Radix UI, Recharts, Framer Motion, Vitest.
* **Backend**: Node.js, Express 5, TypeScript, MongoDB (Mongoose ODM + local JSON store fallback), JWT + httpOnly Cookie + CSRF Middleware, `@google/genai`, `pdfkit`, `pdf-parse`, `xlsx`, `zod`, `helmet`, `express-rate-limit`, Vitest + Supertest.

---

## 🚀 Setup & Running Locally

### Prerequisites
* Node.js v20+
* MongoDB (optional locally; automatic isolated JSON persistence fallback activates if `MONGO_URI` is offline)

### Environment Variables
Copy `Backend/.env.example` to `Backend/.env` and `Client/.env.example` to `Client/.env`:
- **Backend required/optional keys**: `PORT`, `BASE_PATH`, `MONGO_URI` / `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_ORIGIN`, `SMTP_*` / `RESEND_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLOUDINARY_*`.
- **Client keys**: `VITE_API_URL`, `VITE_REDUX_PERSIST_SECRET_KEY`.

### Install & Run
```bash
# 1. Backend
cd Backend
npm install
npm run dev

# 2. Frontend
cd ../Client
npm install --legacy-peer-deps
npm run dev
```

### Build & Test Verification
```bash
# Backend type-check & test suite
cd Backend
npm run build && npm test

# Frontend type-check, production bundle & test suite
cd Client
npm run build && npm test
```

---

## ⚠️ Compliance & Scope Notice
TaxGenie AI provides **computational estimates and educational decision support** based on versioned statutory rules. **Consult a qualified Chartered Accountant before formal filing.** Official ITR submission (Income Tax e-Filing portal), GSTR-1/3B/2B portal filing (GSTN APIs), and quarterly Form 24Q/26Q TRACES submissions require authorized government portal integration and are not performed directly by this application.
