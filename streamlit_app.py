"""Zippto Night Owl — Zepto-Styled Streamlit Business Intelligence Platform."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent
ENGINE_DIR = ROOT_DIR / "analytics-engine"
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))

from app.services.ai_analyst import ask_data_assistant, generate_cfo_memo
from app.services.business_questions import run_all_business_questions
from app.services.customer_analyzer import analyze_customers
from app.services.data_cleaner import run_cleaning_pipeline
from app.services.experiment_analyzer import analyze_experiment
from app.services.forecast_engine import forecast_night_demand
from app.services.margin_calculator import (
    get_executive_overview,
    get_night_profitability,
    get_order_analytics,
)
from app.utils.validators import execute_readonly_sqlite

RAW_DIR = ROOT_DIR / "data" / "raw"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
DB_PATH = str(PROCESSED_DIR / "zippto_analytics.db")
AUDIT_PATH = PROCESSED_DIR / "audit_summary.json"

CITY_GEO = {
    "Bengaluru": {"lat": 12.9716, "lon": 77.5946},
    "Mumbai": {"lat": 19.0760, "lon": 72.8777},
    "Gurugram": {"lat": 28.4595, "lon": 77.0266},
    "Hyderabad": {"lat": 17.3850, "lon": 78.4867},
}

st.set_page_config(
    page_title="zepto Night Owl — BI & Profitability Platform",
    page_icon="🦉",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Authentic Zepto Brand Styling
st.markdown(
    """
