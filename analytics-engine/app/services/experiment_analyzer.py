"""User-level Intention-to-Treat (ITT) Experiment Analytics Engine (M4)."""

from __future__ import annotations

import math
import sqlite3
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats


def _two_prop_ztest(k1: int, n1: int, k0: int, n0: int) -> dict[str, Any]:
    p1 = k1 / n1
    p0 = k0 / n0
    diff = p1 - p0
    rel_lift = (diff / p0 * 100.0) if p0 > 0 else 0.0
    p_pool = (k1 + k0) / (n1 + n0)
    se_pool = math.sqrt(p_pool * (1 - p_pool) * (1 / n1 + 1 / n0))
    se_unpooled = math.sqrt(p1 * (1 - p1) / n1 + p0 * (1 - p0) / n0)
    z = diff / se_pool if se_pool > 0 else 0.0
    p_val = 2 * (1 - stats.norm.cdf(abs(z)))
    ci_low = diff - 1.96 * se_unpooled
    ci_high = diff + 1.96 * se_unpooled
    return {
        "treatment_value": round(p1 * 100.0, 4),
        "control_value": round(p0 * 100.0, 4),
        "absolute_effect": round(diff * 100.0, 4),
        "relative_lift_pct": round(rel_lift, 2),
        "p_value": float(p_val),
        "ci_95": [round(ci_low * 100.0, 4), round(ci_high * 100.0, 4)],
        "significant": bool(p_val < 0.05),
    }


def _welch_ttest(a: np.ndarray, b: np.ndarray, scale: float = 1.0) -> dict[str, Any]:
    m1 = float(np.mean(a))
    m0 = float(np.mean(b))
    diff = m1 - m0
    rel_lift = (diff / abs(m0) * 100.0) if m0 != 0 else 0.0
    t_stat, p_val = stats.ttest_ind(a, b, equal_var=False)
    v1 = float(np.var(a, ddof=1))
    v0 = float(np.var(b, ddof=1))
    se = math.sqrt(v1 / len(a) + v0 / len(b))
    ci_low = diff - 1.96 * se
    ci_high = diff + 1.96 * se
    return {
        "treatment_value": round(m1 * scale, 4),
        "control_value": round(m0 * scale, 4),
        "absolute_effect": round(diff * scale, 4),
        "relative_lift_pct": round(rel_lift, 2),
        "p_value": float(p_val),
        "ci_95": [round(ci_low * scale, 4), round(ci_high * scale, 4)],
        "significant": bool(p_val < 0.05),
    }


