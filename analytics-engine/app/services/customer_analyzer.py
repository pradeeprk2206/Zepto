"""Customer Intelligence, Repeat Behaviour & Cohort Retention Service."""

from __future__ import annotations

import sqlite3
from typing import Any

import pandas as pd


def analyze_customers(db_path: str, city: str | None = None) -> dict[str, Any]:
    """Analyze customer repeat rates, night vs non-night daytime behaviour, and weekly cohorts."""
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    try:
        where_city = ""
        params: list[Any] = []
        if city and city.lower() != "all":
            where_city = "WHERE city = ?"
            params.append(city)

        orders = pd.read_sql_query(
            f"""
            SELECT order_id, customer_id, city, week_num, is_night, since_launch, gmv, contribution_margin
            FROM orders_clean
            {where_city}
            """,
            conn,
            params=params,
        )
    finally:
        conn.close()

    # Overall customer metrics across 16 weeks
    cust_all = orders.groupby("customer_id", as_index=False).agg(
        total_orders=("order_id", "count"),
        first_week=("week_num", "min"),
        total_gmv=("gmv", "sum"),
        night_orders=("is_night", "sum"),
    )
    unique_customers = int(len(cust_all))
    returning_customers = int((cust_all["total_orders"] >= 2).sum())
    new_since_launch = int((cust_all["first_week"] >= 9).sum())
    repeat_rate = round(returning_customers / max(unique_customers, 1) * 100.0, 2)
    avg_orders_per_cust = round(float(cust_all["total_orders"].mean()), 2)

    # Order frequency distribution (1, 2, 3-5, 6-10, 11+)
    bins = [0, 1, 2, 5, 10, 99999]
    labels = ["1 order", "2 orders", "3-5 orders", "6-10 orders", "11+ orders"]
    cust_all["freq_bucket"] = pd.cut(cust_all["total_orders"], bins=bins, labels=labels)
    freq_dist = [
        {"bucket": str(b), "customers": int(c), "share_pct": round(int(c) / max(unique_customers, 1) * 100.0, 2)}
        for b, c in cust_all["freq_bucket"].value_counts().reindex(labels, fill_value=0).items()
    ]

    # Night vs Non-Night User Comparison (Since Launch W9-16)
    sl = orders[orders["since_launch"] == 1].copy()
    sl_cust = sl.groupby("customer_id", as_index=False).agg(
        total_orders=("order_id", "count"),
        night_orders=("is_night", "sum"),
        day_orders=("is_night", lambda s: int((s == 0).sum())),
        total_gmv=("gmv", "sum"),
        total_cm=("contribution_margin", "sum"),
    )
    sl_cust["is_night_user"] = sl_cust["night_orders"] >= 1

    comparison = []
    for flag, label in [(True, "Night Users (>=1 night order)"), (False, "Non-Night Users (Day-only)")]:
        sub = sl_cust[sl_cust["is_night_user"] == flag]
        n = len(sub)
        comparison.append(
            {
                "segment": label,
                "is_night_user": flag,
                "customers": int(n),
                "avg_daytime_orders": round(float(sub["day_orders"].mean()), 2) if n else 0.0,
                "avg_total_orders": round(float(sub["total_orders"].mean()), 2) if n else 0.0,
                "repeat_rate_pct": round(float((sub["total_orders"] >= 2).mean() * 100.0), 2) if n else 0.0,
                "night_repeat_rate_pct": round(float((sub["night_orders"] >= 2).mean() * 100.0), 2) if (flag and n) else 0.0,
                "avg_gmv_per_customer": round(float(sub["total_gmv"].mean()), 2) if n else 0.0,
                "avg_cm_per_customer": round(float(sub["total_cm"].mean()), 2) if n else 0.0,
            }
        )

    # Cohort retention analysis (based on first order week for post-launch cohorts W9..W16, plus overall W1..W16 summary)
    # Show W9-W16 cohorts so the matrix fits cleanly and reflects post-launch retention
    cust_first_sl = sl.groupby("customer_id", as_index=False)["week_num"].min().rename(columns={"week_num": "cohort_week"})
    sl_coh = sl.merge(cust_first_sl, on="customer_id")
    sl_coh["period_offset"] = sl_coh["week_num"] - sl_coh["cohort_week"]

    cohort_matrix = []
    for c_wk in range(9, 17):
        c_users = sl_coh[sl_coh["cohort_week"] == c_wk]["customer_id"].nunique()
        if c_users == 0:
            continue
        row: dict[str, Any] = {"cohort": f"W{c_wk}", "cohort_size": int(c_users), "retention": []}
        for offset in range(0, 17 - c_wk):
            active = sl_coh[(sl_coh["cohort_week"] == c_wk) & (sl_coh["period_offset"] == offset)]["customer_id"].nunique()
            row["retention"].append(
                {
                    "offset": offset,
                    "label": f"W+{offset}",
                    "active_users": int(active),
                    "retention_pct": round(active / c_users * 100.0, 1),
                }
            )
        cohort_matrix.append(row)

    return {
        "kpis": {
            "unique_customers": unique_customers,
            "new_customers_since_launch": new_since_launch,
            "returning_customers": returning_customers,
            "repeat_rate_pct": repeat_rate,
            "avg_orders_per_customer": avg_orders_per_cust,
        },
        "frequency_distribution": freq_dist,
        "night_vs_day_comparison": comparison,
        "observational_caveat": "Observational comparison only: night users are self-selected active customers who naturally exhibit higher total order frequency and daytime engagement; causal effects should be evaluated via the randomized Experiment Lab rather than observational segment differences.",
        "cohort_matrix": cohort_matrix,
    }
