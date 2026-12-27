"""Timezone normalization and Zippto calendar week utilities."""

from datetime import datetime
import pandas as pd

IST_TZ = "Asia/Kolkata"
DATASET_START_IST = pd.Timestamp("2026-08-03 00:00:00", tz=IST_TZ)
NIGHT_LAUNCH_IST = pd.Timestamp("2026-09-28 00:00:00", tz=IST_TZ)


def normalize_timestamps_to_ist(df: pd.DataFrame) -> tuple[pd.Series, pd.Series]:
    """Convert raw `created_at` strings to timezone-aware IST timestamps.

    `legacy_pos` records are stamped in UTC (with trailing 'Z') and converted to IST (+05:30).
    `app` records are already stamped in local IST.
    Returns (ts_ist Series, is_utc boolean mask).
    """
    is_utc = df["source_system"].astype(str).str.strip().eq("legacy_pos")
    ts_ist = pd.Series(pd.NaT, index=df.index, dtype=f"datetime64[ns, {IST_TZ}]")

    if is_utc.any():
        utc_parsed = pd.to_datetime(df.loc[is_utc, "created_at"], utc=True, errors="coerce")
        ts_ist.loc[is_utc] = utc_parsed.dt.tz_convert(IST_TZ)

    if (~is_utc).any():
        ist_parsed = pd.to_datetime(df.loc[~is_utc, "created_at"], errors="coerce")
        ts_ist.loc[~is_utc] = ist_parsed.dt.tz_localize(IST_TZ)

    return ts_ist, is_utc


def compute_week_number(ts_ist: pd.Series) -> pd.Series:
    """Compute 1-indexed calendar week since dataset start (2026-08-03 00:00 IST)."""
    delta_days = (ts_ist.dt.tz_localize(None) - DATASET_START_IST.tz_localize(None)).dt.days
    return (delta_days // 7) + 1