def analyze_experiment(db_path: str, city: str | None = None) -> dict[str, Any]:
    """Run full user-level ITT readout, randomization balance, and 8-week novelty analysis."""
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    try:
        city_filter = ""
        params: list[Any] = []
        if city and city.lower() != "all":
            city_filter = "WHERE c.city = ?"
            params.append(city)

        users_df = pd.read_sql_query(
            f"""
            SELECT e.customer_id, e.experiment_group, e.assigned_at, c.city
            FROM experiment_assignment e
            JOIN customers c ON e.customer_id = c.customer_id
            {city_filter}
            """,
            conn,
            params=params,
        )

        # Pre-launch baseline orders (weeks 1-8) for randomization balance check
        pre_df = pd.read_sql_query(
            """
            SELECT customer_id, COUNT(*) AS pre_orders, SUM(gmv) AS pre_gmv
            FROM orders_clean
            WHERE since_launch = 0
            GROUP BY customer_id
            """,
            conn,
        )

        # Night orders since launch (weeks 9-16)
        night_orders_df = pd.read_sql_query(
            """
            SELECT
                o.order_id,
                o.customer_id,
                o.city,
                o.week_num,
                o.gmv,
                o.discount,
                o.delivery_fee,
                o.promo_code,
                o.net_revenue,
                o.contribution_margin,
                o.rider_cost,
                o.packaging_cost,
                o.night_store_cost
            FROM orders_clean o
            WHERE o.since_launch = 1 AND o.is_night = 1
            """,
            conn,
        )
    finally:
        conn.close()

    if city and city.lower() != "all":
        night_orders_df = night_orders_df[night_orders_df["city"] == city].copy()

    # Aggregate user-level night outcomes (including 0-order users!)
    user_agg = (
        night_orders_df.groupby("customer_id", as_index=False)
        .agg(
            night_orders=("order_id", "count"),
            night_gmv=("gmv", "sum"),
            night_net_rev=("net_revenue", "sum"),
            night_cm=("contribution_margin", "sum"),
            zero_fee_orders=("delivery_fee", lambda s: int((s == 0).sum())),
        )
    )

    user_panel = users_df.merge(user_agg, on="customer_id", how="left").merge(
        pre_df, on="customer_id", how="left"
    )
    for col in ["night_orders", "night_gmv", "night_net_rev", "night_cm", "zero_fee_orders", "pre_orders", "pre_gmv"]:
        user_panel[col] = user_panel[col].fillna(0.0)
    user_panel["converted"] = (user_panel["night_orders"] >= 1).astype(int)

    fd = user_panel[user_panel["experiment_group"] == "free_delivery"]
    ctrl = user_panel[user_panel["experiment_group"] == "control"]

    n_fd = int(len(fd))
    n_ctrl = int(len(ctrl))
    total_users = n_fd + n_ctrl

    # 1. Randomization balance checks
    # Split ratio chi-square against 50/50 target
    chi2_split, p_split = stats.chisquare([n_fd, n_ctrl], f_exp=[total_users * 0.5, total_users * 0.5])
    # Pre-launch baseline order frequency balance
    pre_balance = _welch_ttest(fd["pre_orders"].to_numpy(), ctrl["pre_orders"].to_numpy())
    # City distribution chi-square
    city_ct = pd.crosstab(user_panel["city"], user_panel["experiment_group"])
    if city_ct.shape[0] > 1 and city_ct.shape[1] == 2:
        _, p_city_bal, _, _ = stats.chi2_contingency(city_ct)
    else:
        p_city_bal = 1.0

    # 2. Primary 4 KPI comparisons (User-level ITT)
    conversion_res = _two_prop_ztest(
        int(fd["converted"].sum()), n_fd, int(ctrl["converted"].sum()), n_ctrl
    )
    frequency_res = _welch_ttest(fd["night_orders"].to_numpy(), ctrl["night_orders"].to_numpy())
    cm_per_user_res = _welch_ttest(fd["night_cm"].to_numpy(), ctrl["night_cm"].to_numpy())

    # Order-level AOV among night orders (with cluster/order caveat noted)
    fd_orders = night_orders_df[night_orders_df["customer_id"].isin(fd["customer_id"])]
    ctrl_orders = night_orders_df[night_orders_df["customer_id"].isin(ctrl["customer_id"])]
    aov_res = _welch_ttest(fd_orders["gmv"].to_numpy(), ctrl_orders["gmv"].to_numpy())
    cm_per_order_res = _welch_ttest(
        fd_orders["contribution_margin"].to_numpy(),
        ctrl_orders["contribution_margin"].to_numpy(),
    )

    # Redemption / delivery-fee waiver compliance inside treatment & control
    redemption_rate = (
        float((fd_orders["delivery_fee"] == 0).mean() * 100.0) if len(fd_orders) > 0 else 0.0
    )
    ctrl_zero_fee_rate = (
        float((ctrl_orders["delivery_fee"] == 0).mean() * 100.0) if len(ctrl_orders) > 0 else 0.0
    )

    # 3. Weekly experiment trend & novelty-effect analysis (Weeks 9..16)
    weekly_trend = []
    for wk in range(9, 17):
        wk_orders = night_orders_df[night_orders_df["week_num"] == wk]
        wk_fd = wk_orders[wk_orders["customer_id"].isin(fd["customer_id"])]
        wk_ctrl = wk_orders[wk_orders["customer_id"].isin(ctrl["customer_id"])]
        fd_rate = len(wk_fd) / max(n_fd, 1)
        ctrl_rate = len(wk_ctrl) / max(n_ctrl, 1)
        lift_wk = ((fd_rate - ctrl_rate) / ctrl_rate * 100.0) if ctrl_rate > 0 else 0.0
        weekly_trend.append(
            {
                "week": f"W{wk}",
                "week_num": wk,
                "treatment_orders": int(len(wk_fd)),
                "control_orders": int(len(wk_ctrl)),
                "treatment_orders_per_user": round(fd_rate, 4),
                "control_orders_per_user": round(ctrl_rate, 4),
                "lift_pct": round(lift_wk, 2),
                "treatment_cm_per_user": round(float(wk_fd["contribution_margin"].sum()) / max(n_fd, 1), 2),
                "control_cm_per_user": round(float(wk_ctrl["contribution_margin"].sum()) / max(n_ctrl, 1), 2),
            }
        )

    early_lift = np.mean([w["lift_pct"] for w in weekly_trend[:2]]) if len(weekly_trend) >= 2 else 0.0
    late_lift = np.mean([w["lift_pct"] for w in weekly_trend[-2:]]) if len(weekly_trend) >= 2 else 0.0
    novelty_delta = round(float(late_lift - early_lift), 2)

    return {
        "methodology": {
            "unit_of_analysis": "User-level Intention-to-Treat (ITT)",
            "observation_window": "Weeks 9–16 (28 Sep – 22 Nov 2026, 8 weeks since launch)",
            "zero_order_handling": "All 42,000 assigned users (including zero-order users) are included in conversion, order frequency, and CM/user denominators.",
            "treatment_delivery_fee_zero_pct": round(redemption_rate, 2),
        },
        "groups": {
            "treatment": {
                "name": "Free Delivery",
                "target_share_pct": 50.0,
                "observed_users": n_fd,
                "observed_share_pct": round(n_fd / max(total_users, 1) * 100.0, 2),
                "night_orders": int(len(fd_orders)),
                "converting_users": int(fd["converted"].sum()),
                "total_night_cm": round(float(fd["night_cm"].sum()), 2),
            },
            "control": {
                "name": "Normal Delivery",
                "target_share_pct": 50.0,
                "observed_users": n_ctrl,
                "observed_share_pct": round(n_ctrl / max(total_users, 1) * 100.0, 2),
                "night_orders": int(len(ctrl_orders)),
                "converting_users": int(ctrl["converted"].sum()),
                "total_night_cm": round(float(ctrl["night_cm"].sum()), 2),
            },
        },
        "randomization_balance": {
            "split_ratio_p_value": round(float(p_split), 4),
            "split_balanced": bool(p_split >= 0.01),
            "pre_launch_orders_p_value": round(float(pre_balance["p_value"]), 4),
            "pre_launch_treatment_avg": round(pre_balance["treatment_value"], 4),
            "pre_launch_control_avg": round(pre_balance["control_value"], 4),
            "city_distribution_p_value": round(float(p_city_bal), 4),
            "overall_srm_status": "Passed (No Sample Ratio Mismatch)" if p_split >= 0.01 else "Warning: Ratio Imbalance",
        },
        "comparisons": [
            {
                "metric": "Night Conversion Rate (%)",
                "unit": "%",
                "scope": "User-level ITT",
                **conversion_res,
            },
            {
                "metric": "Night Orders / Assigned User",
                "unit": "orders/user",
                "scope": "User-level ITT",
                **frequency_res,
            },
            {
                "metric": "Night Average Order Value (₹)",
                "unit": "₹",
                "scope": "Order-level (converters)",
                **aov_res,
            },
            {
                "metric": "Contribution Margin / Assigned User (₹)",
                "unit": "₹/user",
                "scope": "User-level ITT",
                **cm_per_user_res,
            },
            {
                "metric": "Contribution Margin / Night Order (₹)",
                "unit": "₹/order",
                "scope": "Order-level (converters)",
                **cm_per_order_res,
            },
        ],
        "weekly_trend": weekly_trend,
        "novelty_analysis": {
            "early_weeks_avg_lift_pct": round(float(early_lift), 2),
            "late_weeks_avg_lift_pct": round(float(late_lift), 2),
            "lift_change_pp": novelty_delta,
            "interpretation": (
                "Lift remains durable across all 8 weeks with no major decay"
                if abs(novelty_delta) < 5.0
                else ("Novelty decay observed after initial launch weeks" if novelty_delta < 0 else "Habit-building lift strengthened in later weeks")
            ),
        },
        "threats_to_validity": [
            {
                "title": "Shared Dark-Store & Rider Capacity (SUTVA Interference)",
                "detail": "Treatment and Control users share the same 240 riders and 16 night-enabled dark stores. Higher demand from Free Delivery users can slightly crowd out rider availability or delivery speed for Control users, mildly inflating relative lift.",
            },
            {
                "title": "Order-Level Selection Bias on AOV & CM/Order",
                "detail": "Free delivery lowers the hurdle for smaller baskets, changing WHO places an order. Therefore, order-level AOV and CM/order differences reflect both treatment effect and basket-composition shift; only User-level ITT metrics (Conversion, Frequency, CM/user) are unbiased causal estimates.",
            },
            {
                "title": "Delivery Fee Compliance & Promo Check",
                "detail": f"Observed ₹0 delivery fee rate on night orders: {redemption_rate:.2f}% in Free Delivery vs {ctrl_zero_fee_rate:.2f}% in Control. All assigned users are analyzed in their original assigned group (Intention-to-Treat).",
            },
            {
                "title": "8-Week Observation Horizon",
                "detail": "Experiment spans Weeks 9–16 (56 nights). Long-term retention or churn effects beyond Week 16 remain unobserved without continued holdout monitoring.",
            },
        ],
    }
