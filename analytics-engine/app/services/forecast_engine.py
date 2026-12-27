"""4-Week Night Demand Forecasting & Operational Capacity Engine."""

from __future__ import annotations

import math
import sqlite3
from typing import Any

import numpy as np
import pandas as pd


def _eval_metrics(actual: np.ndarray, pred: np.ndarray) -> dict[str, float | None]:
    err = actual - pred
    mae = float(np.mean(np.abs(err)))
    rmse = float(math.sqrt(np.mean(err**2)))
    nonzero = actual > 0
    mape = float(np.mean(np.abs(err[nonzero]) / actual[nonzero]) * 100.0) if nonzero.any() else None
    return {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "mape_pct": round(mape, 2) if mape is not None else None,
    }


def _moving_average_forecast(y: np.ndarray, horizon: int, window: int = 3) -> np.ndarray:
    hist = list(y.astype(float))
    preds = []
    for _ in range(horizon):
        val = float(np.mean(hist[-window:]))
        preds.append(val)
        hist.append(val)
    return np.array(preds)


def _holt_exponential_smoothing(y: np.ndarray, horizon: int, alpha: float = 0.55, beta: float = 0.25) -> np.ndarray:
    level = float(y[0])
    trend = float(y[1] - y[0]) if len(y) > 1 else 0.0
    for val in y[1:]:
        prev_level = level
        level = alpha * float(val) + (1 - alpha) * (level + trend)
        trend = beta * (level - prev_level) + (1 - beta) * trend
    return np.array([max(0.0, level + (h + 1) * trend) for h in range(horizon)])


def _linear_trend_forecast(y: np.ndarray, horizon: int) -> np.ndarray:
    x = np.arange(len(y), dtype=float)
    slope, intercept = np.polyfit(x, y.astype(float), 1)
    future_x = np.arange(len(y), len(y) + horizon, dtype=float)
    return np.maximum(0.0, intercept + slope * future_x)


def forecast_night_demand(db_path: str, city: str | None = None) -> dict[str, Any]:
    """Forecast next 4 weeks (W17-W20) of night orders with holdout backtest & staffing plan."""
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    try:
        where_city = ""
        params: list[Any] = []
        if city and city.lower() != "all":
            where_city = "AND city = ?"
            params.append(city)

        weekly_df = pd.read_sql_query(
            f"""
            SELECT week_num, city, COUNT(*) AS orders
            FROM orders_clean
            WHERE since_launch = 1 AND is_night = 1 {where_city}
            GROUP BY week_num, city
            ORDER BY week_num
            """,
            conn,
            params=params,
        )
    finally:
        conn.close()

    total_weekly = (
        weekly_df.groupby("week_num", as_index=False)["orders"]
        .sum()
        .sort_values("week_num")
    )
    weeks = total_weekly["week_num"].to_numpy()
    y = total_weekly["orders"].to_numpy(dtype=float)

    # Holdout evaluation on last 2 weeks (train W9-W14, test W15-W16)
    holdout_n = 2 if len(y) >= 6 else 1
    y_train, y_test = y[:-holdout_n], y[-holdout_n:]

    ma_test = _moving_average_forecast(y_train, holdout_n, window=3)
    es_test = _holt_exponential_smoothing(y_train, holdout_n)
    lt_test = _linear_trend_forecast(y_train, holdout_n)

    model_scores = [
        {"model": "Exponential Smoothing (Holt)", "key": "holt", **_eval_metrics(y_test, es_test)},
        {"model": "Linear Trend (ARIMA-1,1,0 proxy)", "key": "linear_trend", **_eval_metrics(y_test, lt_test)},
        {"model": "3-Week Moving Average", "key": "moving_avg", **_eval_metrics(y_test, ma_test)},
    ]
    best_model = min(model_scores, key=lambda m: m["rmse"])

    # Fit best model + all models on full W9..W16 for W17..W20
    horizon = 4
    preds_map = {
        "holt": _holt_exponential_smoothing(y, horizon),
        "linear_trend": _linear_trend_forecast(y, horizon),
        "moving_avg": _moving_average_forecast(y, horizon, window=3),
    }
    chosen_preds = preds_map[best_model["key"]]
    sigma = max(best_model["rmse"], float(np.std(y)) * 0.5, 1.0)

    timeline = []
    for wk, val in zip(weeks, y):
        timeline.append(
            {
                "week": f"W{int(wk)}",
                "week_num": int(wk),
                "actual_orders": int(val),
                "forecast_orders": None,
                "ci_low": None,
                "ci_high": None,
                "type": "historical",
            }
        )
    for idx, fval in enumerate(chosen_preds):
        wk_num = int(weeks[-1]) + idx + 1
        margin_err = 1.96 * sigma * math.sqrt(idx + 1)
        timeline.append(
            {
                "week": f"W{wk_num}",
                "week_num": wk_num,
                "actual_orders": None,
                "forecast_orders": int(round(fval)),
                "ci_low": max(0, int(round(fval - margin_err))),
                "ci_high": int(round(fval + margin_err)),
                "type": "forecast",
            }
        )

    # City-wise 4-week forecast
    city_forecasts = []
    for c_name, grp in weekly_df.groupby("city"):
        cy = grp.sort_values("week_num")["orders"].to_numpy(dtype=float)
        c_preds = _holt_exponential_smoothing(cy, horizon)
        city_forecasts.append(
            {
                "city": c_name,
                "last_week_actual": int(cy[-1]),
                "w17": int(round(c_preds[0])),
                "w18": int(round(c_preds[1])),
                "w19": int(round(c_preds[2])),
                "w20": int(round(c_preds[3])),
                "four_week_total": int(round(np.sum(c_preds))),
                "avg_nightly_orders": round(float(np.mean(c_preds)) / 7.0, 1),
            }
        )
    city_forecasts.sort(key=lambda x: x["four_week_total"], reverse=True)

    # Operational capacity estimate for next 4 weeks
    total_4w_orders = int(round(np.sum(chosen_preds)))
    avg_nightly = total_4w_orders / 28.0
    # Assume 1 rider completes ~8 orders in a 4-hour night shift (2 orders/hr)
    riders_per_night = int(math.ceil(avg_nightly / 8.0))
    packaging_cost_est = total_4w_orders * 7.0
    rider_cost_est = total_4w_orders * 58.0

    return {
        "selected_model": best_model["model"],
        "holdout_window": f"W{int(weeks[-holdout_n])}–W{int(weeks[-1])}",
        "model_comparison": model_scores,
        "timeline": timeline,
        "city_forecasts": city_forecasts,
        "operations_plan": {
            "predicted_4w_orders": total_4w_orders,
            "avg_orders_per_night": round(avg_nightly, 1),
            "recommended_riders_per_night": riders_per_night,
            "estimated_rider_budget_inr": round(rider_cost_est, 2),
            "estimated_packaging_budget_inr": round(packaging_cost_est, 2),
            "recommended_night_stores": 16 if (city is None or city.lower() == "all") else 4,
            "note": "Rider estimate assumes 2 orders/hour across the 4-hour midnight-to-4 AM shift (8 orders/rider/night).",
        },
    }