<style>
  .stApp { background-color: #F6F4FA; }
  section[data-testid="stSidebar"] {
    background-color: #FFFFFF;
    border-right: 1px solid #EAE3F5;
  }
  .zepto-hero {
    background: linear-gradient(120deg, #34005E 0%, #4D008A 55%, #6B00B8 100%);
    color: white;
    padding: 1.35rem 1.6rem;
    border-radius: 18px;
    margin-bottom: 1rem;
    box-shadow: 0 10px 25px -8px rgba(52, 0, 94, 0.35);
  }
  .zepto-badge {
    display: inline-block;
    background: #FF3269;
    color: #fff;
    padding: 2px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    margin-bottom: 6px;
  }
  .kpi-card {
    background: #FFFFFF;
    border: 1px solid #EAE3F5;
    border-radius: 16px;
    padding: 14px 16px;
    box-shadow: 0 2px 8px rgba(59, 0, 106, 0.04);
  }
  .kpi-label { font-size: 12px; font-weight: 600; color: #5E5273; }
  .kpi-value { font-size: 24px; font-weight: 800; color: #1A0B2E; margin: 4px 0; }
  .kpi-sub { font-size: 11px; color: #7B6E91; }
  .insight-box {
    background: #FAF7FF;
    border: 1px solid #DFD4F2;
    border-left: 4px solid #FF3269;
    border-radius: 12px;
    padding: 12px 14px;
    font-size: 13px;
    color: #1A0B2E;
    margin-bottom: 8px;
  }
</style>
""",
    unsafe_allow_html=True,
)


@st.cache_resource(show_spinner="Cleaning 340,249 raw rows & building analytical SQLite database...")
def ensure_database() -> str:
    if not os.path.exists(DB_PATH) or not AUDIT_PATH.exists():
        run_cleaning_pipeline(str(RAW_DIR), str(PROCESSED_DIR), version_id="v-1.1-cloud")
    return DB_PATH


@st.cache_data(show_spinner=False)
def load_audit() -> dict:
    ensure_database()
    with open(AUDIT_PATH, encoding="utf-8") as f:
        return json.load(f)


@st.cache_data(show_spinner=False)
def cached_overview(city: str, hour_band: str, week: str, exp_grp: str) -> dict:
    return get_executive_overview(
        ensure_database(),
        str(PROCESSED_DIR),
        city=city,
        hour_band=hour_band,
        week=week,
        experiment_group=exp_grp,
    )


@st.cache_data(show_spinner=False)
def cached_orders(city: str, hour_band: str, week: str, exp_grp: str) -> dict:
    return get_order_analytics(
        ensure_database(),
        city=city,
        hour_band=hour_band,
        week=week,
        experiment_group=exp_grp,
    )


@st.cache_data(show_spinner=False)
def cached_profitability(city: str, week: str, exp_grp: str) -> dict:
    return get_night_profitability(
        ensure_database(),
        city=city,
        week=week,
        experiment_group=exp_grp,
        order_limit=50,
    )


@st.cache_data(show_spinner=False)
def cached_experiment(city: str) -> dict:
    return analyze_experiment(ensure_database(), city=city)


@st.cache_data(show_spinner=False)
def cached_customers(city: str) -> dict:
    return analyze_customers(ensure_database(), city=city)


@st.cache_data(show_spinner=False)
def cached_forecast(city: str) -> dict:
    return forecast_night_demand(ensure_database(), city=city)


@st.cache_data(show_spinner=False)
def cached_questions() -> list[dict]:
    return run_all_business_questions(ensure_database())


@st.cache_data(show_spinner=False)
def cached_cfo_memo() -> dict:
    return generate_cfo_memo(ensure_database(), str(PROCESSED_DIR))


def fmt_inr(v: float) -> str:
    sign = "-" if v < 0 else ""
    a = abs(v)
    if a >= 1e7:
        return f"{sign}₹{a/1e7:.2f} Cr"
    if a >= 1e5:
        return f"{sign}₹{a/1e5:.2f} L"
    return f"{sign}₹{a:,.2f}"


def kpi_html(label: str, val: str, sub: str) -> str:
    return f"""
    <div class="kpi-card">
      <div class="kpi-label">{label}</div>
      <div class="kpi-value">{val}</div>
      <div class="kpi-sub">{sub}</div>
    </div>
    """


def render_india_map(city_rows: list[dict], mode: str = "profitability"):
    rows = []
    for r in city_rows:
        c = r["city"]
        geo = CITY_GEO.get(c)
        if not geo:
            continue
        orders_v = r.get("night_orders") or r.get("orders") or r.get("four_week_total") or 0
        cm_v = r.get("night_cm_per_order", r.get("cm_per_order", 0))
        status = "Near Break-Even" if -15 < cm_v < 0 else ("Profitable" if cm_v >= 0 else "Heavy Loss")
        rows.append(
            {
                "City": c,
                "lat": geo["lat"],
                "lon": geo["lon"],
                "Orders": int(orders_v),
                "CM_per_Order": round(float(cm_v), 2),
                "Status": status if mode == "profitability" else "4W Forecast",
                "Total_CM": r.get("total_cm", r.get("night_total_cm", 0)),
            }
        )
    df_map = pd.DataFrame(rows)
    if df_map.empty:
        return
    color_map = {"Heavy Loss": "#FF3269", "Near Break-Even": "#F59E0B", "Profitable": "#00B259", "4W Forecast": "#5B0099"}
    fig = px.scatter_geo(
        df_map,
        lat="lat",
        lon="lon",
        size="Orders",
        color="Status",
        color_discrete_map=color_map,
        hover_name="City",
        hover_data={"Orders": ":,", "CM_per_Order": ":.2f", "lat": False, "lon": False},
        text="City",
        size_max=34,
    )
    fig.update_geos(
        scope="asia",
        center={"lat": 21.5, "lon": 78.5},
        projection_scale=4.3,
        showland=True,
        landcolor="#FFFFFF",
        showocean=True,
        oceancolor="#F3ECFC",
        showcountries=True,
        countrycolor="#B49AD8",
        bgcolor="#FAF7FF",
    )
    fig.update_traces(textposition="top center", textfont=dict(size=12, color="#1A0B2E"))
    fig.update_layout(height=390, margin=dict(l=0, r=0, t=10, b=0), paper_bgcolor="#FFFFFF")
    st.plotly_chart(fig, use_container_width=True)


# Ensure DB exists at startup
ensure_database()
audit = load_audit()

# Sidebar Brand & Global Filters (M5)
with st.sidebar:
    st.markdown(
        """
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-size:28px;font-weight:900;color:#490082;letter-spacing:-1px;">zepto</span>
          <span style="background:#FF3269;color:#fff;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:800;">NIGHT OWL</span>
        </div>
        <div style="font-size:11px;color:#6B5E80;margin-bottom:12px;">Business Intelligence Platform</div>
        """,
        unsafe_allow_html=True,
    )

    page = st.radio(
        "Navigate",
        [
            "Home Overview",
            "Night Profit & Loss (M2)",
            "Orders & Demand",
            "Free Delivery Test (M4)",
            "Customer Habits (Bonus)",
            "4-Week Forecast (Bonus)",
            "Ask Zippto AI & M7",
            "12 Business Questions (M3)",
            "CFO Memo & Data Quality (M1/M6)",
        ],
    )

    st.divider()
    st.subheader("Global Filters (M5)")
    city_filter = st.selectbox("City", ["all", "Bengaluru", "Mumbai", "Gurugram", "Hyderabad"], format_func=lambda x: "All Cities (4)" if x == "all" else x)
    band_filter = st.selectbox(
        "Hour Band",
        ["all", "night", "day"],
        format_func=lambda x: {"all": "All Hours (00–24h)", "night": "Night Owl (00:00–04:00 IST)", "day": "Daytime (04:00–24:00 IST)"}[x],
    )
    week_options = ["all"] + [str(w) for w in range(1, 17)]
    week_filter = st.selectbox("Week", week_options, format_func=lambda x: "All 16 Weeks (W1–W16)" if x == "all" else f"Week {x}")
    exp_filter = st.selectbox(
        "Experiment Group",
        ["all", "free_delivery", "control"],
        format_func=lambda x: {"all": "All Experiment Groups", "free_delivery": "Free Delivery (Treatment)", "control": "Normal Delivery (Control)"}[x],
    )

    st.caption(f"Dataset Version: `{audit['version_id']}` · Cleaned rows: `{audit['summary']['cleaned_delivered_rows']:,}`")


# Top Hero
st.markdown(
    """
    <div class="zepto-hero">
      <div class="zepto-badge">zepto Night Owl · Live Decision Intelligence</div>
      <div style="font-size:22px;font-weight:800;line-height:1.2;">Midnight Delivery (12 AM – 4 AM IST) Profitability & Experiment Analytics</div>
      <div style="font-size:12px;color:#E9D8FD;margin-top:4px;">
        340,249 raw rows cleaned into 316,981 delivered orders · Night launch: 28 Sep 2026 (W9) · Interactive filters apply live across dashboards.
      </div>
    </div>
    """,
    unsafe_allow_html=True,
)

# 1. HOME OVERVIEW
if page == "Home Overview":
    ov = cached_overview(city_filter, band_filter, week_filter, exp_filter)
    k = ov["kpis"]

    cols = st.columns(7)
    cards = [
        ("Delivered Orders", f"{k['total_orders']['value']:,}", f"W9–16 vs W1–8: {k['total_orders']['change_pct'] or 0:+}%"),
        ("Total GMV", fmt_inr(k["total_gmv"]["value"]), f"W9–16 vs W1–8: {k['total_gmv']['change_pct'] or 0:+}%"),
        ("Net Revenue", fmt_inr(k["net_revenue"]["value"]), "22% margin + del fee"),
        ("Avg Basket (AOV)", f"₹{k['aov']['value']:,.2f}", f"W9–16 vs W1–8: {k['aov']['change_pct'] or 0:+}%"),
        ("Margin / Order", f"₹{k['contribution_margin_per_order']['value']:,.2f}", "After rider, pack & store"),
        ("Repeat Rate", f"{k['repeat_customer_rate']['value']:.2f}%", "2+ delivered orders"),
        ("On-Time SLA %", f"{ov['on_time_pct']:.2f}%", "Night: 80.3% vs Day: 66.6%"),
    ]
    for col, (lbl, val, sub) in zip(cols, cards):
        col.markdown(kpi_html(lbl, val, sub), unsafe_allow_html=True)

    st.markdown("### Key Executive Takeaways")
    for ins in ov["executive_insights"]:
        st.markdown(f"<div class='insight-box'>{ins}</div>", unsafe_allow_html=True)

    c1, c2 = st.columns(2)
    df_wk = pd.DataFrame(ov["charts"]["weekly_trend"])
    with c1:
        fig_wk = px.bar(
            df_wk,
            x="week",
            y=["day_orders", "night_orders"],
            title="Weekly Orders Trend (Day vs Night Owl)",
            color_discrete_map={"day_orders": "#C9B8E8", "night_orders": "#FF3269"},
        )
        fig_wk.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=360)
        st.plotly_chart(fig_wk, use_container_width=True)

    with c2:
        fig_rev = px.area(
            df_wk,
            x="week",
            y=["gmv", "net_revenue"],
            title="Gross GMV vs Net Revenue (16 Weeks)",
            color_discrete_map={"gmv": "#5B0099", "net_revenue": "#00B259"},
        )
        fig_rev.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=360)
        st.plotly_chart(fig_rev, use_container_width=True)

    c3, c4 = st.columns([1.1, 1])
    with c3:
        st.subheader("India Night Owl Hub Map")
        render_india_map(ov["charts"]["city_margin"], mode="profitability")
    with c4:
        df_city = pd.DataFrame(ov["charts"]["city_margin"])
        fig_cm = px.bar(
            df_city,
            x="night_cm_per_order",
            y="city",
            orientation="h",
            title="Night Margin / Order by City (₹)",
            color=df_city["night_cm_per_order"].apply(lambda x: "Positive" if x >= 0 else "Loss"),
            color_discrete_map={"Positive": "#00B259", "Loss": "#FF3269"},
        )
        fig_cm.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=390, showlegend=False)
        st.plotly_chart(fig_cm, use_container_width=True)

# 2. NIGHT PROFIT & LOSS (M2)
elif page == "Night Profit & Loss (M2)":
    pr = cached_profitability(city_filter, week_filter, exp_filter)
    s = pr["summary"]
    db = pr["day_benchmark"]

    st.info(
        f"**Night orders are NOT margin-positive overall:** Night CM/order = **₹{s['cm_per_order']:.2f}** (Total: **{fmt_inr(s['total_contribution_margin'])}**) vs Daytime benchmark **+₹{db['day_cm_per_order']:.2f}/order**."
    )

    cols = st.columns(6)
    m2_cards = [
        ("Night GMV", fmt_inr(s["night_gmv"]), f"{s['night_orders']:,} night orders"),
        ("Night Net Revenue", fmt_inr(s["night_net_revenue"]), "22% GM + Delivery Fee"),
        ("Rider Cost", fmt_inr(s["total_rider_cost"]), "₹58 / night order"),
        ("Packaging Cost", fmt_inr(s["total_packaging_cost"]), "₹7 / order"),
        ("Night Store Fixed", fmt_inr(s["total_store_cost"]), "₹2,300/store-night (896)"),
        ("Total Night P&L", fmt_inr(s["total_contribution_margin"]), f"₹{s['cm_per_order']:.2f} / order"),
    ]
    for col, (lbl, val, sub) in zip(cols, m2_cards):
        col.markdown(kpi_html(lbl, val, sub), unsafe_allow_html=True)

    c1, c2 = st.columns([1.15, 1])
    with c1:
        st.subheader("India Night Profitability Map")
        render_india_map(pr["by_city"], mode="profitability")
    with c2:
        n_ord = max(s["night_orders"], 1)
        wf_df = pd.DataFrame(
            [
                {"Step": "Net Revenue", "Amount": s["night_net_revenue"] / n_ord, "Type": "In"},
                {"Step": "Rider (-₹58)", "Amount": -s["total_rider_cost"] / n_ord, "Type": "Out"},
                {"Step": "Packaging (-₹7)", "Amount": -s["total_packaging_cost"] / n_ord, "Type": "Out"},
                {"Step": "Store Fixed", "Amount": -s["total_store_cost"] / n_ord, "Type": "Out"},
                {"Step": "Net Margin", "Amount": s["cm_per_order"], "Type": "Net"},
            ]
        )
        fig_wf = px.bar(
            wf_df,
            x="Step",
            y="Amount",
            title="Per-Order Unit Economics Bridge (₹)",
            color="Type",
            color_discrete_map={"In": "#00B259", "Out": "#F59E0B", "Net": "#FF3269"},
        )
        fig_wf.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=390, showlegend=False)
        st.plotly_chart(fig_wf, use_container_width=True)

    st.subheader("Interactive CFO 'What-If' Break-Even Simulator")
    sc1, sc2, sc3 = st.columns(3)
    sim_fee = sc1.slider("Night Convenience Fee Increase (₹/order)", 0, 35, 15, 5)
    sim_aov = sc2.slider("AOV Lift via ₹599 Min Order (₹)", 0, 150, 80, 10)
    sim_store_cut = sc3.slider("Night Store Consolidation Savings (%)", 0, 50, 25, 5)
    sim_total = s["total_contribution_margin"] + (0.22 * sim_aov + sim_fee) * n_ord + s["total_store_cost"] * (sim_store_cut / 100)
    sim_per_order = sim_total / n_ord
    st.success(
        f"**Simulated Result:** CM/Order moves from **₹{s['cm_per_order']:.2f}** → **₹{sim_per_order:+.2f}/order** (Total 8-week Night P&L: **{fmt_inr(sim_total)}**)."
    )

    t1, t2 = st.columns(2)
    with t1:
        st.subheader("City-Wise Night Profitability")
        st.dataframe(pd.DataFrame(pr["by_city"]), use_container_width=True, hide_index=True)
    with t2:
        st.subheader("Hour-Wise Night Margin (00:00–03:59 IST)")
        st.dataframe(pd.DataFrame(pr["by_hour"]), use_container_width=True, hide_index=True)

    st.subheader("Order-Level Financial Drill-Down (Lowest Margin Orders)")
    st.dataframe(pd.DataFrame(pr["order_drilldown"]), use_container_width=True, hide_index=True)

# 3. ORDERS & DEMAND
elif page == "Orders & Demand":
    oa = cached_orders(city_filter, band_filter, week_filter, exp_filter)
    c1, c2 = st.columns(2)
    with c1:
        fig_h = px.bar(pd.DataFrame(oa["by_hour"]), x="label", y="orders", title="Orders by Hour (IST)", color="is_night", color_discrete_map={True: "#FF3269", False: "#5B0099"})
        fig_h.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", showlegend=False)
        st.plotly_chart(fig_h, use_container_width=True)
    with c2:
        fig_c = px.bar(pd.DataFrame(oa["by_city"]), x="city", y="gmv", title="Gross GMV by City (₹)", color="city")
        fig_c.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", showlegend=False)
        st.plotly_chart(fig_c, use_container_width=True)

    st.subheader("Day of Week × Hour Demand Heatmap")
    hm = pd.DataFrame(oa["heatmap"])
    if not hm.empty:
        piv = hm.pivot(index="day", columns="hour", values="orders").reindex(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
        fig_hm = px.imshow(piv, color_continuous_scale="Purples", aspect="auto", labels=dict(x="Hour (IST)", y="Day", color="Orders"))
        fig_hm.update_layout(height=340)
        st.plotly_chart(fig_hm, use_container_width=True)

# 4. EXPERIMENT LAB (M4)
elif page == "Free Delivery Test (M4)":
    exp = cached_experiment(city_filter)
    g = exp["groups"]
    rb = exp["randomization_balance"]

    c1, c2, c3 = st.columns(3)
    c1.markdown(kpi_html("Treatment (Free Delivery)", f"{g['treatment']['observed_share_pct']}%", f"{g['treatment']['observed_users']:,} users · {g['treatment']['night_orders']:,} orders"), unsafe_allow_html=True)
    c2.markdown(kpi_html("Control (Normal Delivery)", f"{g['control']['observed_share_pct']}%", f"{g['control']['observed_users']:,} users · {g['control']['night_orders']:,} orders"), unsafe_allow_html=True)
    c3.markdown(kpi_html("SRM & Balance Audit", rb["overall_srm_status"], f"Split p={rb['split_ratio_p_value']} · Pre-orders p={rb['pre_launch_orders_p_value']}"), unsafe_allow_html=True)

    st.subheader("Statistical Hypothesis Scorecard (User-Level ITT)")
    st.dataframe(pd.DataFrame(exp["comparisons"]), use_container_width=True, hide_index=True)

    wt = pd.DataFrame(exp["weekly_trend"])
    w1, w2 = st.columns(2)
    with w1:
        fig_wt = px.line(wt, x="week", y=["treatment_orders_per_user", "control_orders_per_user"], title="Weekly Night Orders / Assigned User (W9–W16)", color_discrete_map={"treatment_orders_per_user": "#FF3269", "control_orders_per_user": "#5B0099"})
        fig_wt.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_wt, use_container_width=True)
    with w2:
        fig_lift = px.bar(wt, x="week", y="lift_pct", title=f"Weekly Lift % (Novelty Check: {exp['novelty_analysis']['interpretation']})", color_discrete_sequence=["#00B259"])
        fig_lift.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF")
        st.plotly_chart(fig_lift, use_container_width=True)

    st.subheader("Could the Experiment Result Be Wrong? (Validity & Uncertainty)")
    for t in exp["threats_to_validity"]:
        st.markdown(f"<div class='insight-box'><b>{t['title']}:</b> {t['detail']}</div>", unsafe_allow_html=True)

# 5. CUSTOMER HABITS (BONUS)
elif page == "Customer Habits (Bonus)":
    cu = cached_customers(city_filter)
    ck = cu["kpis"]
    cols = st.columns(5)
    for col, (l, v, s_txt) in zip(
        cols,
        [
            ("Unique Customers", f"{ck['unique_customers']:,}", "16-week total"),
            ("New Since Launch", f"{ck['new_customers_since_launch']:,}", "First order W9+"),
            ("Returning Customers", f"{ck['returning_customers']:,}", "2+ orders"),
            ("Repeat Rate", f"{ck['repeat_rate_pct']}%", "All delivered orders"),
            ("Avg Orders / User", str(ck["avg_orders_per_customer"]), "16-week average"),
        ],
    ):
        col.markdown(kpi_html(l, v, s_txt), unsafe_allow_html=True)

    st.warning(cu["observational_caveat"])
    st.subheader("Night Users vs Day-Only Users (Daytime Halo Check, W9–16)")
    st.dataframe(pd.DataFrame(cu["night_vs_day_comparison"]), use_container_width=True, hide_index=True)

    st.subheader("Weekly Cohort Retention Matrix (%)")
    coh_rows = []
    for c in cu["cohort_matrix"]:
        row = {"Cohort": c["cohort"], "Users": c["cohort_size"]}
        for cell in c["retention"]:
            row[cell["label"]] = cell["retention_pct"]
        coh_rows.append(row)
    st.dataframe(pd.DataFrame(coh_rows), use_container_width=True, hide_index=True)

# 6. 4-WEEK FORECAST (BONUS)
elif page == "4-Week Forecast (Bonus)":
    fc = cached_forecast(city_filter)
    op = fc["operations_plan"]
    cols = st.columns(4)
    for col, (l, v, s_txt) in zip(
        cols,
        [
            ("Predicted 4W Orders", f"{op['predicted_4w_orders']:,}", f"{op['avg_orders_per_night']} / night"),
            ("Riders Needed / Night", str(op["recommended_riders_per_night"]), "8 orders / rider shift"),
            ("4W Rider Budget", fmt_inr(op["estimated_rider_budget_inr"]), "₹58 / night order"),
            ("4W Packaging Budget", fmt_inr(op["estimated_packaging_budget_inr"]), f"{op['recommended_night_stores']} active night stores"),
        ],
    ):
        col.markdown(kpi_html(l, v, s_txt), unsafe_allow_html=True)

    tl = pd.DataFrame(fc["timeline"])
    fig_fc = go.Figure()
    fig_fc.add_trace(go.Scatter(x=tl["week"], y=tl["actual_orders"], mode="lines+markers", name="Actual Night Orders", line=dict(color="#5B0099", width=3)))
    fig_fc.add_trace(go.Scatter(x=tl["week"], y=tl["forecast_orders"], mode="lines+markers", name="Forecasted (W17–W20)", line=dict(color="#FF3269", width=3, dash="dash")))
    fig_fc.update_layout(title=f"4-Week Night Demand Forecast ({fc['selected_model']})", paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=380)
    st.plotly_chart(fig_fc, use_container_width=True)

    f1, f2 = st.columns(2)
    with f1:
        st.subheader("Holdout Model Accuracy")
        st.dataframe(pd.DataFrame(fc["model_comparison"]), use_container_width=True, hide_index=True)
    with f2:
        st.subheader("City-Wise 4-Week Demand Prediction")
        st.dataframe(pd.DataFrame(fc["city_forecasts"]), use_container_width=True, hide_index=True)

# 7. ASK ZIPPTO AI & M7
elif page == "Ask Zippto AI & M7":
    st.subheader("Ask the Data (Read-Only Text-to-SQL Chat)")
    presets = [
        "Which city has the lowest night contribution margin?",
        "Compare night vs day on-time rate, AOV, and refund rate",
        "Show free delivery vs control experiment results",
        "Which dark stores are losing the most money at night?",
    ]
    picked = st.selectbox("Quick Prompts", [""] + presets)
    user_q = st.text_input("Or ask any business question in plain English:", value=picked)
    if st.button("Ask Zippto AI", type="primary") and user_q.strip():
        res = ask_data_assistant(ensure_database(), user_q.strip())
        st.success(res["answer"])
        with st.expander("View Executed Read-Only SQL"):
            st.code(res["sql"], language="sql")
        if res["rows"]:
            st.dataframe(pd.DataFrame(res["rows"]), use_container_width=True, hide_index=True)

    st.divider()
    st.subheader("Read-Only SQL Sandbox")
    sql_in = st.text_area(
        "Run custom SELECT query:",
        value="SELECT city, COUNT(*) AS night_orders, ROUND(AVG(contribution_margin), 2) AS cm_per_order\nFROM orders_clean WHERE since_launch = 1 AND is_night = 1\nGROUP BY city ORDER BY cm_per_order ASC",
        height=110,
    )
    if st.button("Execute SQL"):
        try:
            qres = execute_readonly_sqlite(ensure_database(), sql_in)
            st.dataframe(pd.DataFrame(qres["rows"]), use_container_width=True, hide_index=True)
        except Exception as e:
            st.error(str(e))

    st.divider()
    st.subheader("M7: AI Judgment — Where AI Helped, How We Checked It & Where AI Was Wrong")
    m1, m2, m3 = st.columns(3)
    m1.markdown("<div class='insight-box'><b>1. Where AI Helped:</b> Drafted SQL queries, powered NL-to-SQL exploration, and structured executive memos from validated query outputs.</div>", unsafe_allow_html=True)
    m2.markdown("<div class='insight-box'><b>2. How We Checked It:</b> Strict SELECT-only SQL validator + automated Python/SciPy reconciliation tests against raw CSV totals.</div>", unsafe_allow_html=True)
    m3.markdown("<div class='insight-box'><b>3. One Place AI Was Wrong:</b> Naive AI SQL grouped REFUNDED rows by their own timestamp hour — misclassifying 2,946 day refunds as night and 1,357 night refunds as day due to the exact +6.0h refund lag. Fixed by linking -R IDs to parent orders.</div>", unsafe_allow_html=True)

# 8. 12 BUSINESS QUESTIONS (M3)
elif page == "12 Business Questions (M3)":
    qs = cached_questions()
    for q in qs:
        with st.container(border=True):
            st.markdown(f"**Q{q['id']:02d}. {q['title']}**")
            st.caption(q["explanation"])
            st.dataframe(pd.DataFrame(q["rows"]), use_container_width=True, hide_index=True)
            with st.expander("View SQL Query"):
                st.code(q["sql"], language="sql")
            st.markdown(f"**Business Implication:** {q['implication']}")

# 9. CFO MEMO & DATA QUALITY (M1 / M6)
elif page == "CFO Memo & Data Quality (M1/M6)":
    memo = cached_cfo_memo()
    st.subheader(f"M6. One-Page CFO Decision Memo — {memo['headline_decision']}")
    st.markdown(f"<div class='insight-box'>{memo['decision_summary']}</div>", unsafe_allow_html=True)

    pdf_file = ROOT_DIR / "reports" / "Zippto_Night_Owl_Report.pdf"
    if pdf_file.exists():
        st.download_button(
            "Download Complete Report PDF",
            data=pdf_file.read_bytes(),
            file_name="Zippto_Night_Owl_Report.pdf",
            mime="application/pdf",
            type="primary",
        )

    ec = st.columns(3)
    for col, ev in zip(ec, memo["evidence_points"]):
        col.markdown(kpi_html(ev["title"], ev["metric"], ev["detail"]), unsafe_allow_html=True)

    st.subheader("Key Risks & 30-Day Action Plan")
    r_col, a_col = st.columns(2)
    with r_col:
        for r in memo["risks"]:
            st.warning(r)
    with a_col:
        st.dataframe(pd.DataFrame(memo["recommended_actions"]), use_container_width=True, hide_index=True)

    st.divider()
    st.subheader("M1. Data Quality & Before-vs-After Reconciliation")
    s = audit["summary"]
    recon = pd.DataFrame(
        [
            {"Stage": "1. UTC → IST Timestamp Conversion", "Before": s["raw_rows"], "Change": f"{s['timestamp_utc_converted']:,} normalized", "After": s["raw_rows"]},
            {"Stage": "2. City Name Canonicalization", "Before": s["raw_rows"], "Change": f"{s['city_variations_fixed']:,} standardized", "After": s["raw_rows"]},
            {"Stage": "3. Duplicate Order Removal", "Before": s["raw_rows"], "Change": f"-{s['duplicate_records_removed']:,}", "After": s["unique_dedup_rows"]},
            {"Stage": "4. QA / Test Order Exclusion", "Before": s["unique_dedup_rows"], "Change": f"-{s['test_orders_excluded']:,}", "After": s["unique_dedup_rows"] - s["test_orders_excluded"]},
            {"Stage": "5. Refund Linkage & Delivered Filter", "Before": s["unique_dedup_rows"] - s["test_orders_excluded"], "Change": f"-{s['cancelled_orders_excluded']:,} cancelled; {s['refund_records_linked']:,} refunds linked", "After": s["cleaned_delivered_rows"]},
        ]
    )
    st.dataframe(recon, use_container_width=True, hide_index=True)
    st.dataframe(pd.DataFrame(audit["issues_table"]), use_container_width=True, hide_index=True)
