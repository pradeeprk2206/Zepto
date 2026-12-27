"""Read-only SQL validation helpers for controlled Text-to-SQL execution."""

import re
import sqlite3
from typing import Any

ALLOWED_TABLES = {
    "orders_clean",
    "orders_raw_summary",
    "refunds_clean",
    "customers",
    "stores",
    "riders",
    "experiment_assignment",
    "cost_rider_by_hour",
    "store_nights",
}

FORBIDDEN_KEYWORDS = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|EXEC|EXECUTE)\b",
    re.IGNORECASE,
)


def validate_readonly_sql(sql: str, max_rows: int = 500) -> tuple[bool, str, str]:
    """Validate that SQL is a single read-only SELECT/WITH query over approved tables.

    Returns (is_valid, sanitized_sql_or_error, reason).
    """
    if not sql or not isinstance(sql, str):
        return False, "", "Empty SQL query"

    cleaned = sql.strip().rstrip(";").strip()
    if ";" in cleaned:
        return False, "", "Multiple SQL statements are not permitted"

    if not re.match(r"^(SELECT|WITH)\b", cleaned, re.IGNORECASE):
        return False, "", "Only read-only SELECT or WITH queries are allowed"

    if FORBIDDEN_KEYWORDS.search(cleaned):
        return False, "", "Query contains forbidden non-read-only keyword"

    if "--" in cleaned or "/*" in cleaned:
        return False, "", "SQL comments are not permitted in generated queries"

    # Verify referenced table names in FROM / JOIN clauses against allowlist
    cte_names = set(
        re.findall(r"(?:WITH|,)\s*([a-zA-Z_][a-zA-Z0-9_]*)\s+AS\s*\(", cleaned, re.IGNORECASE)
    )
    table_refs = re.findall(r"\b(?:FROM|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_]*)", cleaned, re.IGNORECASE)
    for tbl in table_refs:
        if tbl not in ALLOWED_TABLES and tbl not in cte_names:
            return False, "", f"Table '{tbl}' is not in the approved analytical schema"

    if not re.search(r"\bLIMIT\s+\d+\b", cleaned, re.IGNORECASE):
        cleaned = f"{cleaned} LIMIT {max_rows}"

    return True, cleaned, "Valid read-only analytical query"


def execute_readonly_sqlite(db_path: str, sql: str, max_rows: int = 500) -> dict[str, Any]:
    """Execute a validated SELECT query against SQLite in read-only URI mode."""
    ok, sanitized, msg = validate_readonly_sql(sql, max_rows=max_rows)
    if not ok:
        raise ValueError(msg)

    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        cur = conn.cursor()
        cur.execute(sanitized)
        rows = cur.fetchmany(max_rows)
        columns = [d[0] for d in cur.description] if cur.description else []
        data = [dict(r) for r in rows]
        return {"sql": sanitized, "columns": columns, "rows": data, "row_count": len(data)}
    finally:
        conn.close()
