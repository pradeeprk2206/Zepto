"""Automated verification tests for Zippto Night Owl Analytics Engine."""

import os
import sys
from pathlib import Path

ENGINE_ROOT = Path(__file__).resolve().parents[1]
WORKSPACE_ROOT = ENGINE_ROOT.parent
sys.path.insert(0, str(ENGINE_ROOT))

from app.services.data_cleaner import run_cleaning_pipeline
from app.services.business_questions import run_all_business_questions
from app.services.experiment_analyzer import analyze_experiment
from app.services.forecast_engine import forecast_night_demand
from app.services.ai_analyst import ask_data_assistant, generate_cfo_memo
from app.utils.validators import validate_readonly_sql


def run_all_checks() -> None:
    raw_dir = str(WORKSPACE_ROOT / "data" / "raw")
    processed_dir = str(WORKSPACE_ROOT / "data" / "processed")
    db_path = os.path.join(processed_dir, "zippto_analytics.db")

    print("1. Running M1 cleaning pipeline...")
    audit = run_cleaning_pipeline(raw_dir, processed_dir, version_id="v-1.1-verified")
    s = audit["summary"]
    assert s["raw_rows"] == 340249, s
    assert s["cleaned_delivered_rows"] == 316981, s
    assert s["duplicate_records_removed"] == 3702, s
    assert s["timestamp_utc_converted"] == 102224, s
    assert s["test_orders_excluded"] == 900, s
    assert s["refund_records_linked"] == 10005, s
    print("   M1 cleaning assertions passed!")

    print("2. Running M3 12 SQL business questions...")
    qs = run_all_business_questions(db_path)
    assert len(qs) == 12
    qmap = {q["id"]: q["rows"] for q in qs}
    assert qmap[1][0]["delivered_orders"] == 316981
    assert qmap[3][0]["night_orders"] == 29343
    assert qmap[6][0]["cm_per_order_inr"] == -21.52
    assert qmap[6][1]["cm_per_order_inr"] == 97.17
    assert qmap[7][0]["city"] == "Hyderabad"
    assert qmap[7][0]["cm_per_night_order_inr"] == -52.14
    assert qmap[8][0]["night_repeat_rate_pct"] == 85.72
    assert qmap[10][0]["duplicate_rows_removed"] == 3702
    assert qmap[11][0]["utc_raw_rows"] == 102224
    assert qmap[12][0]["lift_pct"] == 14.85
    print("   All 12 SQL business questions verified!")

    print("3. Running M4 Experiment ITT check...")
    exp = analyze_experiment(db_path)
    assert exp["groups"]["treatment"]["observed_users"] == 21098
    assert exp["groups"]["control"]["observed_users"] == 20902
    assert exp["randomization_balance"]["split_balanced"] is True
    print("   Experiment ITT & balance assertions passed!")

    print("4. Running Forecast & AI SQL safety checks...")
    fc = forecast_night_demand(db_path)
    assert len(fc["timeline"]) == 12  # 8 historical + 4 forecast
    ok_bad, _, _ = validate_readonly_sql("DROP TABLE orders_clean")
    assert ok_bad is False
    ai_res = ask_data_assistant(db_path, "Which city has the lowest night contribution margin?")
    assert ai_res["row_count"] == 4
    memo = generate_cfo_memo(db_path, processed_dir)
    assert "TARGETED RESTRUCTURE" in memo["headline_decision"]
    print("   Forecast, SQL guardrail, AI Assistant, and CFO Memo verified!")


if __name__ == "__main__":
    run_all_checks()
