"""Generate the complete public PDF Report for Zippto Night Owl directly from validated analytics."""

from __future__ import annotations

import html
import json
import os
import subprocess
import sys
from pathlib import Path

ENGINE_ROOT = Path(__file__).resolve().parent
WORKSPACE_ROOT = ENGINE_ROOT.parent
sys.path.insert(0, str(ENGINE_ROOT))

from app.services.ai_analyst import generate_cfo_memo
from app.services.business_questions import run_all_business_questions
from app.services.customer_analyzer import analyze_customers
from app.services.experiment_analyzer import analyze_experiment
from app.services.forecast_engine import forecast_night_demand
from app.services.margin_calculator import get_night_profitability


def build_report() -> Path:
    processed_dir = WORKSPACE_ROOT / "data" / "processed"
    db_path = str(processed_dir / "zippto_analytics.db")
    with open(processed_dir / "audit_summary.json", encoding="utf-8") as f:
        audit = json.load(f)

    profit = get_night_profitability(db_path)
    questions = run_all_business_questions(db_path)
    exp = analyze_experiment(db_path)
    cust = analyze_customers(db_path)
    fc = forecast_night_demand(db_path)
    memo = generate_cfo_memo(db_path, str(processed_dir))

    s = audit["summary"]
    p_sum = profit["summary"]
    day_b = profit["day_benchmark"]

    # Build HTML tables
    m1_rows = "".join(
        f"<tr><td>{html.escape(r['issue'])}</td><td class='num'>{r['affected_rows']:,}</td><td>{html.escape(r['severity'])}</td><td>{html.escape(r['status'])}</td><td>{html.escape(r['description'])}</td></tr>"
        for r in audit["issues_table"]
    )
    city_rows = "".join(
        f"<tr><td><b>{html.escape(c['city'])}</b></td><td class='num'>{c['orders']:,}</td><td class='num'>₹{c['net_revenue']:,.0f}</td><td class='num'>₹{c['store_cost']:,.0f}</td><td class='num {'neg' if c['total_cm']<0 else 'pos'}'>₹{c['total_cm']:,.2f}</td><td class='num {'neg' if c['cm_per_order']<0 else 'pos'}'>₹{c['cm_per_order']:.2f}</td><td>{html.escape(c['status'])}</td></tr>"
        for c in profit["by_city"]
    )
    hour_rows = "".join(
        f"<tr><td>{html.escape(h['label'])}</td><td class='num'>{h['orders']:,}</td><td class='num'>₹{h['net_revenue']:,.0f}</td><td class='num'>₹{h['rider_cost']:,.0f}</td><td class='num'>₹{h['store_cost']:,.0f}</td><td class='num {'neg' if h['cm_per_order']<0 else 'pos'}'>₹{h['cm_per_order']:.2f}</td></tr>"
        for h in profit["by_hour"]
    )

    q_blocks = ""
    for q in questions:
        hdrs = "".join(f"<th>{html.escape(c)}</th>" for c in q["columns"])
        body = "".join(
            "<tr>" + "".join(f"<td class='mono'>{html.escape(str(r.get(c, '')))}</td>" for c in q["columns"]) + "</tr>"
            for r in q["rows"]
        )
        q_blocks += f"""
        <div class="qbox">
          <div class="qtitle">Q{q['id']:02d}. {html.escape(q['title'])}</div>
          <table><thead><tr>{hdrs}</tr></thead><tbody>{body}</tbody></table>
          <pre>{html.escape(q['sql'])}</pre>
          <div class="imp"><b>Implication:</b> {html.escape(q['implication'])}</div>
        </div>
        """

    exp_rows = "".join(
        f"<tr><td><b>{html.escape(c['metric'])}</b></td><td>{html.escape(c['scope'])}</td><td class='num'>{c['treatment_value']}</td><td class='num'>{c['control_value']}</td><td class='num'>{c['relative_lift_pct']:+.2f}%</td><td class='mono'>[{c['ci_95'][0]}, {c['ci_95'][1]}]</td><td class='mono'>{c['p_value']:.2e}</td></tr>"
        for c in exp["comparisons"]
    )

    ev_cards = "".join(
        f"<div class='card'><h4>{html.escape(e['title'])}</h4><div class='big'>{html.escape(e['metric'])}</div><p>{html.escape(e['detail'])}</p></div>"
        for e in memo["evidence_points"]
    )
    risk_lis = "".join(f"<li>{html.escape(r)}</li>" for r in memo["risks"])
    act_rows = "".join(
        f"<tr><td><b>{html.escape(a['owner'])}</b></td><td>{html.escape(a['action'])}</td><td>{html.escape(a['expected_impact'])}</td></tr>"
        for a in memo["recommended_actions"]
    )

    cust_rows = "".join(
        f"<tr><td><b>{html.escape(r['segment'])}</b></td><td class='num'>{r['customers']:,}</td><td class='num'>{r['avg_daytime_orders']}</td><td class='num'>{r['avg_total_orders']}</td><td class='num'>{r['repeat_rate_pct']}%</td><td class='num'>₹{r['avg_gmv_per_customer']:,.0f}</td></tr>"
        for r in cust["night_vs_day_comparison"]
    )

    html_doc = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<title>Zippto Night Owl — Complete Analytical Report</title>
