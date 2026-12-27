# Zippto Night Owl – AI-Powered Business Intelligence & Night Delivery Profitability Platform

Enterprise BI and Decision Support Platform built with **MERN Stack (React, Vite, Tailwind CSS, Express.js, MongoDB)** + **Python Analytics Engine (FastAPI, Pandas, NumPy, SciPy, SQLite/PostgreSQL)** + **Controlled Text-to-SQL Gen AI**.

## Core Capabilities (11 Interactive BI Modules)
1. **Executive Overview** – 6 dataset-driven KPIs, 16-week order/GMV/revenue trends, hourly distribution, city margin comparison, and experiment readout.
2. **Data Quality Center (M1)** – Automated extraction, UTC→IST normalization (`102,224` rows), city canonicalization, deduplication (`3,702` rows), test exclusion (`900` orders), refund parent-order linkage (`10,005` rows), before/after inspector, and Cleaning Audit modal.
3. **Order Analytics** – Cross-filterable weekly/city/hour charts, promo breakdown, and Day-of-Week × Hour demand heatmap.
4. **Night Profitability (M2)** – Order-level unit economics ($CM_i = NR_i - R_i - P_i - S_i$), store-night fixed cost allocation (₹2,300/store/night across all 896 store-nights), city/store/hour breakdown, and order-level drill-down.
5. **Experiment Lab (M4)** – User-level Intention-to-Treat (ITT) across all 42,000 assigned users, SRM/randomization balance checks, 95% confidence intervals, p-values, and 8-week novelty-effect tracking.
6. **Customer Intelligence** – Repeat rates, frequency buckets, night vs non-night daytime comparison (with observational caveat), and weekly cohort retention heatmap.
7. **Demand Forecasting** – 4-week future night demand predictions (W17–W20) comparing Holt Exponential Smoothing, Linear Trend, and Moving Average with holdout MAE/RMSE/MAPE and rider staffing estimates.
8. **AI Data Assistant** – Controlled read-only Text-to-SQL (`SELECT` only) + SQL Explorer returning verified tables, charts, and zero-hallucination explanations.
9. **Business Questions (M3)** – All 12 challenge questions executed live via SQL with expandable query viewer and CSV export.
10. **Reports & CFO Memo (M6)** – Printable/PDF one-page CFO Decision Memo with 3 verified evidence points, risks, 30-day action plan, and CSV/JSON exports.
11. **Data Management** – ZIP dataset upload, reprocessing jobs, and reproducible version provenance.

## Quick Start (Local)
1. **Python Analytics Engine** (port `8000`):
   ```bash
   cd analytics-engine
   uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
2. **Express API Gateway** (port `5000`):
   ```bash
   cd server
   npm start
   ```
3. **React Frontend** (port `5173`):
   ```bash
   cd client
   npm run dev
   ```
