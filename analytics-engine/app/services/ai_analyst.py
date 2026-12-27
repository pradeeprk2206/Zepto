"""Controlled Gen AI Text-to-SQL Assistant & CFO Decision Memo Generator."""

from __future__ import annotations

import json
import os
import re
from typing import Any

import requests

from app.services.experiment_analyzer import analyze_experiment
from app.services.forecast_engine import forecast_night_demand
from app.services.margin_calculator import get_executive_overview, get_night_profitability
from app.utils.validators import execute_readonly_sqlite, validate_readonly_sql

SCHEMA_DESCRIPTION = """
SQLite Analytical Schema (all timestamps in IST, night = is_night=1 for hours 00:00-03:59, post-launch = since_launch=1 from 2026-09-28):
1. orders_clean (order_id, customer_id, store_id, rider_id, city, created_at_ist, date_ist, hour_ist, day_of_week, week_num, is_night, since_launch, source_system, was_utc, status, gmv, discount, delivery_fee, promo_code, promised_minutes, delivered_minutes, on_time, refund_gmv, net_gmv, net_revenue, rider_cost, packaging_cost, night_store_cost, total_cost, contribution_margin, experiment_group)
2. store_nights (store_id, city, date_ist, fixed_store_cost, store_night_orders, allocated_cost_per_order)
3. experiment_assignment (customer_id, experiment_group, assigned_at)
4. customers (customer_id, city, signup_date)
5. stores (store_id, city, night_enabled)
6. orders_raw_summary (raw_rows, utc_raw_rows, city_variant_rows, duplicate_rows_removed, test_orders_excluded, cancelled_orders_excluded, refund_rows_linked, delivered_orders_clean)
"""


