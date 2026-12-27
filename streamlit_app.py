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

# Authentic Real Zepto App CSS matching the React design 1-to-1
st.markdown(
    """
<style>
  @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
  html, body, [class*="css"] {
    font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
  }
  .stApp { background-color: #F6F4FA; }
  header[data-testid="stHeader"] {
    background: transparent;
    height: 2.2rem;
  }
  .block-container {
    padding-top: 0.9rem !important;
    padding-bottom: 2rem !important;
    max-width: 1580px;
  }
  section[data-testid="stSidebar"] {
    background-color: #FFFFFF;
    border-right: 1px solid #EAE3F5;
  }
  section[data-testid="stSidebar"] .block-container {
    padding-top: 1rem !important;
  }
  /* Sleek Zepto Pill Sidebar Navigation */
  section[data-testid="stSidebar"] div[role="radiogroup"] {
    gap: 4px;
  }
  section[data-testid="stSidebar"] div[role="radiogroup"] label {
    width: 100%;
    padding: 8px 12px;
    border-radius: 12px;
    border: 1px solid transparent;
    transition: all 0.15s ease;
    cursor: pointer;
    margin: 0 !important;
  }
  section[data-testid="stSidebar"] div[role="radiogroup"] label:hover {
    background-color: #F5F0FC;
  }
  section[data-testid="stSidebar"] div[role="radiogroup"] label:has(input:checked) {
    background-color: #FFF0F4;
    border: 1px solid #FFC7D6;
    box-shadow: 0 2px 6px rgba(255, 50, 105, 0.08);
  }
  section[data-testid="stSidebar"] div[role="radiogroup"] label:has(input:checked) p {
    color: #FF3269 !important;
    font-weight: 700 !important;
  }
  section[data-testid="stSidebar"] div[role="radiogroup"] label > div:first-child {
    display: none !important;
  }
  section[data-testid="stSidebar"] div[role="radiogroup"] label p {
    font-size: 13px !important;
    font-weight: 600;
    color: #4B3D63;
  }
  /* Zepto Top Header Bar */
  .zepto-topbar {
    background: linear-gradient(90deg, #34005E 0%, #490082 52%, #5E00A6 100%);
    color: #FFFFFF;
    padding: 12px 20px;
    border-radius: 18px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 12px;
    box-shadow: 0 8px 24px -8px rgba(52, 0, 94, 0.4);
  }
  .zepto-hero {
    background: linear-gradient(120deg, #34005E 0%, #4D008A 55%, #6B00B8 100%);
    color: white;
    padding: 1.35rem 1.65rem;
    border-radius: 20px;
    margin: 0.4rem 0 0.9rem 0;
    box-shadow: 0 10px 25px -8px rgba(52, 0, 94, 0.35);
  }
  .zepto-badge {
    display: inline-block;
    background: rgba(255,255,255,0.16);
    color: #fff;
    padding: 3px 11px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    margin-bottom: 8px;
  }
  .kpi-card {
    background: #FFFFFF;
    border: 1px solid #EAE3F5;
    border-radius: 18px;
    padding: 14px 15px;
    min-height: 124px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    box-shadow: 0 2px 8px rgba(59, 0, 106, 0.04);
  }
  .kpi-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 6px;
  }
  .kpi-label { font-size: 11.5px; font-weight: 700; color: #5E5273; line-height: 1.25; }
  .kpi-ico {
    width: 28px;
    height: 28px;
    border-radius: 9px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    flex-shrink: 0;
  }
  .kpi-value { font-size: 22px; font-weight: 800; color: #1A0B2E; margin: 6px 0 4px 0; }
  .kpi-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    flex-wrap: wrap;
  }
  .delta-up {
    background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0;
    padding: 1px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700;
  }
  .delta-down {
    background: #FFF1F2; color: #E11D48; border: 1px solid #FECDD3;
    padding: 1px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700;
  }
  .delta-neutral {
    background: #F3EFFA; color: #5B0099; border: 1px solid #DFD4F2;
    padding: 1px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700;
  }
  .kpi-sub { font-size: 10.5px; color: #7B6E91; }
  .shortcut-card {
    background: #FFFFFF;
    border: 1px solid #EAE3F5;
    border-radius: 16px;
    padding: 13px 14px;
    min-height: 106px;
    box-shadow: 0 2px 6px rgba(59, 0, 106, 0.03);
  }
  .shortcut-title { font-size: 12.5px; font-weight: 800; color: #1A0B2E; margin-top: 8px; }
  .shortcut-desc { font-size: 11px; color: #6B5E80; margin-top: 2px; line-height: 1.3; }
  .insight-box {
    background: #FAF7FF;
    border: 1px solid #DFD4F2;
    border-left: 4px solid #FF3269;
    border-radius: 12px;
    padding: 12px 14px;
    font-size: 12.5px;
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


def kpi_html(label: str, val: str, sub: str, icon: str = "📊", icon_bg: str = "#F2E9FF", delta: float | None = None) -> str:
    if delta is None:
        badge = '<span class="delta-neutral">Verified</span>'
    elif delta >= 0:
        badge = f'<span class="delta-up">↗ +{delta}%</span>'
    else:
        badge = f'<span class="delta-down">↘ {delta}%</span>'
    return f"""
    <div class="kpi-card">
      <div class="kpi-top">
        <span class="kpi-label">{label}</span>
        <span class="kpi-ico" style="background:{icon_bg};">{icon}</span>
      </div>
      <div class="kpi-value">{val}</div>
      <div class="kpi-foot">
        {badge}
        <span class="kpi-sub">{sub}</span>
      </div>
    </div>
    """


INDIA_OUTLINE_LON = [
    74.5, 76.2, 77.8, 79.5, 78.9, 79.1, 81.0, 80.2, 81.5, 83.5,
    85.8, 88.1, 88.2, 88.9, 89.8, 91.6, 92.8, 94.8, 96.5, 97.4,
    96.2, 95.2, 94.5, 93.4, 92.8, 92.3, 91.3, 91.8, 90.0, 89.8,
    88.6, 88.9, 87.5, 86.8, 85.6, 84.4, 83.3, 82.2, 80.8, 80.1,
    80.3, 79.8, 79.9, 78.9, 78.1, 77.55, 76.8, 76.2, 75.4, 74.8,
    74.1, 73.7, 73.3, 72.85, 72.7, 72.6, 71.6, 70.2, 69.0, 69.8,
    68.5, 69.5, 71.1, 70.6, 69.8, 70.8, 72.6, 73.8, 74.6, 75.2,
    74.1, 73.8, 74.3, 74.5,
]
INDIA_OUTLINE_LAT = [
    37.0, 36.8, 35.6, 34.4, 32.8, 31.2, 30.2, 28.9, 28.0, 27.5,
    26.8, 26.7, 27.9, 27.2, 26.8, 26.9, 27.6, 28.8, 29.2, 28.1,
    27.0, 25.8, 24.5, 23.0, 22.0, 23.7, 23.9, 25.1, 25.2, 26.1,
    25.2, 22.0, 21.5, 20.6, 19.8, 18.8, 17.7, 16.6, 15.8, 14.2,
    13.0, 11.4, 10.2, 9.2, 8.7, 8.08, 8.7, 9.9, 11.8, 13.0,
    14.8, 15.6, 17.0, 19.0, 20.4, 21.6, 20.8, 21.0, 22.3, 22.9,
    23.6, 24.3, 24.6, 25.8, 26.8, 27.9, 28.9, 30.2, 31.3, 32.3,
    33.2, 34.4, 35.8, 37.0,
]

LABEL_POS = {
    "Gurugram": "top right",
    "Mumbai": "middle left",
    "Hyderabad": "middle right",
    "Bengaluru": "bottom right",
}


def render_india_map(city_rows: list[dict], mode: str = "profitability"):
    fig = go.Figure()
    fig.add_trace(
        go.Scatter(
            x=INDIA_OUTLINE_LON,
            y=INDIA_OUTLINE_LAT,
            mode="lines",
            fill="toself",
            fillcolor="#FFFFFF",
            line=dict(color="#9F7AEA", width=2),
            hoverinfo="skip",
            showlegend=False,
        )
    )
    hub_pts = [CITY_GEO["Gurugram"], CITY_GEO["Mumbai"], CITY_GEO["Hyderabad"], CITY_GEO["Bengaluru"], CITY_GEO["Gurugram"]]
    fig.add_trace(
        go.Scatter(
            x=[p["lon"] for p in hub_pts],
            y=[p["lat"] for p in hub_pts],
            mode="lines",
            line=dict(color="#DFD1F4", width=1.2, dash="dot"),
            hoverinfo="skip",
            showlegend=False,
        )
    )

    max_orders = max(
        [int(r.get("night_orders") or r.get("orders") or r.get("four_week_total") or 1) for r in city_rows] + [1]
    )

    buckets = {"Heavy Loss (<-₹15)": [], "Near Break-Even": [], "Profitable": [], "Forecast Hub": []}
    for r in city_rows:
        c = r["city"]
        geo = CITY_GEO.get(c)
        if not geo:
            continue
        orders_v = int(r.get("night_orders") or r.get("orders") or r.get("four_week_total") or 0)
        cm_v = float(r.get("night_cm_per_order", r.get("cm_per_order", 0)))
        if mode == "forecast":
            cat = "Forecast Hub"
        elif cm_v >= 0:
            cat = "Profitable"
        elif cm_v > -15:
            cat = "Near Break-Even"
        else:
            cat = "Heavy Loss (<-₹15)"
        buckets[cat].append((c, geo["lat"], geo["lon"], orders_v, cm_v))

    palette = {
        "Heavy Loss (<-₹15)": "#FF3269",
        "Near Break-Even": "#F59E0B",
        "Profitable": "#00B259",
        "Forecast Hub": "#5B0099",
    }

    for cat, items in buckets.items():
        if not items:
            continue
        sizes = [18 + (it[3] / max_orders) * 20 for it in items]
        fig.add_trace(
            go.Scatter(
                x=[it[2] for it in items],
                y=[it[1] for it in items],
                mode="markers+text",
                name=cat,
                text=[f"<b>{it[0]}</b><br>₹{it[4]:.2f}/ord" for it in items],
                textposition=[LABEL_POS.get(it[0], "top center") for it in items],
                textfont=dict(size=11, color="#1A0B2E"),
                marker=dict(size=sizes, color=palette[cat], opacity=0.92, line=dict(color="#FFFFFF", width=2.5)),
                customdata=[[it[0], it[3], it[4]] for it in items],
                hovertemplate="<b>%{customdata[0]}</b><br>Night Orders: %{customdata[1]:,}<br>Margin/Order: ₹%{customdata[2]:.2f}<extra></extra>",
            )
        )

    fig.update_layout(
        height=410,
        margin=dict(l=10, r=10, t=12, b=10),
        paper_bgcolor="#FAF7FF",
        plot_bgcolor="#FAF7FF",
        xaxis=dict(range=[66.5, 98.5], showgrid=False, zeroline=False, showticklabels=False),
        yaxis=dict(range=[6.5, 38.0], showgrid=False, zeroline=False, showticklabels=False, scaleanchor="x", scaleratio=1.08),
        legend=dict(orientation="h", yanchor="bottom", y=1.01, xanchor="left", x=0),
    )
    st.plotly_chart(fig, use_container_width=True)


# Ensure DB exists at startup
ensure_database()
audit = load_audit()

NAV_OPTIONS = [
    "🏠  Home Overview",
    "💰  Night Profit & Loss (M2)",
    "🛍️  Orders & Demand",
    "🧪  Free Delivery Test (M4)",
    "👥  Customer Habits (Bonus)",
    "📈  4-Week Forecast (Bonus)",
    "🤖  Ask Zippto AI & M7",
    "❓  12 Business Questions (M3)",
    "📄  CFO Memo & Data Quality (M1/M6)",
]

if "nav_choice" not in st.session_state:
    st.session_state["nav_choice"] = NAV_OPTIONS[0]

# Sidebar matching React App Layout
with st.sidebar:
    st.markdown(
        """
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-size:28px;font-weight:900;color:#490082;letter-spacing:-1px;">zepto</span>
          <span style="background:#FF3269;color:#fff;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:800;">NIGHT OWL</span>
        </div>
        <div style="font-size:10px;font-weight:800;letter-spacing:0.08em;color:#8A7CA3;margin:8px 0 6px 2px;">NAVIGATION</div>
        """,
        unsafe_allow_html=True,
    )

    selected_nav = st.radio("Navigate", NAV_OPTIONS, key="nav_choice", label_visibility="collapsed")
    page = selected_nav.split("  ", 1)[1]

    st.markdown(
        f"""
        <div style="margin-top:18px;padding:14px;border-radius:16px;background:linear-gradient(135deg,#3B006A,#5E00A6);color:white;">
          <div style="font-size:12px;font-weight:800;margin-bottom:4px;">🤖 Need quick answers?</div>
          <div style="font-size:11px;color:#E9D8FD;line-height:1.35;">
            Select <b>Ask Zippto AI & M7</b> to ask questions in plain English with verified SQL.
          </div>
          <div style="margin-top:8px;font-size:10px;color:#A7F3D0;font-family:monospace;">
            Dataset {audit['version_id']} · {audit['summary']['cleaned_delivered_rows']:,} rows
          </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

# Zepto Purple Top Header Bar (Matching React Header)
st.markdown(
    f"""
    <div class="zepto-topbar">
      <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:24px;font-weight:900;letter-spacing:-1px;">zepto</span>
          <span style="background:#FF3269;padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;">⚡ NIGHT OWL</span>
        </div>
        <div style="border-left:1px solid rgba(255,255,255,0.2);padding-left:12px;font-size:11px;">
          <div style="font-weight:700;">📍 Live Analytics · <span style="color:#6EE7B7;">10-Min SLA Ready</span></div>
          <div style="color:#E9D8FD;font-size:10px;">Bengaluru, Mumbai, Gurugram & Hyderabad</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:12px;">
        <div style="text-align:right;font-size:10px;color:#E9D8FD;">
          <div>340,249 raw → 316,981 clean</div>
          <div style="color:#6EE7B7;font-family:monospace;">Dataset {audit['version_id']}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;background:rgba(255,255,255,0.16);padding:5px 11px;border-radius:12px;">
          <span style="background:#FF3269;width:24px;height:24px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;">AK</span>
          <div style="line-height:1.15;">
            <div style="font-size:11px;font-weight:700;">Arvind Krishnan</div>
            <div style="font-size:9.5px;color:#E9D8FD;">CFO</div>
          </div>
        </div>
      </div>
    </div>
    """,
    unsafe_allow_html=True,
)

# Horizontal Zepto Pill Filter Bar + Quick AI Search (Matching React Filter Strip)
f1, f2, f3, f4, f5 = st.columns([2.2, 2.0, 1.3, 1.3, 1.8])
with f1:
    city_filter = st.segmented_control(
        "City",
        ["all", "Bengaluru", "Mumbai", "Gurugram", "Hyderabad"],
        default="all",
        format_func=lambda x: "All Cities" if x == "all" else x,
        label_visibility="collapsed",
    ) or "all"
with f2:
    band_filter = st.segmented_control(
        "Hour Band",
        ["all", "night", "day"],
        default="all",
        format_func=lambda x: {"all": "🕒 All Hours", "night": "🌙 Night (12–4 AM)", "day": "☀️ Daytime"}[x],
        label_visibility="collapsed",
    ) or "all"
with f3:
    exp_filter = st.selectbox(
        "Experiment Group",
        ["all", "free_delivery", "control"],
        format_func=lambda x: {"all": "All Experiment Groups", "free_delivery": "Free Delivery", "control": "Control"}[x],
        label_visibility="collapsed",
    )
with f4:
    week_options = ["all"] + [str(w) for w in range(1, 17)]
    week_filter = st.selectbox(
        "Week",
        week_options,
        format_func=lambda x: "All 16 Weeks (Aug–Nov)" if x == "all" else f"Week {x}",
        label_visibility="collapsed",
    )
with f5:
    quick_ai = st.text_input(
        "Ask AI",
        placeholder='Ask AI: "lowest margin city?"',
        label_visibility="collapsed",
    )
    if quick_ai.strip():
        res_quick = ask_data_assistant(ensure_database(), quick_ai.strip())
        st.info(f"**Zippto AI:** {res_quick['answer']}")

# 1. HOME OVERVIEW
if page == "Home Overview":
    ov = cached_overview(city_filter, band_filter, week_filter, exp_filter)
    k = ov["kpis"]

    st.markdown(
        f"""
        <div class="zepto-hero">
          <div class="zepto-badge">🌙 NIGHT OWL EXECUTIVE SUMMARY · 12 AM – 4 AM IST</div>
          <div style="font-size:22px;font-weight:800;line-height:1.25;">Is Midnight Delivery Making Money or Burning Cash?</div>
          <div style="font-size:12px;color:#E9D8FD;margin-top:6px;">
            Across <b>{ov['night_orders_total']:,}</b> post-launch night orders, riders deliver <b>{ov['on_time_pct']:.2f}%</b> overall on-time — yet midnight store fixed costs & lower basket sizes create losses in Hyderabad & Gurugram while Bengaluru & Mumbai are near break-even.
          </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    # 5 Zepto Quick Shortcut Cards
    sc_cols = st.columns(5)
    shortcuts = [
        ("₹", "#FFE8EE", "#FF3269", "Night Profit & Loss", "See why Hyderabad & Gurugram lose money"),
        ("🧪", "#F2E9FF", "#5B0099", "Free Delivery Test", "+14.85% more orders, check if profitable"),
        ("🤖", "#E0F2FE", "#0284C7", "Ask Zippto AI", "Type any question in plain English"),
        ("📄", "#ECFDF5", "#059669", "CFO Decision Memo", "1-page summary & exportable PDF"),
        ("🛡️", "#FEF3C7", "#D97706", "Data Health Check", "How 340K raw rows were cleaned"),
    ]
    for col, (ico, bg, fg, ttl, dsc) in zip(sc_cols, shortcuts):
        col.markdown(
            f"""
            <div class="shortcut-card">
              <div style="width:32px;height:32px;border-radius:10px;background:{bg};color:{fg};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;">{ico}</div>
              <div class="shortcut-title">{ttl}</div>
              <div class="shortcut-desc">{dsc}</div>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.write("")

    cols = st.columns(7)
    cards = [
        ("Delivered Orders", f"{k['total_orders']['value']:,}", "W9–16 vs W1–8", "🛍️", "#F2E9FF", k["total_orders"]["change_pct"]),
        ("Total Sales (GMV)", fmt_inr(k["total_gmv"]["value"]), "W9–16 vs W1–8", "📈", "#E0F2FE", k["total_gmv"]["change_pct"]),
        ("Net Revenue", fmt_inr(k["net_revenue"]["value"]), "22% Margin + Fee", "₹", "#ECFDF5", k["net_revenue"]["change_pct"]),
        ("Avg Basket (AOV)", f"₹{k['aov']['value']:,.2f}", "W9–16 vs W1–8", "📦", "#FEF3C7", k["aov"]["change_pct"]),
        ("Margin / Order", f"₹{k['contribution_margin_per_order']['value']:,.2f}", "Post vs Pre-launch", "%", "#ECFDF5", k["contribution_margin_per_order"]["change_pct"]),
        ("Repeat Rate", f"{k['repeat_customer_rate']['value']:.2f}%", "pp change W9–16", "🔁", "#F2E9FF", k["repeat_customer_rate"]["change_pct"]),
        ("On-Time SLA %", f"{ov['on_time_pct']:.2f}%", "Night: 80.3% vs Day: 66.6%", "✅", "#ECFDF5", None),
    ]
    for col, (lbl, val, sub, ico, bg, chg) in zip(cols, cards):
        col.markdown(kpi_html(lbl, val, sub, ico, bg, chg), unsafe_allow_html=True)

    st.markdown("### Key Takeaways at a Glance")
    for ins in ov["executive_insights"]:
        st.markdown(f"<div class='insight-box'>{ins}</div>", unsafe_allow_html=True)

    c1, c2 = st.columns(2)
    df_wk = pd.DataFrame(ov["charts"]["weekly_trend"]).rename(
        columns={
            "day_orders": "Daytime Orders",
            "night_orders": "Night Owl Orders",
            "gmv": "Gross GMV (₹)",
            "net_revenue": "Net Revenue (₹)",
        }
    )
    with c1:
        fig_wk = px.bar(
            df_wk,
            x="week",
            y=["Daytime Orders", "Night Owl Orders"],
            title="Weekly Orders Trend (Day vs Night Owl)",
            labels={"week": "Week", "value": "Orders"},
            color_discrete_map={"Daytime Orders": "#C9B8E8", "Night Owl Orders": "#FF3269"},
        )
        fig_wk.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=360, legend_title_text="")
        st.plotly_chart(fig_wk, use_container_width=True)

    with c2:
        fig_rev = px.area(
            df_wk,
            x="week",
            y=["Gross GMV (₹)", "Net Revenue (₹)"],
            title="Gross GMV vs Net Revenue (16 Weeks)",
            labels={"week": "Week", "value": "Amount (₹)"},
            color_discrete_map={"Gross GMV (₹)": "#5B0099", "Net Revenue (₹)": "#00B259"},
        )
        fig_rev.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=360, legend_title_text="")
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
            labels={"night_cm_per_order": "Contribution Margin / Night Order (₹)", "city": "City"},
            color=df_city["night_cm_per_order"].apply(lambda x: "Positive" if x >= 0 else "Loss"),
            color_discrete_map={"Positive": "#00B259", "Loss": "#FF3269"},
        )
        fig_cm.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=410, showlegend=False)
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
        ("Night GMV", fmt_inr(s["night_gmv"]), f"{s['night_orders']:,} night orders", "₹", "#F2E9FF"),
        ("Night Net Revenue", fmt_inr(s["night_net_revenue"]), "22% GM + Delivery Fee", "📈", "#E0F2FE"),
        ("Rider Cost", fmt_inr(s["total_rider_cost"]), "₹58 / night order", "🛵", "#FEF3C7"),
        ("Packaging Cost", fmt_inr(s["total_packaging_cost"]), "₹7 / order", "📦", "#FEF3C7"),
        ("Night Store Fixed", fmt_inr(s["total_store_cost"]), "₹2,300/store-night (896)", "🏪", "#FFE8EE"),
        ("Total Night P&L", fmt_inr(s["total_contribution_margin"]), f"₹{s['cm_per_order']:.2f} / order", "📉", "#FFE8EE"),
    ]
    for col, (lbl, val, sub, ico, bg) in zip(cols, m2_cards):
        col.markdown(kpi_html(lbl, val, sub, ico, bg), unsafe_allow_html=True)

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
        fig_wf.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", height=410, showlegend=False)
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
    c1.markdown(kpi_html("Treatment (Free Delivery)", f"{g['treatment']['observed_share_pct']}%", f"{g['treatment']['observed_users']:,} users · {g['treatment']['night_orders']:,} orders", "🧪", "#FFE8EE"), unsafe_allow_html=True)
    c2.markdown(kpi_html("Control (Normal Delivery)", f"{g['control']['observed_share_pct']}%", f"{g['control']['observed_users']:,} users · {g['control']['night_orders']:,} orders", "⚖️", "#F2E9FF"), unsafe_allow_html=True)
    c3.markdown(kpi_html("SRM & Balance Audit", rb["overall_srm_status"], f"Split p={rb['split_ratio_p_value']} · Pre-orders p={rb['pre_launch_orders_p_value']}", "✅", "#ECFDF5"), unsafe_allow_html=True)

    st.subheader("Statistical Hypothesis Scorecard (User-Level ITT)")
    st.dataframe(pd.DataFrame(exp["comparisons"]), use_container_width=True, hide_index=True)

    wt = pd.DataFrame(exp["weekly_trend"]).rename(
        columns={"treatment_orders_per_user": "Free Delivery", "control_orders_per_user": "Control"}
    )
    w1, w2 = st.columns(2)
    with w1:
        fig_wt = px.line(wt, x="week", y=["Free Delivery", "Control"], title="Weekly Night Orders / Assigned User (W9–W16)", color_discrete_map={"Free Delivery": "#FF3269", "Control": "#5B0099"})
        fig_wt.update_layout(paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF", legend_title_text="")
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
    for col, (l, v, s_txt, ico) in zip(
        cols,
        [
            ("Unique Customers", f"{ck['unique_customers']:,}", "16-week total", "👥"),
            ("New Since Launch", f"{ck['new_customers_since_launch']:,}", "First order W9+", "🆕"),
            ("Returning Customers", f"{ck['returning_customers']:,}", "2+ orders", "🔁"),
            ("Repeat Rate", f"{ck['repeat_rate_pct']}%", "All delivered orders", "⭐"),
            ("Avg Orders / User", str(ck["avg_orders_per_customer"]), "16-week average", "🛒"),
        ],
    ):
        col.markdown(kpi_html(l, v, s_txt, ico), unsafe_allow_html=True)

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
    for col, (l, v, s_txt, ico) in zip(
        cols,
        [
            ("Predicted 4W Orders", f"{op['predicted_4w_orders']:,}", f"{op['avg_orders_per_night']} / night", "📈"),
            ("Riders Needed / Night", str(op["recommended_riders_per_night"]), "8 orders / rider shift", "🛵"),
            ("4W Rider Budget", fmt_inr(op["estimated_rider_budget_inr"]), "₹58 / night order", "💰"),
            ("4W Packaging Budget", fmt_inr(op["estimated_packaging_budget_inr"]), f"{op['recommended_night_stores']} active night stores", "📦"),
        ],
    ):
        col.markdown(kpi_html(l, v, s_txt, ico), unsafe_allow_html=True)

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
        col.markdown(kpi_html(ev["title"], ev["metric"], ev["detail"], "📌"), unsafe_allow_html=True)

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
