"""Financial Analytics, Executive Overview & Order Analytics Service (M2 / M5)."""

from __future__ import annotations

import json
import os
import sqlite3
from typing import Any


def _get_conn(db_path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    conn.row_factory = sqlite3.Row
    return conn


def _build_where(
    city: str | None = None,
    hour_band: str | None = None,
    week: str | int | None = None,
    experiment_group: str | None = None,
    since_launch_only: bool = False,
) -> tuple[str, list[Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if city and city.lower() != "all":
        clauses.append("city = ?")
        params.append(city)
    if hour_band == "night":
        clauses.append("is_night = 1")
    elif hour_band == "day":
        clauses.append("is_night = 0")
    if week and str(week).lower() != "all":
        clauses.append("week_num = ?")
        params.append(int(week))
    if experiment_group and experiment_group.lower() != "all":
        clauses.append("experiment_group = ?")
        params.append(experiment_group)
    if since_launch_only:
        clauses.append("since_launch = 1")

    where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    return where_sql, params


def _store_night_fixed_cost(
    conn: sqlite3.Connection,
    city: str | None = None,
    week: str | int | None = None,
) -> float:
    """Compute fixed night store cost (Rs 2,300/store/night) including zero-order store-nights."""
    clauses: list[str] = []
    params: list[Any] = []
    if city and city.lower() != "all":
        clauses.append("city = ?")
        params.append(city)
    if week and str(week).lower() != "all":
        # week_num 9..16 map to 7-day blocks starting 2026-09-28
        w = int(week)
        if w < 9:
            return 0.0
        clauses.append("CAST((julianday(date_ist) - julianday('2026-08-03')) / 7 AS INTEGER) + 1 = ?")
        params.append(w)

    where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    row = conn.execute(
        f"SELECT COALESCE(SUM(fixed_store_cost), 0) AS total_fixed FROM store_nights {where_sql}",
        params,
    ).fetchone()
    return float(row["total_fixed"]) if row else 0.0


def get_executive_overview(
    db_path: str,
    processed_dir: str,
    city: str | None = None,
    hour_band: str | None = None,
    week: str | int | None = None,
    experiment_group: str | None = None,
) -> dict[str, Any]:
    """Compute Executive Overview KPIs, 16-week trend, city/hour charts & executive insights."""
    conn = _get_conn(db_path)
    try:
        where_sql, params = _build_where(
            city=city, hour_band=hour_band, week=week, experiment_group=experiment_group
        )
        row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_orders,
                COALESCE(SUM(gmv), 0) AS total_gmv,
                COALESCE(SUM(net_gmv), 0) AS net_gmv,
                COALESCE(SUM(net_revenue), 0) AS net_revenue,
                COALESCE(AVG(gmv), 0) AS aov,
                COALESCE(SUM(rider_cost), 0) AS rider_cost,
                COALESCE(SUM(packaging_cost), 0) AS packaging_cost,
                COALESCE(SUM(night_store_cost), 0) AS allocated_store_cost,
                COALESCE(SUM(contribution_margin), 0) AS cm_before_zero_nights,
                COALESCE(SUM(CASE WHEN is_night = 1 AND since_launch = 1 THEN 1 ELSE 0 END), 0) AS night_orders,
                COALESCE(AVG(on_time) * 100.0, 0) AS on_time_pct
            FROM orders_clean
            {where_sql}
            """,
            params,
        ).fetchone()

        # Repeat customer rate (2+ orders within filtered scope)
        rep_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS unique_customers,
                COALESCE(SUM(CASE WHEN cnt >= 2 THEN 1 ELSE 0 END), 0) AS repeat_customers
            FROM (
                SELECT customer_id, COUNT(*) AS cnt
                FROM orders_clean
                {where_sql}
                GROUP BY customer_id
            )
            """,
            params,
        ).fetchone()

        total_orders = int(row["total_orders"])
        unique_custs = int(rep_row["unique_customers"])
        repeat_custs = int(rep_row["repeat_customers"])
        repeat_rate = round((repeat_custs / unique_custs * 100.0) if unique_custs else 0.0, 2)

        # Compare post-launch (weeks 9-16) vs pre-launch (weeks 1-8) for period delta context
        where_city, params_city = _build_where(
            city=city, hour_band=hour_band, experiment_group=experiment_group
        )
        period_rows = conn.execute(
            f"""
            SELECT
                since_launch,
                COUNT(*) AS orders,
                COALESCE(SUM(gmv), 0) AS gmv,
                COALESCE(SUM(net_revenue), 0) AS net_revenue,
                COALESCE(AVG(gmv), 0) AS aov,
                COALESCE(SUM(contribution_margin), 0) AS cm
            FROM orders_clean
            {where_city}
            GROUP BY since_launch
            """,
            params_city,
        ).fetchall()
        periods = {int(r["since_launch"]): dict(r) for r in period_rows}

        def pct_delta(curr: float, prev: float) -> float | None:
            if not prev:
                return None
            return round(((curr - prev) / abs(prev)) * 100.0, 2)

        p1 = periods.get(1, {})
        p0 = periods.get(0, {})
        # Adjust night store fixed cost if hour_band includes night
        include_store_cost = (
            hour_band != "day"
            and (experiment_group is None or experiment_group.lower() == "all")
            and (week is None or str(week).lower() == "all" or int(week) >= 9)
        )
        total_fixed_store = _store_night_fixed_cost(conn, city=city, week=week) if include_store_cost else 0.0
        # orders_clean already sums night_store_cost for store-nights with >=1 order; account for any 0-order delta
        extra_zero_store_cost = max(0.0, total_fixed_store - float(row["allocated_store_cost"]))
        total_cm = float(row["cm_before_zero_nights"]) - extra_zero_store_cost
        cm_per_order = round(total_cm / total_orders, 2) if total_orders else 0.0

        p1_cm_per_order = (p1["cm"] / p1["orders"]) if p1.get("orders") else 0.0
        p0_cm_per_order = (p0["cm"] / p0["orders"]) if p0.get("orders") else 0.0

        # Repeat rates for pre vs post launch
        rep_p1 = conn.execute(
            f"SELECT COUNT(*) AS u, COALESCE(SUM(CASE WHEN c>=2 THEN 1 ELSE 0 END),0) AS r FROM (SELECT customer_id, COUNT(*) c FROM orders_clean {where_city + (' AND ' if where_city else 'WHERE ')} since_launch=1 GROUP BY customer_id)",
            params_city,
        ).fetchone()
        rep_p0 = conn.execute(
            f"SELECT COUNT(*) AS u, COALESCE(SUM(CASE WHEN c>=2 THEN 1 ELSE 0 END),0) AS r FROM (SELECT customer_id, COUNT(*) c FROM orders_clean {where_city + (' AND ' if where_city else 'WHERE ')} since_launch=0 GROUP BY customer_id)",
            params_city,
        ).fetchone()
        r1 = (rep_p1["r"] / rep_p1["u"] * 100.0) if rep_p1["u"] else 0.0
        r0 = (rep_p0["r"] / rep_p0["u"] * 100.0) if rep_p0["u"] else 0.0

        # 16-week orders & GMV vs Net Revenue trend
        weekly_trend = [
            {
                "week": f"W{r['week_num']}",
                "week_num": int(r["week_num"]),
                "total_orders": int(r["total_orders"]),
                "night_orders": int(r["night_orders"]),
                "day_orders": int(r["day_orders"]),
                "gmv": round(float(r["gmv"]), 2),
                "net_revenue": round(float(r["net_revenue"]), 2),
                "contribution_margin": round(float(r["cm"]), 2),
            }
            for r in conn.execute(
                f"""
                SELECT
                    week_num,
                    COUNT(*) AS total_orders,
                    SUM(CASE WHEN is_night = 1 THEN 1 ELSE 0 END) AS night_orders,
                    SUM(CASE WHEN is_night = 0 THEN 1 ELSE 0 END) AS day_orders,
                    SUM(gmv) AS gmv,
                    SUM(net_revenue) AS net_revenue,
                    SUM(contribution_margin) AS cm
                FROM orders_clean
                {where_sql}
                GROUP BY week_num
                ORDER BY week_num
                """,
                params,
            ).fetchall()
        ]

        # Hour-wise distribution (0..23 IST)
        hourly_dist = [
            {
                "hour": int(r["hour_ist"]),
                "label": f"{int(r['hour_ist']):02d}:00",
                "is_night": bool(int(r["hour_ist"]) in (0, 1, 2, 3)),
                "orders": int(r["orders"]),
                "gmv": round(float(r["gmv"]), 2),
                "cm_per_order": round(float(r["cm_per_order"]), 2),
            }
            for r in conn.execute(
                f"""
                SELECT
                    hour_ist,
                    COUNT(*) AS orders,
                    SUM(gmv) AS gmv,
                    AVG(contribution_margin) AS cm_per_order
                FROM orders_clean
                {where_sql}
                GROUP BY hour_ist
                ORDER BY hour_ist
                """,
                params,
            ).fetchall()
        ]

        # City-wise margin comparison (since launch night vs overall)
        city_margin = [
            {
                "city": r["city"],
                "orders": int(r["orders"]),
                "night_orders": int(r["night_orders"]),
                "gmv": round(float(r["gmv"]), 2),
                "net_revenue": round(float(r["net_revenue"]), 2),
                "overall_cm_per_order": round(float(r["overall_cm_per_order"]), 2),
                "night_cm_per_order": round(float(r["night_cm_per_order"]), 2)
                if r["night_cm_per_order"] is not None
                else 0.0,
                "night_total_cm": round(float(r["night_total_cm"]), 2),
            }
            for r in conn.execute(
                f"""
                SELECT
                    city,
                    COUNT(*) AS orders,
                    SUM(CASE WHEN is_night = 1 AND since_launch = 1 THEN 1 ELSE 0 END) AS night_orders,
                    SUM(gmv) AS gmv,
                    SUM(net_revenue) AS net_revenue,
                    AVG(contribution_margin) AS overall_cm_per_order,
                    AVG(CASE WHEN is_night = 1 AND since_launch = 1 THEN contribution_margin END) AS night_cm_per_order,
                    COALESCE(SUM(CASE WHEN is_night = 1 AND since_launch = 1 THEN contribution_margin ELSE 0 END), 0) AS night_total_cm
                FROM orders_clean
                {where_sql}
                GROUP BY city
                ORDER BY night_cm_per_order DESC
                """,
                params,
            ).fetchall()
        ]

        # Treatment vs Control quick readout (night orders since launch)
        exp_summary = [
            {
                "group": r["experiment_group"],
                "assigned_users": int(r["assigned_users"]),
                "night_orders": int(r["night_orders"]),
                "orders_per_user": round(int(r["night_orders"]) / max(int(r["assigned_users"]), 1), 4),
                "night_cm_per_user": round(float(r["night_cm"]) / max(int(r["assigned_users"]), 1), 2),
            }
            for r in conn.execute(
                """
                WITH ug AS (
                    SELECT experiment_group, COUNT(*) AS assigned_users
                    FROM experiment_assignment
                    GROUP BY experiment_group
                ),
                no AS (
                    SELECT experiment_group,
                           COUNT(*) AS night_orders,
                           SUM(contribution_margin) AS night_cm
                    FROM orders_clean
                    WHERE is_night = 1 AND since_launch = 1
                    GROUP BY experiment_group
                )
                SELECT
                    ug.experiment_group,
                    ug.assigned_users,
                    COALESCE(no.night_orders, 0) AS night_orders,
                    COALESCE(no.night_cm, 0) AS night_cm
                FROM ug
                LEFT JOIN no ON ug.experiment_group = no.experiment_group
                ORDER BY ug.experiment_group DESC
                """
            ).fetchall()
        ]

        # Audit timestamp
        audit_path = os.path.join(processed_dir, "audit_summary.json")
        last_refresh = None
        version_id = "v-local"
        if os.path.exists(audit_path):
            with open(audit_path, encoding="utf-8") as f:
                aud = json.load(f)
                last_refresh = aud.get("processed_at")
                version_id = aud.get("version_id", "v-local")

        # Data-driven executive insights
        worst_city = min(city_margin, key=lambda c: c["night_cm_per_order"]) if city_margin else None
        best_city = max(city_margin, key=lambda c: c["night_cm_per_order"]) if city_margin else None

        insights = []
        if worst_city:
            insights.append(
                f"Midnight delivery is loss-making in all 4 cities overall, led by {worst_city['city']} at ₹{worst_city['night_cm_per_order']:.2f}/night order (total ₹{worst_city['night_total_cm']:,.0f}), driven by ₹58/order rider cost and ₹2,300/store-night fixed overhead."
            )
        if best_city:
            insights.append(
                f"{best_city['city']} is near break-even at ₹{best_city['night_cm_per_order']:.2f}/night order due to higher order density ({best_city['night_orders']:,} night orders spreading store fixed cost)."
            )
        if len(exp_summary) == 2:
            fd = next((x for x in exp_summary if x["group"] == "free_delivery"), None)
            ctrl = next((x for x in exp_summary if x["group"] == "control"), None)
            if fd and ctrl and ctrl["orders_per_user"] > 0:
                lift = (fd["orders_per_user"] - ctrl["orders_per_user"]) / ctrl["orders_per_user"] * 100
                insights.append(
                    f"Free delivery increased night order frequency by +{lift:.2f}% ({fd['orders_per_user']:.4f} vs {ctrl['orders_per_user']:.4f} orders/user), but lowered contribution margin/user (₹{fd['night_cm_per_user']:.2f} vs ₹{ctrl['night_cm_per_user']:.2f}) because ₹15 delivery fee was waived."
                )

        return {
            "version_id": version_id,
            "last_refresh": last_refresh,
            "filters": {
                "city": city or "all",
                "hourBand": hour_band or "all",
                "week": week or "all",
                "experimentGroup": experiment_group or "all",
            },
            "kpis": {
                "total_orders": {
                    "value": total_orders,
                    "previous": int(p0.get("orders", 0)),
                    "current_period": int(p1.get("orders", 0)),
                    "change_pct": pct_delta(p1.get("orders", 0), p0.get("orders", 0)),
                    "comparison_label": "Post-launch W9–16 vs Pre-launch W1–8",
                },
                "total_gmv": {
                    "value": round(float(row["total_gmv"]), 2),
                    "previous": round(float(p0.get("gmv", 0)), 2),
                    "current_period": round(float(p1.get("gmv", 0)), 2),
                    "change_pct": pct_delta(p1.get("gmv", 0), p0.get("gmv", 0)),
                    "comparison_label": "Post-launch W9–16 vs Pre-launch W1–8",
                },
                "net_revenue": {
                    "value": round(float(row["net_revenue"]), 2),
                    "previous": round(float(p0.get("net_revenue", 0)), 2),
                    "current_period": round(float(p1.get("net_revenue", 0)), 2),
                    "change_pct": pct_delta(p1.get("net_revenue", 0), p0.get("net_revenue", 0)),
                    "comparison_label": "Post-launch W9–16 vs Pre-launch W1–8",
                },
                "aov": {
                    "value": round(float(row["aov"]), 2),
                    "previous": round(float(p0.get("aov", 0)), 2),
                    "current_period": round(float(p1.get("aov", 0)), 2),
                    "change_pct": pct_delta(p1.get("aov", 0), p0.get("aov", 0)),
                    "comparison_label": "Post-launch W9–16 vs Pre-launch W1–8",
                },
                "contribution_margin_per_order": {
                    "value": cm_per_order,
                    "previous": round(p0_cm_per_order, 2),
                    "current_period": round(p1_cm_per_order, 2),
                    "change_pct": pct_delta(p1_cm_per_order, p0_cm_per_order),
                    "comparison_label": "Post-launch W9–16 vs Pre-launch W1–8",
                },
                "repeat_customer_rate": {
                    "value": repeat_rate,
                    "previous": round(r0, 2),
                    "current_period": round(r1, 2),
                    "change_pct": round(r1 - r0, 2),
                    "comparison_label": "Post-launch W9–16 vs Pre-launch W1–8 (pp)",
                },
            },
            "charts": {
                "weekly_trend": weekly_trend,
                "hourly_distribution": hourly_dist,
                "city_margin": city_margin,
                "experiment_overview": exp_summary,
            },
            "executive_insights": insights,
            "night_orders_total": int(row["night_orders"]),
            "on_time_pct": round(float(row["on_time_pct"]), 2),
        }
    finally:
        conn.close()


def get_order_analytics(
    db_path: str,
    city: str | None = None,
    hour_band: str | None = None,
    week: str | int | None = None,
    experiment_group: str | None = None,
    selected_hour: int | None = None,
) -> dict[str, Any]:
    """Order Analytics: weekly orders, city GMV, hourly AOV, status distribution, & day x hour heatmap."""
    conn = _get_conn(db_path)
    try:
        where_sql, params = _build_where(
            city=city, hour_band=hour_band, week=week, experiment_group=experiment_group
        )
        if selected_hour is not None:
            where_sql += (" AND " if where_sql else "WHERE ") + "hour_ist = ?"
            params.append(int(selected_hour))

        by_week = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT week_num,
                       'W' || week_num AS week,
                       COUNT(*) AS orders,
                       ROUND(SUM(gmv), 2) AS gmv,
                       ROUND(AVG(gmv), 2) AS aov,
                       ROUND(AVG(on_time)*100.0, 2) AS on_time_pct
                FROM orders_clean {where_sql}
                GROUP BY week_num ORDER BY week_num
                """,
                params,
            ).fetchall()
        ]

        by_city = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT city,
                       COUNT(*) AS orders,
                       ROUND(SUM(gmv), 2) AS gmv,
                       ROUND(SUM(net_gmv), 2) AS net_gmv,
                       ROUND(AVG(gmv), 2) AS aov,
                       ROUND(AVG(on_time)*100.0, 2) AS on_time_pct
                FROM orders_clean {where_sql}
                GROUP BY city ORDER BY orders DESC
                """,
                params,
            ).fetchall()
        ]

        by_hour = [
            {
                "hour": int(r["hour_ist"]),
                "label": f"{int(r['hour_ist']):02d}:00",
                "orders": int(r["orders"]),
                "aov": round(float(r["aov"]), 2),
                "gmv": round(float(r["gmv"]), 2),
                "is_night": int(r["hour_ist"]) in (0, 1, 2, 3),
            }
            for r in conn.execute(
                f"""
                SELECT hour_ist, COUNT(*) AS orders, AVG(gmv) AS aov, SUM(gmv) AS gmv
                FROM orders_clean {where_sql}
                GROUP BY hour_ist ORDER BY hour_ist
                """,
                params,
            ).fetchall()
        ]

        # Day-of-week x Hour heatmap
        heatmap = [
            {
                "day_num": int(r["day_of_week_num"]),
                "day": r["day_of_week"][:3],
                "hour": int(r["hour_ist"]),
                "orders": int(r["orders"]),
            }
            for r in conn.execute(
                f"""
                SELECT day_of_week_num, day_of_week, hour_ist, COUNT(*) AS orders
                FROM orders_clean {where_sql}
                GROUP BY day_of_week_num, day_of_week, hour_ist
                ORDER BY day_of_week_num, hour_ist
                """,
                params,
            ).fetchall()
        ]

        # Promo code & status summary
        raw_summary = conn.execute("SELECT * FROM orders_raw_summary").fetchone()
        promo_breakdown = [
            {
                "promo_code": r["promo_code"] or "No Promo",
                "orders": int(r["orders"]),
                "gmv": round(float(r["gmv"]), 2),
                "avg_discount": round(float(r["avg_discount"]), 2),
            }
            for r in conn.execute(
                f"""
                SELECT COALESCE(promo_code, 'No Promo') AS promo_code,
                       COUNT(*) AS orders,
                       SUM(gmv) AS gmv,
                       AVG(discount) AS avg_discount
                FROM orders_clean {where_sql}
                GROUP BY COALESCE(promo_code, 'No Promo')
                ORDER BY orders DESC
                """,
                params,
            ).fetchall()
        ]

        status_dist = [
            {"status": "DELIVERED", "count": int(raw_summary["delivered_orders_clean"])},
            {"status": "REFUNDED (Linked)", "count": int(raw_summary["refund_rows_linked"])},
            {"status": "CANCELLED", "count": int(raw_summary["cancelled_orders_excluded"])},
            {"status": "TEST EXCLUDED", "count": int(raw_summary["test_orders_excluded"])},
        ]

        return {
            "by_week": by_week,
            "by_city": by_city,
            "by_hour": by_hour,
            "heatmap": heatmap,
            "promo_breakdown": promo_breakdown,
            "status_distribution": status_dist,
        }
    finally:
        conn.close()