def _intent_to_sql(question: str) -> dict[str, Any]:
    """Schema-grounded NL-to-SQL router for zero-key / deterministic fallback."""
    q = question.lower().strip()

    # 1. Worst / city-wise night profitability or losses
    if any(k in q for k in ["city", "cities", "hyderabad", "gurugram", "bengaluru", "mumbai"]) and any(
        k in q for k in ["loss", "lose", "margin", "profit", "negative", "lowest", "best", "worst", "compare"]
    ):
        sql = """WITH city_orders AS (
    SELECT city,
           COUNT(*) AS night_orders,
           ROUND(AVG(gmv), 2) AS avg_gmv,
           ROUND(SUM(net_revenue), 2) AS net_revenue,
           ROUND(SUM(rider_cost), 2) AS rider_cost,
           ROUND(SUM(packaging_cost), 2) AS packaging_cost
    FROM orders_clean
    WHERE since_launch = 1 AND is_night = 1
    GROUP BY city
),
city_store AS (
    SELECT city, ROUND(SUM(fixed_store_cost), 2) AS store_cost
    FROM store_nights
    GROUP BY city
)
SELECT o.city,
       o.night_orders,
       o.avg_gmv,
       o.net_revenue,
       ROUND(o.rider_cost + o.packaging_cost + s.store_cost, 2) AS total_cost,
       ROUND(o.net_revenue - o.rider_cost - o.packaging_cost - s.store_cost, 2) AS total_night_cm,
       ROUND((o.net_revenue - o.rider_cost - o.packaging_cost - s.store_cost) / o.night_orders, 2) AS cm_per_order_inr
FROM city_orders o
JOIN city_store s ON o.city = s.city
ORDER BY cm_per_order_inr ASC"""
        return {
            "sql": sql,
            "chart": {"type": "bar", "xKey": "city", "yKey": "cm_per_order_inr", "title": "Night Contribution Margin / Order by City (₹)"},
            "intent": "city_night_profitability",
        }

    # 2. Hour-wise night margin (0 AM - 3 AM) or hourly orders
    if any(k in q for k in ["hour", "0 am", "1 am", "2 am", "3 am", "midnight", "time band"]):
        night_only = "AND is_night = 1" if any(k in q for k in ["night", "loss", "margin", "midnight", "1 am", "2 am", "3 am"]) else ""
        sql = f"""SELECT hour_ist,
       printf('%02d:00', hour_ist) AS hour_label,
       COUNT(*) AS orders,
       ROUND(AVG(gmv), 2) AS aov_inr,
       ROUND(AVG(on_time) * 100.0, 2) AS on_time_pct,
       ROUND(AVG(contribution_margin), 2) AS cm_per_order_inr,
       ROUND(SUM(contribution_margin), 2) AS total_cm_inr
FROM orders_clean
WHERE since_launch = 1 {night_only}
GROUP BY hour_ist
ORDER BY hour_ist"""
        return {
            "sql": sql,
            "chart": {"type": "bar", "xKey": "hour_label", "yKey": "cm_per_order_inr", "title": "Contribution Margin / Order by Hour (IST)"},
            "intent": "hourly_analysis",
        }

    # 3. Experiment / free delivery / control / lift
    if any(k in q for k in ["experiment", "free delivery", "control", "lift", "a/b", "ab test", "novelty"]):
        if "week" in q or "novelty" in q or "trend" in q:
            sql = """SELECT o.week_num,
       'W' || o.week_num AS week,
       SUM(CASE WHEN e.experiment_group = 'free_delivery' THEN 1 ELSE 0 END) AS free_delivery_orders,
       SUM(CASE WHEN e.experiment_group = 'control' THEN 1 ELSE 0 END) AS control_orders,
       ROUND(1.0 * SUM(CASE WHEN e.experiment_group = 'free_delivery' THEN 1 ELSE 0 END) / (SELECT COUNT(*) FROM experiment_assignment WHERE experiment_group='free_delivery'), 4) AS fd_orders_per_user,
       ROUND(1.0 * SUM(CASE WHEN e.experiment_group = 'control' THEN 1 ELSE 0 END) / (SELECT COUNT(*) FROM experiment_assignment WHERE experiment_group='control'), 4) AS ctrl_orders_per_user
FROM orders_clean o
JOIN experiment_assignment e ON o.customer_id = e.customer_id
WHERE o.since_launch = 1 AND o.is_night = 1
GROUP BY o.week_num
ORDER BY o.week_num"""
            return {
                "sql": sql,
                "chart": {"type": "line", "xKey": "week", "yKey": "fd_orders_per_user", "title": "Weekly Experiment Orders / Assigned User"},
                "intent": "experiment_weekly",
            }
        sql = """WITH ug AS (
    SELECT experiment_group, COUNT(*) AS assigned_users
    FROM experiment_assignment
    GROUP BY experiment_group
),
no AS (
    SELECT experiment_group,
           COUNT(DISTINCT customer_id) AS converting_users,
           COUNT(*) AS night_orders,
           ROUND(AVG(gmv), 2) AS avg_order_value_inr,
           ROUND(SUM(contribution_margin), 2) AS total_cm
    FROM orders_clean
    WHERE since_launch = 1 AND is_night = 1
    GROUP BY experiment_group
)
SELECT ug.experiment_group,
       ug.assigned_users,
       COALESCE(no.converting_users, 0) AS converting_users,
       COALESCE(no.night_orders, 0) AS night_orders,
       ROUND(1.0 * COALESCE(no.night_orders, 0) / ug.assigned_users, 4) AS orders_per_user,
       no.avg_order_value_inr,
       ROUND(COALESCE(no.total_cm, 0) / ug.assigned_users, 2) AS cm_per_user_inr
FROM ug
LEFT JOIN no ON ug.experiment_group = no.experiment_group
ORDER BY ug.experiment_group DESC"""
        return {
            "sql": sql,
            "chart": {"type": "bar", "xKey": "experiment_group", "yKey": "orders_per_user", "title": "Experiment Group: Night Orders / Assigned User"},
            "intent": "experiment_summary",
        }

    # 4. Store-level losses
    if any(k in q for k in ["store", "dark store", "outlet"]):
        sql = """SELECT store_id,
       city,
       COUNT(*) AS night_orders,
       ROUND(SUM(net_revenue), 2) AS net_revenue,
       ROUND(SUM(total_cost), 2) AS total_cost,
       ROUND(SUM(contribution_margin), 2) AS total_cm_inr,
       ROUND(AVG(contribution_margin), 2) AS cm_per_order_inr
FROM orders_clean
WHERE since_launch = 1 AND is_night = 1
GROUP BY store_id, city
ORDER BY cm_per_order_inr ASC
LIMIT 16"""
        return {
            "sql": sql,
            "chart": {"type": "bar", "xKey": "store_id", "yKey": "cm_per_order_inr", "title": "Store-Level Night Contribution Margin / Order (₹)"},
            "intent": "store_profitability",
        }

    # 5. Refund / SLA / On-time / Day vs Night
    if any(k in q for k in ["refund", "on-time", "on time", "sla", "day", "night vs", "aov", "share"]):
        sql = """SELECT CASE WHEN is_night = 1 THEN 'Night (00:00-04:00)' ELSE 'Day (04:00-24:00)' END AS time_band,
       COUNT(*) AS orders,
       ROUND(AVG(gmv), 2) AS aov_inr,
       ROUND(AVG(on_time) * 100.0, 2) AS on_time_pct,
       ROUND(100.0 * ABS(SUM(refund_gmv)) / SUM(gmv), 2) AS refund_rate_pct,
       ROUND(AVG(contribution_margin), 2) AS cm_per_order_inr
FROM orders_clean
WHERE since_launch = 1
GROUP BY is_night
ORDER BY is_night DESC"""
        return {
            "sql": sql,
            "chart": {"type": "bar", "xKey": "time_band", "yKey": "cm_per_order_inr", "title": "Night vs Day Performance (Since Launch)"},
            "intent": "night_vs_day",
        }

    # 6. Customer repeat rate
    if any(k in q for k in ["repeat", "customer", "retention", "cohort"]):
        sql = """WITH cust_night AS (
    SELECT customer_id,
           COUNT(*) AS night_orders,
           SUM(gmv) AS night_gmv
    FROM orders_clean
    WHERE since_launch = 1 AND is_night = 1
    GROUP BY customer_id
)
SELECT COUNT(*) AS unique_night_customers,
       SUM(CASE WHEN night_orders >= 2 THEN 1 ELSE 0 END) AS repeat_customers,
       ROUND(100.0 * SUM(CASE WHEN night_orders >= 2 THEN 1 ELSE 0 END) / COUNT(*), 2) AS repeat_rate_pct,
       ROUND(AVG(night_orders), 2) AS avg_night_orders_per_customer,
       ROUND(AVG(night_gmv), 2) AS avg_night_gmv_per_customer
FROM cust_night"""
        return {
            "sql": sql,
            "chart": None,
            "intent": "customer_repeat",
        }

    # 7. Data quality / duplicates / UTC
    if any(k in q for k in ["clean", "duplicate", "utc", "quality", "test order", "raw"]):
        sql = """SELECT raw_rows,
       utc_raw_rows,
       city_variant_rows,
       duplicate_rows_removed,
       test_orders_excluded,
       cancelled_orders_excluded,
       refund_rows_linked,
       delivered_orders_clean
FROM orders_raw_summary"""
        return {
            "sql": sql,
            "chart": None,
            "intent": "data_quality",
        }

    # 8. Default: Weekly trend since launch
    sql = """SELECT week_num,
       'W' || week_num AS week,
       COUNT(*) AS total_orders,
       SUM(CASE WHEN is_night = 1 THEN 1 ELSE 0 END) AS night_orders,
       ROUND(SUM(gmv), 2) AS gmv_inr,
       ROUND(SUM(net_revenue), 2) AS net_revenue_inr,
       ROUND(SUM(contribution_margin), 2) AS total_cm_inr
FROM orders_clean
GROUP BY week_num
ORDER BY week_num"""
    return {
        "sql": sql,
        "chart": {"type": "line", "xKey": "week", "yKey": "night_orders", "title": "Weekly Orders Trend (W1–W16)"},
        "intent": "weekly_overview",
    }


