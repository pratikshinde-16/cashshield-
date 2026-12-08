# CashShield — 60-Day Cash-Flow Survival & Working Capital Rescue Engine for Indian MSMEs

> **Detect hidden liquidity crashes before payroll or EMI defaults—and compute the cheapest rupee-cost rescue plan in milliseconds.**

---

## 1. Domain & Vertical

- **Industry / Vertical:** Industrial B2B Manufacturing & MSME Financial Operations (Working Capital Optimization)
- **Geography & Regulatory Context:** India (GST GSTR-3B 20th-of-month remittance cycle, Indian Numbering System `₹` / Lakhs / Crores, MSMED Act 2006 Sections 15–16, and Income Tax Act Section 43B(h))

---

## 2. Problem Identified: The "Profitable Bankruptcy" Trap

Indian Micro, Small, and Medium Enterprises (MSMEs) routinely experience acute short-term cash crunches despite healthy order books and accounting profitability. Corporate and institutional buyers frequently settle B2B invoices 30 to 120 days past nominal due dates, while fixed operational and statutory commitments—staff payroll, industrial shed rent, machinery loan EMIs, and monthly GST remittances—debit on rigid calendar dates.

Traditional accounting tools forecast liquidity using nominal invoice due dates, creating a dangerous illusion of solvency until days before payroll or bank NACH/EMI bounces occur.

### Statutory & Industry Context

