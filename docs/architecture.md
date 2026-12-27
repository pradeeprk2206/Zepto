# Zippto Night Owl – System Architecture

## Hybrid MERN + Python Analytics Architecture
- **Frontend (`client/`)**: React 18 + Vite + Tailwind CSS + Framer Motion + Recharts + Lucide Icons. 11 enterprise BI pages sharing global filters (City, Hour Band, Week) and live dataset version provenance.
- **Backend API (`server/`)**: Node.js + Express.js REST controller managing authentication (JWT), dataset ZIP uploads (`multer`), processing jobs, report exports, AI conversation history (MongoDB with seamless local store fallback), and orchestrating Python analytical endpoints.
- **Analytics Engine (`analytics-engine/`)**: Python 3.12 + FastAPI + Pandas + NumPy + SciPy + SQLite/PostgreSQL. Performs M1 cleaning, order-level unit economics, SQL query execution for the 12 business questions, user-level ITT experiment significance testing, cohort retention, 4-week demand forecasting, and read-only Text-to-SQL AI querying.