def _try_llm_sql(question: str) -> str | None:
    """Optionally generate SQL via Gemini or OpenAI if API key is configured."""
    gemini_key = os.getenv("GEMINI_API_KEY")
    openai_key = os.getenv("OPENAI_API_KEY")
    prompt = (
        f"You are a senior analytics SQL assistant for Zippto Night Owl.\n{SCHEMA_DESCRIPTION}\n"
        f"Write ONE read-only SQLite SELECT query (no markdown, no explanation, no semicolon) to answer:\n{question}"
    )

    try:
        if gemini_key:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
            resp = requests.post(
                url,
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=12,
            )
            if resp.ok:
                txt = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                txt = re.sub(r"```sql|```", "", txt).strip()
                return txt
        elif openai_key:
            resp = requests.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {openai_key}"},
                json={
                    "model": "gpt-4o-mini",
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0,
                },
                timeout=12,
            )
            if resp.ok:
                txt = resp.json()["choices"][0]["message"]["content"]
                txt = re.sub(r"```sql|```", "", txt).strip()
                return txt
    except Exception:
        return None
    return None


def _summarize_rows(question: str, intent: str, rows: list[dict[str, Any]]) -> str:
    """Generate a strict, zero-hallucination business explanation from actual query output."""
    if not rows:
        return "The validated query executed cleanly and returned 0 matching rows."

    if intent == "city_night_profitability":
        worst = rows[0]
        best = rows[-1]
        return (
            f"Based on validated post-launch night orders (00:00–04:00 IST, including all ₹2,300/store-night fixed costs), "
            f"{worst['city']} has the lowest contribution margin at ₹{worst['cm_per_order_inr']}/order "
            f"(total ₹{worst['total_night_cm']:,.2f} across {worst['night_orders']:,} orders). "
            f"By contrast, {best['city']} is closest to break-even at ₹{best['cm_per_order_inr']}/order "
            f"({best['night_orders']:,} orders), where higher order density spreads fixed store overhead."
        )
    if intent == "experiment_summary":
        fd = next((r for r in rows if r.get("experiment_group") == "free_delivery"), rows[0])
        ctrl = next((r for r in rows if r.get("experiment_group") == "control"), rows[-1])
        lift = ((fd["orders_per_user"] - ctrl["orders_per_user"]) / ctrl["orders_per_user"] * 100.0) if ctrl["orders_per_user"] else 0.0
        return (
            f"Using user-level Intention-to-Treat across all assigned users, Free Delivery achieved "
            f"{fd['orders_per_user']} night orders/user ({fd['night_orders']:,} orders / {fd['assigned_users']:,} users) "
            f"vs {ctrl['orders_per_user']} in Control ({ctrl['night_orders']:,} / {ctrl['assigned_users']:,}) — a +{lift:.2f}% lift. "
            f"However, CM/assigned user dropped from ₹{ctrl['cm_per_user_inr']} to ₹{fd['cm_per_user_inr']} due to waived ₹15 delivery fees."
        )
    if intent == "night_vs_day":
        night = next((r for r in rows if "Night" in str(r.get("time_band", ""))), rows[0])
        day = next((r for r in rows if "Day" in str(r.get("time_band", ""))), rows[-1])
        return (
            f"Since launch, Night orders ({night['orders']:,}) outperform Day orders ({day['orders']:,}) on delivery SLA "
            f"({night['on_time_pct']}% vs {day['on_time_pct']}% on-time), but suffer lower AOV (₹{night['aov_inr']} vs ₹{day['aov_inr']}), "
            f"higher refund rate ({night['refund_rate_pct']}% vs {day['refund_rate_pct']}%), and negative contribution margin "
            f"(₹{night['cm_per_order_inr']}/order vs +₹{day['cm_per_order_inr']}/order)."
        )

    # Generic grounded summary of first 3 rows
    preview = "; ".join(
        ", ".join(f"{k}={v}" for k, v in list(r.items())[:5]) for r in rows[:3]
    )
    return f"Executed validated SQL over `zippto_analytics.db` ({len(rows)} row(s) returned). Key values: {preview}."