def get_night_profitability(
    db_path: str,
    city: str | None = None,
    week: str | int | None = None,
    experiment_group: str | None = None,
    selected_hour: int | None = None,
    order_limit: int = 50,
    status_filter: str | None = None,
) -> dict[str, Any]:
    """Night Profitability Analytics (00:00-04:00 IST since launch) + order-level drilldown."""
    conn = _get_conn(db_path)
    try:
        where_sql, params = _build_where(
            city=city,
            hour_band="night",
            week=week,
            experiment_group=experiment_group,
            since_launch_only=True,
        )
        if selected_hour is not None:
            where_sql += " AND hour_ist = ?"
            params.append(int(selected_hour))

        row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS night_orders,
                COALESCE(SUM(gmv), 0) AS night_gmv,
                COALESCE(SUM(net_gmv), 0) AS night_net_gmv,
                COALESCE(SUM(net_revenue), 0) AS night_net_revenue,
                COALESCE(SUM(rider_cost), 0) AS total_rider_cost,
                COALESCE(SUM(packaging_cost), 0) AS total_packaging_cost,
                COALESCE(SUM(night_store_cost), 0) AS allocated_store_cost,
                COALESCE(SUM(contribution_margin), 0) AS total_cm
            FROM orders_clean
            {where_sql}
            """,
            params,
        ).fetchone()

        fixed_store_cost = (
            _store_night_fixed_cost(conn, city=city, week=week)
            if (experiment_group is None or experiment_group.lower() == "all")
            else float(row["allocated_store_cost"])
        )
        extra_zero_cost = max(0.0, fixed_store_cost - float(row["allocated_store_cost"]))
        total_cm = float(row["total_cm"]) - extra_zero_cost
        n_orders = int(row["night_orders"])
        cm_per_order = round(total_cm / n_orders, 2) if n_orders else 0.0

        # Day benchmark for comparison
        day_row = conn.execute(
            """
            SELECT
                COUNT(*) AS day_orders,
                ROUND(AVG(gmv), 2) AS day_aov,
                ROUND(AVG(net_revenue), 2) AS day_net_rev_per_order,
                ROUND(AVG(rider_cost), 2) AS day_rider_cost_per_order,
                ROUND(AVG(contribution_margin), 2) AS day_cm_per_order,
                ROUND(SUM(contribution_margin), 2) AS day_total_cm
            FROM orders_clean
            WHERE is_night = 0 AND since_launch = 1
            """
        ).fetchone()

        # Margin by night hour (0, 1, 2, 3)
        by_hour = [
            {
                "hour": int(r["hour_ist"]),
                "label": f"{int(r['hour_ist']):02d}:00 - {int(r['hour_ist'])+1:02d}:00",
                "orders": int(r["orders"]),
                "gmv": round(float(r["gmv"]), 2),
                "net_revenue": round(float(r["net_revenue"]), 2),
                "rider_cost": round(float(r["rider_cost"]), 2),
                "packaging_cost": round(float(r["packaging_cost"]), 2),
                "store_cost": round(float(r["store_cost"]), 2),
                "total_cm": round(float(r["total_cm"]), 2),
                "cm_per_order": round(float(r["cm_per_order"]), 2),
                "status": "Positive" if r["cm_per_order"] > 1 else ("Negative" if r["cm_per_order"] < -1 else "Break-even"),
            }
            for r in conn.execute(
                f"""
                SELECT
                    hour_ist,
                    COUNT(*) AS orders,
                    SUM(gmv) AS gmv,
                    SUM(net_revenue) AS net_revenue,
                    SUM(rider_cost) AS rider_cost,
                    SUM(packaging_cost) AS packaging_cost,
                    SUM(night_store_cost) AS store_cost,
                    SUM(contribution_margin) AS total_cm,
                    AVG(contribution_margin) AS cm_per_order
                FROM orders_clean
                {where_sql}
                GROUP BY hour_ist
                ORDER BY hour_ist
                """,
                params,
            ).fetchall()
        ]

        # City-wise night profitability (always compare all 4 cities, using week + experimentGroup filters)
        w_week, p_week = _build_where(
            hour_band="night", week=week, experiment_group=experiment_group, since_launch_only=True
        )
        city_rows = conn.execute(
            f"""
            SELECT
                city,
                COUNT(*) AS orders,
                SUM(gmv) AS gmv,
                AVG(gmv) AS aov,
                SUM(net_revenue) AS net_revenue,
                SUM(rider_cost) AS rider_cost,
                SUM(packaging_cost) AS packaging_cost,
                SUM(night_store_cost) AS store_cost,
                SUM(contribution_margin) AS total_cm,
                AVG(contribution_margin) AS cm_per_order,
                AVG(on_time) * 100.0 AS on_time_pct
            FROM orders_clean
            {w_week}
            GROUP BY city
            ORDER BY cm_per_order DESC
            """,
            p_week,
        ).fetchall()

        by_city = []
        for r in city_rows:
            c_name = r["city"]
            c_fixed = _store_night_fixed_cost(conn, city=c_name, week=week)
            c_zero_delta = max(0.0, c_fixed - float(r["store_cost"]))
            c_cm = float(r["total_cm"]) - c_zero_delta
            c_cm_ord = c_cm / max(int(r["orders"]), 1)
            status = "Positive" if c_cm_ord > 1 else ("Negative" if c_cm_ord < -1 else "Break-even")
            by_city.append(
                {
                    "city": c_name,
                    "orders": int(r["orders"]),
                    "gmv": round(float(r["gmv"]), 2),
                    "aov": round(float(r["aov"]), 2),
                    "net_revenue": round(float(r["net_revenue"]), 2),
                    "rider_cost": round(float(r["rider_cost"]), 2),
                    "packaging_cost": round(float(r["packaging_cost"]), 2),
                    "store_cost": round(c_fixed, 2),
                    "total_cm": round(c_cm, 2),
                    "cm_per_order": round(c_cm_ord, 2),
                    "on_time_pct": round(float(r["on_time_pct"]), 2),
                    "status": status,
                }
            )

        # Store-level breakdown for selected city/filters
        by_store = [
            {
                "store_id": r["store_id"],
                "city": r["city"],
                "orders": int(r["orders"]),
                "net_revenue": round(float(r["net_revenue"]), 2),
                "total_cost": round(float(r["total_cost"]), 2),
                "total_cm": round(float(r["total_cm"]), 2),
                "cm_per_order": round(float(r["cm_per_order"]), 2),
                "status": "Positive" if r["cm_per_order"] > 1 else ("Negative" if r["cm_per_order"] < -1 else "Break-even"),
            }
            for r in conn.execute(
                f"""
                SELECT
                    store_id,
                    city,
                    COUNT(*) AS orders,
                    SUM(net_revenue) AS net_revenue,
                    SUM(total_cost) AS total_cost,
                    SUM(contribution_margin) AS total_cm,
                    AVG(contribution_margin) AS cm_per_order
                FROM orders_clean
                {where_sql}
                GROUP BY store_id, city
                ORDER BY cm_per_order DESC
                """,
                params,
            ).fetchall()
        ]

        # Cost breakdown
        total_op_cost = float(row["total_rider_cost"]) + float(row["total_packaging_cost"]) + fixed_store_cost
        cost_breakdown = [
            {
                "component": "Night Store Fixed Cost",
                "amount": round(fixed_store_cost, 2),
                "per_order": round(fixed_store_cost / max(n_orders, 1), 2),
                "share_pct": round(fixed_store_cost / max(total_op_cost, 1) * 100.0, 2),
            },
            {
                "component": "Night Rider Cost (₹58/order)",
                "amount": round(float(row["total_rider_cost"]), 2),
                "per_order": round(float(row["total_rider_cost"]) / max(n_orders, 1), 2),
                "share_pct": round(float(row["total_rider_cost"]) / max(total_op_cost, 1) * 100.0, 2),
            },
            {
                "component": "Packaging Cost (₹7/order)",
                "amount": round(float(row["total_packaging_cost"]), 2),
                "per_order": round(float(row["total_packaging_cost"]) / max(n_orders, 1), 2),
                "share_pct": round(float(row["total_packaging_cost"]) / max(total_op_cost, 1) * 100.0, 2),
            },
        ]

        # Order-level financial drilldown
        order_where = where_sql
        order_params = list(params)
        if status_filter == "negative":
            order_where += " AND contribution_margin < -1"
        elif status_filter == "positive":
            order_where += " AND contribution_margin > 1"

        order_drilldown = [
            {
                "order_id": r["order_id"],
                "city": r["city"],
                "store_id": r["store_id"],
                "created_at_ist": r["created_at_ist"],
                "hour_ist": int(r["hour_ist"]),
                "gmv": round(float(r["gmv"]), 2),
                "discount": round(float(r["discount"]), 2),
                "delivery_fee": round(float(r["delivery_fee"]), 2),
                "net_revenue": round(float(r["net_revenue"]), 2),
                "rider_cost": round(float(r["rider_cost"]), 2),
                "packaging_cost": round(float(r["packaging_cost"]), 2),
                "night_store_cost": round(float(r["night_store_cost"]), 2),
                "total_cost": round(float(r["total_cost"]), 2),
                "contribution_margin": round(float(r["contribution_margin"]), 2),
                "status": "Positive" if r["contribution_margin"] > 1 else ("Negative" if r["contribution_margin"] < -1 else "Break-even"),
            }
            for r in conn.execute(
                f"""
                SELECT order_id, city, store_id, created_at_ist, hour_ist,
                       gmv, discount, delivery_fee, net_revenue,
                       rider_cost, packaging_cost, night_store_cost, total_cost, contribution_margin
                FROM orders_clean
                {order_where}
                ORDER BY contribution_margin ASC
                LIMIT ?
                """,
                order_params + [int(order_limit)],
            ).fetchall()
        ]

        return {
            "summary": {
                "night_orders": n_orders,
                "night_gmv": round(float(row["night_gmv"]), 2),
                "night_net_gmv": round(float(row["night_net_gmv"]), 2),
                "night_net_revenue": round(float(row["night_net_revenue"]), 2),
                "total_rider_cost": round(float(row["total_rider_cost"]), 2),
                "total_packaging_cost": round(float(row["total_packaging_cost"]), 2),
                "total_store_cost": round(fixed_store_cost, 2),
                "total_operating_cost": round(total_op_cost, 2),
                "total_contribution_margin": round(total_cm, 2),
                "cm_per_order": cm_per_order,
                "status": "Positive" if cm_per_order > 1 else ("Negative" if cm_per_order < -1 else "Break-even"),
            },
            "day_benchmark": dict(day_row) if day_row else {},
            "by_hour": by_hour,
            "by_city": by_city,
            "by_store": by_store,
            "cost_breakdown": cost_breakdown,
            "order_drilldown": order_drilldown,
        }
    finally:
        conn.close()
