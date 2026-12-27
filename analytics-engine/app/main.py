"""FastAPI Analytics Engine Entrypoint for Zippto Night Owl."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.services.ai_analyst import ask_data_assistant, generate_cfo_memo
from app.services.business_questions import run_all_business_questions
from app.services.customer_analyzer import analyze_customers
from app.services.data_cleaner import extract_dataset_zip, run_cleaning_pipeline
from app.services.experiment_analyzer import analyze_experiment
from app.services.forecast_engine import forecast_night_demand
from app.services.margin_calculator import (
    get_executive_overview,
    get_night_profitability,
    get_order_analytics,
)
from app.utils.validators import execute_readonly_sqlite

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_RAW_DIR = Path(os.getenv("ZIPPTO_RAW_DIR", ROOT_DIR / "data" / "raw"))
DATA_PROCESSED_DIR = Path(os.getenv("ZIPPTO_PROCESSED_DIR", ROOT_DIR / "data" / "processed"))
DB_PATH = str(DATA_PROCESSED_DIR / "zippto_analytics.db")
AUDIT_PATH = str(DATA_PROCESSED_DIR / "audit_summary.json")

_CACHE: dict[str, Any] = {}


def _clear_cache() -> None:
    _CACHE.clear()

app = FastAPI(
    title="Zippto Night Owl Analytics Engine",
    version="1.1.0",
    description="Python statistical, financial, forecasting, and Text-to-SQL engine.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProcessRequest(BaseModel):
    zip_path: str | None = None
    raw_dir: str | None = None
    version_id: str | None = None
    dataset_name: str = "zippto_night_owl_v1.1"


class AskRequest(BaseModel):
    question: str


class SqlQueryRequest(BaseModel):
    sql: str


def _ensure_ready() -> None:
    if not os.path.exists(DB_PATH):
        if DATA_RAW_DIR.exists() and (DATA_RAW_DIR / "orders.csv").exists():
            run_cleaning_pipeline(str(DATA_RAW_DIR), str(DATA_PROCESSED_DIR))
        else:
            raise HTTPException(
                status_code=404,
                detail="No processed analytical dataset available. Please upload and process the dataset ZIP.",
            )


@app.on_event("startup")
def startup_initialize() -> None:
    if not os.path.exists(DB_PATH) and DATA_RAW_DIR.exists() and (DATA_RAW_DIR / "orders.csv").exists():
        run_cleaning_pipeline(str(DATA_RAW_DIR), str(DATA_PROCESSED_DIR))


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "db_ready": os.path.exists(DB_PATH),
        "db_path": DB_PATH,
    }


@app.post("/process")
def process_dataset(req: ProcessRequest) -> dict[str, Any]:
    _clear_cache()
    target_raw = req.raw_dir or str(DATA_RAW_DIR)
    inventory = None
    if req.zip_path:
        if not os.path.exists(req.zip_path):
            raise HTTPException(status_code=404, detail=f"ZIP not found: {req.zip_path}")
        inventory = extract_dataset_zip(req.zip_path, target_raw)
    audit = run_cleaning_pipeline(
        raw_dir=target_raw,
        processed_dir=str(DATA_PROCESSED_DIR),
        version_id=req.version_id,
        dataset_name=req.dataset_name,
    )
    if inventory is not None:
        audit["extracted_inventory"] = inventory
    return audit


@app.get("/data-quality")
def data_quality() -> dict[str, Any]:
    _ensure_ready()
    with open(AUDIT_PATH, encoding="utf-8") as f:
        return json.load(f)


@app.get("/analytics/overview")
def analytics_overview(
    city: str = Query("all"),
    hourBand: str = Query("all"),
    week: str = Query("all"),
    experimentGroup: str = Query("all"),
) -> dict[str, Any]:
    _ensure_ready()
    key = f"overview:{city}:{hourBand}:{week}:{experimentGroup}"
    if key not in _CACHE:
        _CACHE[key] = get_executive_overview(
            DB_PATH,
            str(DATA_PROCESSED_DIR),
            city=city,
            hour_band=hourBand,
            week=week,
            experiment_group=experimentGroup,
        )
    return _CACHE[key]


@app.get("/analytics/orders")
def analytics_orders(
    city: str = Query("all"),
    hourBand: str = Query("all"),
    week: str = Query("all"),
    experimentGroup: str = Query("all"),
    hour: int | None = Query(None),
) -> dict[str, Any]:
    _ensure_ready()
    key = f"orders:{city}:{hourBand}:{week}:{experimentGroup}:{hour}"
    if key not in _CACHE:
        _CACHE[key] = get_order_analytics(
            DB_PATH,
            city=city,
            hour_band=hourBand,
            week=week,
            experiment_group=experimentGroup,
            selected_hour=hour,
        )
    return _CACHE[key]


@app.get("/analytics/profitability")
def analytics_profitability(
    city: str = Query("all"),
    week: str = Query("all"),
    experimentGroup: str = Query("all"),
    hour: int | None = Query(None),
    limit: int = Query(50, ge=5, le=200),
    status: str | None = Query(None),
) -> dict[str, Any]:
    _ensure_ready()
    key = f"profitability:{city}:{week}:{experimentGroup}:{hour}:{limit}:{status}"
    if key not in _CACHE:
        _CACHE[key] = get_night_profitability(
            DB_PATH,
            city=city,
            week=week,
            experiment_group=experimentGroup,
            selected_hour=hour,
            order_limit=limit,
            status_filter=status,
        )
    return _CACHE[key]


@app.get("/experiments/readout")
def experiments_readout(city: str = Query("all")) -> dict[str, Any]:
    _ensure_ready()
    key = f"experiment:{city}"
    if key not in _CACHE:
        _CACHE[key] = analyze_experiment(DB_PATH, city=city)
    return _CACHE[key]


@app.get("/customers/insights")
def customers_insights(city: str = Query("all")) -> dict[str, Any]:
    _ensure_ready()
    key = f"customers:{city}"
    if key not in _CACHE:
        _CACHE[key] = analyze_customers(DB_PATH, city=city)
    return _CACHE[key]


@app.get("/forecast")
def forecast(city: str = Query("all")) -> dict[str, Any]:
    _ensure_ready()
    key = f"forecast:{city}"
    if key not in _CACHE:
        _CACHE[key] = forecast_night_demand(DB_PATH, city=city)
    return _CACHE[key]


@app.get("/questions")
def business_questions() -> dict[str, Any]:
    _ensure_ready()
    if "questions" not in _CACHE:
        _CACHE["questions"] = {"questions": run_all_business_questions(DB_PATH)}
    return _CACHE["questions"]


@app.post("/ai/ask")
def ai_ask(req: AskRequest) -> dict[str, Any]:
    _ensure_ready()
    return ask_data_assistant(DB_PATH, req.question)


@app.post("/sql/query")
def sql_query(req: SqlQueryRequest) -> dict[str, Any]:
    _ensure_ready()
    try:
        return execute_readonly_sqlite(DB_PATH, req.sql)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/reports/cfo-memo")
def cfo_memo() -> dict[str, Any]:
    _ensure_ready()
    if "cfo_memo" not in _CACHE:
        _CACHE["cfo_memo"] = generate_cfo_memo(DB_PATH, str(DATA_PROCESSED_DIR))
    return _CACHE["cfo_memo"]