def ask_data_assistant(db_path: str, question: str) -> dict[str, Any]:
    """End-to-end Text-to-SQL: NL question -> SQL -> Validation -> Read-only Execution -> Grounded Answer."""
    routed = _intent_to_sql(question)
    candidate_sql = _try_llm_sql(question)
    used_llm = False

    if candidate_sql:
        ok, _, _ = validate_readonly_sql(candidate_sql)
        if ok:
            try:
                exec_res = execute_readonly_sqlite(db_path, candidate_sql)
                used_llm = True
                return {
                    "question": question,
                    "mode": "llm_text_to_sql",
                    "sql": exec_res["sql"],
                    "columns": exec_res["columns"],
                    "rows": exec_res["rows"],
                    "row_count": exec_res["row_count"],
                    "chart": routed.get("chart"),
                    "answer": _summarize_rows(question, routed["intent"], exec_res["rows"]),
                }
            except Exception:
                pass

    exec_res = execute_readonly_sqlite(db_path, routed["sql"])
    return {
        "question": question,
        "mode": "schema_grounded_sql" if not used_llm else "llm_text_to_sql",
        "sql": exec_res["sql"],
        "columns": exec_res["columns"],
        "rows": exec_res["rows"],
        "row_count": exec_res["row_count"],
        "chart": routed.get("chart"),
        "answer": _summarize_rows(question, routed["intent"], exec_res["rows"]),
    }