- **Delayed Payments Lock-Up:** Across Indian B2B supply chains, lakhs of crores of working capital remain locked in overdue MSME receivables (tracked publicly on the [MSME Samadhaan Portal](https://samadhaan.msme.gov.in/)).
- **MSMED Act, 2006 (Sections 15 & 16):** Mandates buyer payment within **15 days** (if no written credit agreement exists) or **maximum 45 days** (with a written agreement). Overdue balances attract statutory compound interest with monthly rests at **3× the RBI Bank Rate** ([Ministry of MSME](https://msme.gov.in/)).
- **Income Tax Act, 1961 — Section 43B(h):** Disallows tax deduction for buyers on purchases from Udyam-registered **Micro and Small** enterprises if payment is delayed beyond the Section 15 statutory window ([Income Tax Department of India](https://www.incometaxindia.gov.in/)).

---

## 3. Target Audience & Primary Persona

- **Primary Users:** MSME founders, plant directors, and finance controllers at ₹2 Cr–₹50 Cr annual turnover manufacturing, packaging, component, and B2B trading businesses.
- **Pre-Loaded Persona:** **Sahyadri Precision Packaging Pvt. Ltd.** (Chakan MIDC Phase II, Pune, Maharashtra), an Udyam-registered Small Enterprise managing ₹4.15L opening bank cash, recurring factory payroll/rent/EMI commitments, and 5 corporate buyers spanning Grades A–D.

---

## 4. Proposed Solution & Key Capabilities

CashShield is a 100% deterministic, zero-backend, browser-resident financial survival cockpit organized into **3 focused tabs**:

1. **Cash Radar (Tab 1):**
   - **60-Day Survival Projection Chart:** Compares **Expected Cash Flow** (due dates, green dashed line) against **Realistic Cash Flow** (adjusted for each buyer's trailing payment delay, crimson solid line), overlaid with ₹0 Solvency, live Safety Buffer floor, Cash Crunch pin, and 20th-of-month Net GST markers.
   - **1-Click Stress-Test Simulator:** Non-destructively stress-tests *Base Reality*, *Top Buyer +15d Late*, and *Accept New ₹8L Order* (₹3L Day-3 raw-material outflow vs. ₹8L Day-52 inflow).
   - **Live Safety Buffer Slider:** Adjusts buffer threshold from `₹0` to `₹5,00,000` in real time.
   - **Buyer Grading (A–D) & Concentration Risk Engine:** Flags single-buyer exposure `>= 40%` and surfaces Grade C/D receivable concentration.

2. **Rescue Planner & Section 43B(h) Shield (Tab 2):**
   - **Cheapest Rescue Plan Optimizer:** Evaluates early-payment invoice discounts (`1.5%` / `2.5%`) and deferrable supplier bills (`50%` split or `100%` deferral) to restore the Safety Buffer at minimum rupee cost.
   - **Hard Obligation Guardrails:** Payroll, rent, loan EMIs, and statutory GST are locked and never deferred.
   - **Cost of Doing Nothing vs. Rescue ROI:** Quantifies emergency 24% p.a. bridge credit interest, EMI bounce fees (`₹2,500 + 2%`), and GST late interest (`18% p.a. + ₹50/day`) against exact rescue costs.
   - **Manual Lever Simulation & Print/PDF Report:** Toggle individual discounts/splits live, download sanitized 60-day CSVs, or print an executive A4 rescue action plan.
   - **MSME Section 43B(h) Shield & Message Composer:** Enforces Udyam Micro/Small eligibility guardrails, calculates Section 16 monthly-compounded interest (`3 × RBI Bank Rate`), and generates 1-click copyable **WhatsApp** and **Email** drafts in *Polite*, *Firm*, and *Formal 43B(h)* tones.

3. **Ledger & Data Manager (Tab 3):**
   - **Editable Business Parameters & Inline CRUD:** Manage bank cash, safety buffer, Udyam category, monthly ITC, RBI bank rate, buyers, invoices, and bills with persistent `localStorage` state (`cashshield_state_v1`).
   - **Validated CSV Import & Export:** Drag-and-drop CSV ingestion with row-level Zod error reporting, 2 MB file size guard, and RFC-4180 + formula-injection sanitization (`=`, `+`, `-`, `@` neutralized).

---

## 5. Architecture & Decision Logic

- **Pure Engine Isolation:** Every module under `src/engine/` is pure TypeScript with zero React, DOM, or browser API dependencies, accepting an injected `referenceDate` (`YYYY-MM-DD`) for complete determinism.
- **60-Day Forecast (`src/engine/forecast.ts`):** Generates 61 daily points (`dayIndex 0..60`). Recurring monthly bills clamp safely to calendar month-end (e.g., 28/29/30/31). Net GST on the 20th computes `max(0, Output GST from preceding month − Monthly ITC)`.
- **Bounded Rescue Optimizer (`src/engine/rescue.ts`):** Ranks candidate targets by trough-window liquidity impact per rupee cost, caps search to the top 10 highest-impact targets, and runs bounded branch-and-bound DFS (max 120,000 nodes, `< 20ms` runtime) with hierarchical fallbacks (`full_buffer` → `solvency_only` → `partial` → `not_needed`).
- **Buyer Grading (`src/engine/risk.ts`):** `A` (`<= 5d`), `B` (`6–15d`), `C` (`16–30d`), `D` (`> 30d`).
- **Section 43B(h) Math (`src/engine/compliance43bh.ts`):**

$$\text{Section 16 Interest} = P \times \left(\left(1 + \frac{3 \times \text{RBI\_Rate}}{12}\right)^{\frac{\text{overdueDays}}{30}} - 1\right)$$

---

## 6. Technology Stack & Folder Structure

- **Frontend:** Vite 6 + React 18 + TypeScript (`strict: true`)
- **Styling:** Tailwind CSS 3 + Print Stylesheet (`@media print`)
- **Charts & Icons:** Recharts + Lucide React
- **Validation & Testing:** Zod + Vitest

```text
src/
├── engine/
│   ├── constants.ts          # Statutory, financial, grading, and CSV safety caps
│   ├── types.ts              # Strict domain TypeScript interfaces
│   ├── formatters.ts         # en-IN currency, compact INR, UTC ISO date helpers
│   ├── forecast.ts           # 60-day daily projection, Net GST (20th), crunch detection
│   ├── rescue.ts             # Bounded rescue optimizer, doing-nothing cost, manual applier
│   ├── risk.ts               # Buyer A-D grading, concentration risk, plain-English summary
│   ├── compliance43bh.ts     # Udyam Micro/Small 43B(h) checker, Sec 16 interest, drafts
│   ├── validation.ts         # Zod schemas, prototype-pollution guard, CSV import/export
│   └── scenarios.ts          # Non-destructive stress-test scenario transformers
├── hooks/
│   └── useCashShield.ts      # Central state, safe localStorage sync, memoized derivations
├── utils/
│   └── download.ts           # Sanitized Blob download helper with URL revocation
├── data/
│   └── sampleBusiness.ts     # Sahyadri Precision Packaging Pvt. Ltd. dataset
├── components/
│   ├── radar/                # KpiStrip, ScenarioControls, SurvivalChart, BuyerScorecard
│   ├── rescue/               # RescueHeroBar, RoiComparisonCards, RescueLeversPanel, 43B(h)
│   ├── ledger/               # BusinessParamsForm, CsvManagerPanel, CRUD ledger tables
│   ├── ErrorBoundary.tsx     # Crash guard with localStorage reset recovery
│   ├── HeaderNav.tsx         # Header, WAI-ARIA 3-tab navigation, Udyam badge
│   ├── ExecutiveBanner.tsx   # Live status alert + plain-English summary + CTA
│   ├── CashRadarTab.tsx      # Tab 1 orchestration
│   ├── RescuePlannerTab.tsx  # Tab 2 orchestration
│   ├── LedgerTab.tsx         # Tab 3 orchestration
│   ├── PrintableReport.tsx   # Clean print/PDF executive rescue report
│   └── ui/Primitives.tsx     # Accessible Card, Badge, Modal, and Toast components
└── tests/                    # 33 Vitest unit tests covering all engine modules & security
```

---

## 7. Local Setup, Running & Testing

```bash
# 1. Install dependencies
npm install

# 2. Run the Vitest unit test suite (33 tests across 6 suites)
npm test

# 3. Run ESLint static analysis (0 errors, 0 warnings)
npm run lint

# 4. Run TypeScript type check & production build
npm run build

# 5. Start the local development server
npm run dev
```

---

## 8. Usage Walkthrough & Visual Placeholders

1. **Open Cash Radar:** Inspect *Sahyadri Precision Packaging Pvt. Ltd.* immediately—Expected cash stays above the `₹1,00,000` safety buffer while Realistic cash hits a crunch between Days 10–30.
2. **Stress-Test Liquidity:** Toggle *Top Buyer +15d Late* or *Accept New ₹8L Order* and drag the Safety Buffer slider to observe real-time shifts.
3. **Run Cheapest Rescue:** Click **Run Cheapest Rescue** to compute the minimum-cost combination of early-pay discounts and supplier deferrals, then view the blue Post-Rescue overlay on the chart.
4. **Enforce Section 43B(h):** Select overdue invoices in the **Rescue Planner & 43B(h) Shield** tab to copy ready-to-send WhatsApp/Email payment reminders.
5. **Import Your Own Data:** Switch to **Ledger & Data Manager** to download CSV templates, upload invoices/bills, or export your 60-day cash forecast.

### Screenshot & Deployment Placeholders

- **Live Deployment URL:** `[https://cashshield.vercel.app]`

---

## 9. Assumptions & Limitations

- Buyer payment delays are modeled deterministically from each buyer's trailing 3 settled invoices (`avgDelayDays`).
- Emergency short-term working capital in *Cost of Doing Nothing* is benchmarked at `24% p.a.` (minimum 30-day lender lock-in), EMI bounces at `₹2,500 + 2%`, and late GST at `18% p.a. + ₹50/day`.
- Default RBI Bank Rate is set to `6.75%` (editable in Ledger settings) for Section 16 statutory interest (`3 × RBI Bank Rate`).
- All data persists locally in the user's browser `localStorage` (`cashshield_state_v1`) with zero external backend transmission.

---

## 10. Future Scope

- Direct read-only connectors for **TallyPrime**, **Zoho Books**, and **GSTN GSTR-1/2B** APIs.
- Automated bank statement / Account Aggregator reconciliation.
- TReDS invoice discounting marketplace rate comparison and multi-entity RBAC authentication.

---

## 11. Security & Quality Engineering

- **Zero-Secret Client Architecture & HTTP Security Headers:** All calculations run locally in the browser with zero backend keys or external font CDNs; production deployments enforce `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` via `vercel.json` (documented in `SECURITY.md`).
- **Storage & CSV Hardening:** Browser persistence (`cashshield_state_v1`) strips `__proto__`, `constructor`, and `prototype` keys before strict Zod validation, while CSV imports/exports enforce `.csv`/MIME checks, 2 MB / 2,000-row / 120-char limits, sanitized download filenames, and whitespace/tab-aware CSV formula-injection neutralization.
- **Accessibility & Engineering Rigor:** Meets WCAG 2.1 AA with skip-to-content navigation, WAI-ARIA keyboard-navigable tabs, live status regions, chart milestone summary tables, `prefers-reduced-motion` support, strict TypeScript + ESLint (`0` errors/warnings), and 33 Vitest unit tests.