<style>
  @page {{ size: A4; margin: 14mm; }}
  body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #1A0B2E; font-size: 11px; line-height: 1.45; }}
  .hero {{ background: linear-gradient(135deg, #34005E, #5E00A6); color: white; padding: 18px 22px; border-radius: 12px; margin-bottom: 16px; }}
  .hero h1 {{ margin: 0 0 4px 0; font-size: 20px; }}
  .hero p {{ margin: 0; font-size: 11px; color: #E9D8FD; }}
  .badge {{ display: inline-block; background: #FF3269; color: white; padding: 2px 8px; border-radius: 99px; font-size: 9px; font-weight: bold; text-transform: uppercase; margin-bottom: 6px; }}
  h2 {{ color: #3B006A; border-bottom: 2px solid #E5DDF2; padding-bottom: 4px; margin: 18px 0 10px 0; font-size: 14px; page-break-after: avoid; }}
  .grid3 {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 12px; }}
  .card {{ background: #FAF7FF; border: 1px solid #E5DDF2; border-radius: 10px; padding: 10px; }}
  .card h4 {{ margin: 0 0 4px 0; font-size: 11px; color: #3B006A; }}
  .big {{ font-size: 13px; font-weight: 800; color: #FF3269; margin-bottom: 4px; font-family: Consolas, monospace; }}
  table {{ width: 100%; border-collapse: collapse; margin: 8px 0 12px 0; font-size: 10px; }}
  th, td {{ border: 1px solid #E5DDF2; padding: 5px 7px; text-align: left; }}
  th {{ background: #F3EFFA; color: #3B006A; font-weight: 700; }}
  .num {{ text-align: right; font-family: Consolas, monospace; }}
  .mono {{ font-family: Consolas, monospace; }}
  .neg {{ color: #E11D48; font-weight: 700; }}
  .pos {{ color: #059669; font-weight: 700; }}
  .qbox {{ border: 1px solid #E5DDF2; border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; page-break-inside: avoid; }}
  .qtitle {{ font-weight: 700; color: #1A0B2E; margin-bottom: 4px; font-size: 11px; }}
  pre {{ background: #F8F6FC; border: 1px solid #E5DDF2; padding: 6px; border-radius: 6px; font-size: 8.5px; white-space: pre-wrap; margin: 5px 0; }}
  .imp {{ font-size: 10px; color: #374151; }}
  .pagebreak {{ page-break-before: always; }}
</style>
</head>
<body>
  <div class="hero">
    <div class="badge">Zippto Night Owl · Official Submission Report</div>
    <h1>Midnight Delivery Profitability, Free-Delivery Experiment & AI BI Report</h1>
    <p>Dataset Version: {html.escape(audit['version_id'])} · Observation: {html.escape(audit['date_range']['min_date_ist'])} to {html.escape(audit['date_range']['max_date_ist'])} (IST) · Night Launch: 28 Sep 2026 (W9)</p>
  </div>

  <h2>M6. One-Page CFO Decision Memorandum</h2>
  <div class="card" style="margin-bottom:10px;">
    <h4>DECISION: {html.escape(memo['headline_decision'])}</h4>
    <p style="margin:4px 0 0 0;">{html.escape(memo['decision_summary'])}</p>
  </div>
  <div class="grid3">{ev_cards}</div>
  <p><b>Key Risks:</b></p>
  <ul>{risk_lis}</ul>
  <table>
    <thead><tr><th>Owner</th><th>Recommended Action</th><th>Expected Impact</th></tr></thead>
    <tbody>{act_rows}</tbody>
  </table>

  <div class="pagebreak"></div>
  <h2>M1. Data Quality & Cleaning Audit (Before vs After)</h2>
  <p>Raw rows ingested: <b>{s['raw_rows']:,}</b> → Deduplicated: <b>{s['unique_dedup_rows']:,}</b> (-{s['duplicate_records_removed']:,} duplicates) → Excluding test orders: <b>{s['unique_dedup_rows']-s['test_orders_excluded']:,}</b> (-{s['test_orders_excluded']:,} test) → Final Delivered Orders: <b>{s['cleaned_delivered_rows']:,}</b> ({s['cancelled_orders_excluded']:,} cancelled isolated; {s['refund_records_linked']:,} refund rows linked by parent order_id).</p>
  <table>
    <thead><tr><th>Issue</th><th>Rows Affected</th><th>Severity</th><th>Status</th><th>Description & Fix</th></tr></thead>
    <tbody>{m1_rows}</tbody>
  </table>

  <h2>M2. Night Unit Economics (00:00–04:00 IST Since Launch)</h2>
  <p>Formula: <code>CM = [22% × (GMV - Discount) + Delivery Fee] - Rider Cost - Packaging (₹7) - Store Cost (₹2,300/store/night across 896 store-nights)</code>. Night orders are <b>NOT margin-positive</b> overall (<b>₹{p_sum['cm_per_order']:.2f}/order</b> vs Daytime <b>+₹{day_b['day_cm_per_order']:.2f}/order</b>; total 8-week night loss = <b>₹{p_sum['total_contribution_margin']:,.2f}</b>).</p>
  <table>
    <thead><tr><th>City</th><th>Night Orders</th><th>Net Revenue</th><th>Night Store Cost</th><th>Total Night CM</th><th>CM / Order</th><th>Status</th></tr></thead>
    <tbody>{city_rows}</tbody>
  </table>
  <table>
    <thead><tr><th>Night Hour (IST)</th><th>Orders</th><th>Net Revenue</th><th>Rider Cost</th><th>Store Cost</th><th>CM / Order</th></tr></thead>
    <tbody>{hour_rows}</tbody>
  </table>

  <div class="pagebreak"></div>
  <h2>M4. Free Delivery Experiment Readout (User-Level ITT, N = 42,000)</h2>
  <p>Randomization check: Split = {exp['groups']['treatment']['observed_users']:,} Treatment vs {exp['groups']['control']['observed_users']:,} Control (SRM p = {exp['randomization_balance']['split_ratio_p_value']}, Pre-launch order balance p = {exp['randomization_balance']['pre_launch_orders_p_value']}). Novelty check: Early W9–10 avg lift = +{exp['novelty_analysis']['early_weeks_avg_lift_pct']}% vs Late W15–16 = +{exp['novelty_analysis']['late_weeks_avg_lift_pct']}% ({exp['novelty_analysis']['interpretation']}).</p>
  <table>
    <thead><tr><th>Metric</th><th>Scope</th><th>Free Delivery</th><th>Control</th><th>% Lift</th><th>95% CI</th><th>P-Value</th></tr></thead>
    <tbody>{exp_rows}</tbody>
  </table>

  <h2>M7. AI Judgment & Verification</h2>
  <div class="grid3">
    <div class="card"><h4>Where AI Helped</h4><p>Drafted SQL explorations, powered the read-only Text-to-SQL assistant, and structured executive narrative summaries from verified database results.</p></div>
    <div class="card"><h4>How We Checked It</h4><p>All SQL runs through a SELECT-only validator; every answer prints its exact SQL and is cross-checked by automated Python/SciPy assertions.</p></div>
    <div class="card"><h4>One Place AI Was Wrong</h4><p>Naive AI SQL grouped REFUNDED rows by their own created_at hour. Because refunds are stamped +6.0h after parent orders, this misclassified 2,946 day refunds as night and 1,357 night refunds as day—fixed by linking -R IDs to parent orders.</p></div>
  </div>

  <h2>Bonus. Daytime Behavior & 4-Week Night Demand Forecast</h2>
  <table>
    <thead><tr><th>Customer Segment (W9–16)</th><th>Users</th><th>Avg Day Orders</th><th>Avg Total Orders</th><th>Repeat Rate</th><th>Avg GMV/User</th></tr></thead>
    <tbody>{cust_rows}</tbody>
  </table>
  <p><i>Observational caveat:</i> Night users are self-selected active customers; causal claims rely on the randomized Experiment Lab rather than observational comparisons.</p>
  <p><b>4-Week Night Demand Forecast (W17–W20, {html.escape(fc['selected_model'])}):</b> Predicted <b>{fc['operations_plan']['predicted_4w_orders']:,}</b> night orders (~<b>{fc['operations_plan']['avg_orders_per_night']}</b>/night), requiring ~<b>{fc['operations_plan']['recommended_riders_per_night']}</b> riders/night.</p>

  <div class="pagebreak"></div>
  <h2>M3. All 12 Business Questions (Verified SQL & Outputs)</h2>
  {q_blocks}
</body>
</html>
"""

    reports_dir = WORKSPACE_ROOT / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    html_path = reports_dir / "Zippto_Night_Owl_Report.html"
    pdf_path = reports_dir / "Zippto_Night_Owl_Report.pdf"
    html_path.write_text(html_doc, encoding="utf-8")

    edge_exe = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
    if os.path.exists(edge_exe):
        subprocess.run(
            [
                edge_exe,
                "--headless",
                "--disable-gpu",
                "--no-sandbox",
                f"--print-to-pdf={pdf_path}",
                "--no-pdf-header-footer",
                html_path.as_uri(),
            ],
            check=True,
            timeout=60,
        )
    return pdf_path


if __name__ == "__main__":
    out = build_report()
    print(f"Generated PDF report: {out} ({out.stat().st_size} bytes)")