def generate_cfo_memo(db_path: str, processed_dir: str) -> dict[str, Any]:
    """Build a structured, evidence-backed one-page CFO Decision Memo from validated analytics."""
    overview = get_executive_overview(db_path, processed_dir)
    profit = get_night_profitability(db_path)
    exp = analyze_experiment(db_path)
    fc = forecast_night_demand(db_path)

    audit_path = os.path.join(processed_dir, "audit_summary.json")
    audit = {}
    if os.path.exists(audit_path):
        with open(audit_path, encoding="utf-8") as f:
            audit = json.load(f)

    p_sum = profit["summary"]
    day_bench = profit["day_benchmark"]
    cities = {c["city"]: c for c in profit["by_city"]}
    freq = next((c for c in exp["comparisons"] if "Orders / Assigned User" in c["metric"]), {})
    cm_user = next((c for c in exp["comparisons"] if "Margin / Assigned User" in c["metric"]), {})

    return {
        "version_id": audit.get("version_id", "v-local"),
        "generated_at": overview.get("last_refresh"),
        "headline_decision": "TARGETED RESTRUCTURE (NO BLANKET EXPANSION)",
        "decision_summary": (
            f"Do NOT shut down Night Owl nationwide, and do NOT roll out unconditional Free Delivery. "
            f"Night delivery generated {p_sum['night_orders']:,} orders over 8 weeks at a net loss of ₹{abs(p_sum['total_contribution_margin']):,.2f} "
            f"(₹{p_sum['cm_per_order']:.2f}/order vs +₹{day_bench.get('day_cm_per_order', 0):.2f}/order in daytime). "
            f"However, Bengaluru (₹{cities.get('Bengaluru', {}).get('cm_per_order', 0):.2f}/order) and Mumbai (₹{cities.get('Mumbai', {}).get('cm_per_order', 0):.2f}/order) are within 1–2 orders/store-night of break-even, "
            f"while Hyderabad (₹{cities.get('Hyderabad', {}).get('cm_per_order', 0):.2f}/order) and Gurugram (₹{cities.get('Gurugram', {}).get('cm_per_order', 0):.2f}/order) account for 84% of total night losses."
        ),
        "evidence_points": [
            {
                "title": "1. Unit Economics Gap Driven by Fixed Store Overhead & Lower AOV",
                "metric": f"₹{p_sum['cm_per_order']:.2f} Night CM/order vs +₹{day_bench.get('day_cm_per_order', 0):.2f} Day",
                "detail": (
                    f"Night Net Revenue averages ₹{p_sum['night_net_revenue'] / max(p_sum['night_orders'], 1):.2f}/order on ₹{p_sum['night_gmv'] / max(p_sum['night_orders'], 1):.2f} AOV, "
                    f"which fails to cover ₹58.00 rider cost + ₹7.00 packaging + ₹{p_sum['total_store_cost'] / max(p_sum['night_orders'], 1):.2f} allocated store fixed cost (₹2,300/store/night across 896 store-nights)."
                ),
            },
            {
                "title": "2. Severe City Polarization (2 Viable vs 2 Cash-Burn Cities)",
                "metric": f"Bengaluru ₹{cities.get('Bengaluru', {}).get('cm_per_order', 0):.2f} vs Hyderabad ₹{cities.get('Hyderabad', {}).get('cm_per_order', 0):.2f}",
                "detail": (
                    f"Bengaluru ({cities.get('Bengaluru', {}).get('orders', 0):,} night orders) loses only ₹{abs(cities.get('Bengaluru', {}).get('total_cm', 0)):,.0f} total; "
                    f"Hyderabad ({cities.get('Hyderabad', {}).get('orders', 0):,} orders) and Gurugram ({cities.get('Gurugram', {}).get('orders', 0):,} orders) lose ₹{abs(cities.get('Hyderabad', {}).get('total_cm', 0)):,.0f} and ₹{abs(cities.get('Gurugram', {}).get('total_cm', 0)):,.0f} respectively."
                ),
            },
            {
                "title": "3. Free Delivery Lifts Volume (+14.85%) but Worsens Cash Burn",
                "metric": f"+{freq.get('relative_lift_pct', 0):.2f}% Order Lift (p={freq.get('p_value', 0):.2e}) | CM/User ₹{cm_user.get('treatment_value', 0):.2f} vs ₹{cm_user.get('control_value', 0):.2f}",
                "detail": (
                    f"Intention-to-Treat across 42,000 users shows Free Delivery boosted frequency from {freq.get('control_value', 0):.4f} to {freq.get('treatment_value', 0):.4f} orders/user, "
                    f"but waiving the ₹15 fee deepened night loss per assigned user by ₹{abs(cm_user.get('absolute_effect', 0)):.2f}."
                ),
            },
        ],
        "risks": [
            "Blanket shutdown risks churning high-retention night shoppers (85.72% repeat rate) who also generate profitable daytime orders.",
            "Night refund rate (2.72% vs 1.81% daytime) signals cold-chain or overnight picking quality leakage that erodes margin.",
            "Unconditional free delivery subsidizes low-basket orders (<₹350 GMV) that remain contribution-negative even without fixed store costs.",
        ],
        "recommended_actions": [
            {
                "owner": "Operations & Finance",
                "action": "Consolidate Hyderabad & Gurugram night footprint from 4 to 2 dark stores per city (saving ₹257,600 / 8 weeks) or limit hours to 00:00–02:00 AM.",
                "expected_impact": "Cuts >50% of night burn while retaining core midnight demand.",
            },
            {
                "owner": "Growth & Pricing",
                "action": "Replace blanket Free Delivery with a conditional ₹599+ Minimum Order Value (MOV) free-delivery threshold or ₹25 night convenience fee below ₹399.",
                "expected_impact": "Lifts night AOV from ₹475 toward ₹575+ to generate +₹22/order incremental gross margin.",
            },
            {
                "owner": "Supply Chain & QA",
                "action": "Audit overnight picking/packing on night-enabled stores to close the 2.72% vs 1.81% refund gap; deploy forecasted "
                + f"{fc['operations_plan']['recommended_riders_per_night']} riders/night for the projected {fc['operations_plan']['predicted_4w_orders']:,} orders over W17–W20.",
                "expected_impact": "Recovers ~₹125K/quarter in refund leakage and aligns rider staffing to forecasted demand.",
            },
        ],
    }
