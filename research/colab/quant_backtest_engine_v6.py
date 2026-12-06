"""
Cloud Quant Backtest Engine V6.1 — Git-Tracked Single Source of Truth
======================================================================
Implements System Rules V6.1 for XAUUSD 7-Year Cloud Lake (Google Drive + Colab):
1. Empirical Broker Cost Realism (calibrated from 325 real Pepperstone #5258778 fills):
   - Exact per-leg cent-rounded Razor commission: 2 * ceil(3.50 * lots * 100) / 100
   - Real historical Bid/Ask spread per M1 bar/tick
   - Asymmetric empirical adverse slippage ($0.1578/oz baseline, $0.61/oz P95 stress)
   - Volatility-scaled spread/slippage stress keeping contractual commission fixed
   - Overnight Swap ($0 intraday; Buy/Sell swap + Wednesday 3x swap across 22:00 UTC)
2. Zero-Lookahead & Worst-Case M1 Execution:
   - Closed-bar signal evaluated strictly at bar [i-1]; entry at bar [i] Open Bid/Ask
   - Intra-bar M1 SL/TP collision resolves Worst-Case First (SL Hit First)
3. 3-Way Chronological Split & Locked OOS Vault:
   - TRAIN_2020_2023 (2020-01-01 .. 2023-12-31)
   - VAL_2024_2025   (2024-01-01 .. 2025-12-31)
   - LOCKED_OOS_VAULT_2026_PLUS (>= 2026-01-01, strictly untouched during tuning)
4. Sanitization vs Extreme Event Preservation:
   - Quarantines ghost/NaN/ticks=0 rows while preserving genuine market spikes
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np

try:
    import pandas as pd
except ImportError:  # Local unit tests without pandas still exercise 100% of core math
    pd = None  # type: ignore

CONTRACT_OUNCES_PER_LOT = 100.0
ENGINE_VERSION = "V6.1.0-EMPIRICAL-CLOUD-QUANT"


def pepperstone_razor_commission_usd(lots: float, rate_per_lot_per_side: float = 3.50) -> float:
    """Exact Pepperstone Razor round-trip commission with per-leg cent rounding."""
    if lots <= 0.0:
        return 0.0
    per_leg = math.ceil(rate_per_lot_per_side * lots * 100.0 - 1e-9) / 100.0
    return round(2.0 * per_leg, 2)


@dataclass(frozen=True)
class CostConfig:
    name: str
    adverse_slippage_usd_per_oz: float = 0.1578
    spread_multiplier: float = 1.0
    vol_slip_atr_fraction: float = 0.0
    commission_per_lot_per_side_usd: float = 3.50
    apply_swap: bool = True
    swap_long_usd_per_001_lot_night: float = -0.30
    swap_short_usd_per_001_lot_night: float = 0.24
    rollover_hour_utc: int = 22


COST_PRESETS: Dict[str, CostConfig] = {
    "BASELINE_EMPIRICAL": CostConfig(
        name="BASELINE_EMPIRICAL",
        adverse_slippage_usd_per_oz=0.1578,
        spread_multiplier=1.0,
        vol_slip_atr_fraction=0.0,
    ),
    "STRESS_P95": CostConfig(
        name="STRESS_P95",
        adverse_slippage_usd_per_oz=0.6100,
        spread_multiplier=1.0,
        vol_slip_atr_fraction=0.0,
    ),
    "STRESS_VOL_SCALED": CostConfig(
        name="STRESS_VOL_SCALED",
        adverse_slippage_usd_per_oz=0.1578,
        spread_multiplier=1.5,
        vol_slip_atr_fraction=0.25,
    ),
}


def _to_utc_datetime(val: Any) -> datetime:
    if isinstance(val, datetime):
        return val if val.tzinfo is not None else val.replace(tzinfo=timezone.utc)
    if hasattr(val, "to_pydatetime"):
        dt = val.to_pydatetime()
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    if isinstance(val, np.datetime64):
        ts_sec = float(val.astype("datetime64[ns]").astype(np.int64)) / 1e9
        return datetime.fromtimestamp(ts_sec, tz=timezone.utc)
    s = str(val).strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    dt = datetime.fromisoformat(s)
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _to_column_dict(data: Any) -> Tuple[Dict[str, np.ndarray], bool]:
    """Normalize pd.DataFrame, dict-of-arrays, or list-of-dicts into column numpy arrays."""
    is_df = pd is not None and isinstance(data, pd.DataFrame)
    if is_df:
        cols = {col: data[col].to_numpy() for col in data.columns}
        return cols, True
    if isinstance(data, dict):
        return {k: np.asarray(v) for k, v in data.items()}, False
    if isinstance(data, list):
        if not data:
            return {}, False
        keys = list(data[0].keys())
        return {k: np.asarray([row.get(k) for row in data]) for k in keys}, False
    raise TypeError(f"Unsupported dataset type: {type(data)!r}")


def _from_column_dict(cols: Dict[str, np.ndarray], as_df: bool) -> Any:
    if as_df and pd is not None:
        return pd.DataFrame(cols)
    return cols


def classify_zone_from_dt(dt: datetime) -> str:
    hm = dt.hour * 60 + dt.minute
    if 0 <= hm < 420:
        return "ASIA"
    if 420 <= hm < 510:
        return "ASIA_LONDON_TRANS"
    if 510 <= hm < 780:
        return "LONDON"
    if 780 <= hm < 900:
        return "LONDON_NY_TRANS"
    if 900 <= hm < 1200:
        return "NY"
    if 1200 <= hm < 1320:
        return "NY_CLOSE_TRANS"
    return "OVERNIGHT"


def classify_zone_array(ts_seq: Sequence[Any]) -> np.ndarray:
    """Classify UTC timestamps into the 7 standard XAUUSD session/transition zones."""
    return np.asarray([classify_zone_from_dt(_to_utc_datetime(v)) for v in ts_seq], dtype=object)


def classify_three_way_split(year: int) -> str:
    """Map year to strict 3-way chronological split (V6.1)."""
    if year <= 2023:
        return "TRAIN_2020_2023"
    if year <= 2025:
        return "VAL_2024_2025"
    return "LOCKED_OOS_VAULT_2026_PLUS"


def sanitize_and_preserve_extremes(data: Any) -> Tuple[Any, Dict[str, Any]]:
    """
    Remove corrupted/ghost bars (NaN OHLC, non-positive close, ticks <= 0, negative spread)
    into quarantine while explicitly preserving real extreme market spread/volatility spikes.
    """
    cols, is_df = _to_column_dict(data)
    o = cols["open"].astype(float)
    h = cols["high"].astype(float)
    l = cols["low"].astype(float)
    c = cols["close"].astype(float)
    spr = cols["spread_mean"].astype(float)
    raw_count = int(len(c))

    valid_mask = (
        np.isfinite(o) & np.isfinite(h) & np.isfinite(l) & np.isfinite(c) & np.isfinite(spr)
        & (c > 0.0) & (h >= l) & (spr >= 0.0)
    )
    if "tick_vol" in cols:
        tv = cols["tick_vol"].astype(float)
        valid_mask = valid_mask & np.isfinite(tv) & (tv > 0.0)

    cleaned_cols: Dict[str, np.ndarray] = {}
    dts = [_to_utc_datetime(v) for v in cols["ts"][valid_mask]]
    order = np.argsort([dt.timestamp() for dt in dts])
    for k, arr in cols.items():
        cleaned_cols[k] = arr[valid_mask][order]

    cleaned_count = int(len(order))
    quarantined = raw_count - cleaned_count
    spr_clean = cleaned_cols["spread_mean"].astype(float) if cleaned_count else np.array([], dtype=float)
    extreme_mask = spr_clean >= 1.0
    if "spread_max" in cleaned_cols and cleaned_count:
        spr_max_clean = cleaned_cols["spread_max"].astype(float)
        extreme_mask = extreme_mask | (spr_max_clean >= 5.0)
        max_spread_obs = float(np.nanmax(spr_max_clean))
    else:
        max_spread_obs = float(np.nanmax(spr_clean)) if cleaned_count else 0.0

    sorted_dts = [dts[idx] for idx in order] if cleaned_count else []
    lineage = {
        "engine_version": ENGINE_VERSION,
        "raw_bars": raw_count,
        "quarantined_ghost_or_nan_bars": int(quarantined),
        "cleaned_bars": cleaned_count,
        "extreme_spread_events_preserved": int(extreme_mask.sum()) if cleaned_count else 0,
        "max_spread_usd_preserved": round(max_spread_obs, 4),
        "first_bar_utc": sorted_dts[0].isoformat() if sorted_dts else None,
        "last_bar_utc": sorted_dts[-1].isoformat() if sorted_dts else None,
    }
    return _from_column_dict(cleaned_cols, is_df), lineage


def _ema(arr: np.ndarray, span: int) -> np.ndarray:
    alpha = 2.0 / (span + 1.0)
    out = np.empty_like(arr, dtype=float)
    out[0] = arr[0]
    for i in range(1, len(arr)):
        out[i] = alpha * arr[i] + (1.0 - alpha) * out[i - 1]
    return out


def _rolling_stat(arr: np.ndarray, window: int, fn: str) -> np.ndarray:
    out = np.full(len(arr), np.nan, dtype=float)
    for i in range(window - 1, len(arr)):
        sl = arr[i - window + 1 : i + 1]
        if fn == "mean":
            out[i] = float(np.mean(sl))
        elif fn == "std":
            out[i] = float(np.std(sl, ddof=1)) if window > 1 else 0.0
        elif fn == "max":
            out[i] = float(np.max(sl))
        elif fn == "min":
            out[i] = float(np.min(sl))
    return out


def _shift1(arr: np.ndarray, n: int = 1) -> np.ndarray:
    out = np.full(len(arr), np.nan, dtype=float)
    if n < len(arr):
        out[n:] = arr[:-n]
    return out


def prepare_zero_lookahead_features(data: Any) -> Any:
    """Compute baseline technical features and shift by >=1 bar to enforce zero lookahead."""
    cols, is_df = _to_column_dict(data)
    d = dict(cols)
    if "zone" not in d:
        d["zone"] = classify_zone_array(d["ts"])

    h = d["high"].astype(float)
    l = d["low"].astype(float)
    c = d["close"].astype(float)
    n = len(c)
    if n == 0:
        return _from_column_dict(d, is_df)

    d["ema20"] = _ema(c, 20)
    d["ema60"] = _ema(c, 60)

    prev_c = _shift1(c, 1)
    tr = np.maximum(h - l, np.maximum(np.abs(h - prev_c), np.abs(l - prev_c)))
    tr[0] = h[0] - l[0]
    d["atr14"] = _rolling_stat(tr, 14, "mean")
    d["roll_hi20"] = _rolling_stat(h, 20, "max")
    d["roll_lo20"] = _rolling_stat(l, 20, "min")
    roll_mean20 = _rolling_stat(c, 20, "mean")
    roll_std20 = _rolling_stat(c, 20, "std")
    d["z20"] = (c - roll_mean20) / (roll_std20 + 1e-9)

    for col in ("close", "ema20", "ema60", "atr14", "roll_hi20", "roll_lo20", "z20"):
        d[f"prev_{col}"] = _shift1(d[col].astype(float), 1)
    d["prev2_hi20"] = _shift1(d["roll_hi20"].astype(float), 2)
    d["prev2_lo20"] = _shift1(d["roll_lo20"].astype(float), 2)

    valid = np.ones(n, dtype=bool)
    for col in ("prev_close", "prev_ema20", "prev_ema60", "prev_atr14", "prev2_hi20", "prev2_lo20", "prev_z20"):
        valid &= np.isfinite(d[col])
    filtered = {k: v[valid] for k, v in d.items()}
    return _from_column_dict(filtered, is_df)


def _compute_overnight_swap_usd(
    entry_dt: datetime,
    exit_dt: datetime,
    side: int,
    lots: float,
    cfg: CostConfig,
) -> float:
    """Compute overnight swap when holding across rollover_hour_utc (Wednesday = 3x swap)."""
    if not cfg.apply_swap or exit_dt <= entry_dt:
        return 0.0
    scale = lots / 0.01
    daily_rate = (
        cfg.swap_long_usd_per_001_lot_night if side > 0 else cfg.swap_short_usd_per_001_lot_night
    ) * scale

    swap_total = 0.0
    cur_day = entry_dt.replace(hour=0, minute=0, second=0, microsecond=0)
    end_day = exit_dt.replace(hour=0, minute=0, second=0, microsecond=0)
    while cur_day <= end_day:
        roll_dt = cur_day + timedelta(hours=cfg.rollover_hour_utc)
        if entry_dt < roll_dt <= exit_dt:
            mult = 3.0 if roll_dt.weekday() == 2 else 1.0  # Wednesday triple swap
            swap_total += daily_rate * mult
        cur_day += timedelta(days=1)
    return round(swap_total, 4)


def run_backtest_m1_v6(
    data: Any,
    signal_arr: np.ndarray,
    sl_atr: float = 1.8,
    tp_atr: float = 3.0,
    max_hold_bars: int = 30,
    allowed_zones: Optional[Iterable[str]] = None,
    lots: float = 0.01,
    max_spread_usd: float = 0.60,
    cost_config: Optional[CostConfig] = None,
) -> List[Dict[str, Any]]:
    """
    Zero-lookahead M1 simulator with Worst-Case SL-First tie-break & V6.1 empirical costs.
    `signal_arr[i]` must be computed strictly from bars <= i-1 and executes at bar i Open.
    """
    cols, _ = _to_column_dict(data)
    cfg = cost_config or COST_PRESETS["BASELINE_EMPIRICAL"]
    zones_filter = set(allowed_zones) if allowed_zones is not None else None
    ounces = lots * CONTRACT_OUNCES_PER_LOT
    comm_usd = pepperstone_razor_commission_usd(lots, cfg.commission_per_lot_per_side_usd)

    o = cols["open"].astype(float)
    h = cols["high"].astype(float)
    l = cols["low"].astype(float)
    c = cols["close"].astype(float)
    spr_raw = cols["spread_mean"].astype(float)
    atr = cols["prev_atr14"].astype(float)
    dt_list = [_to_utc_datetime(v) for v in cols["ts"]]
    zones = [str(z) for z in cols["zone"]]

    trades: List[Dict[str, Any]] = []
    n = len(o)
    i = 0

    while i < n - 1:
        sig = int(signal_arr[i])
        eff_spr_entry = spr_raw[i] * cfg.spread_multiplier
        if sig == 0 or spr_raw[i] > max_spread_usd or atr[i] <= 0.15:
            i += 1
            continue
        if zones_filter is not None and zones[i] not in zones_filter:
            i += 1
            continue

        sl_dist = max(atr[i] * sl_atr, 1.0)
        tp_dist = sl_dist * (tp_atr / sl_atr)

        # BUY enters at Ask (Bid Open + Spread), exits at Bid; SELL enters at Bid Open, exits at Ask
        entry_px = o[i] + (eff_spr_entry if sig > 0 else 0.0)
        sl_px = entry_px - sl_dist if sig > 0 else entry_px + sl_dist
        tp_px = entry_px + tp_dist if sig > 0 else entry_px - tp_dist

        exit_px: Optional[float] = None
        exit_idx = min(i + max_hold_bars, n - 1)
        exit_reason = "TIME_EXIT"

        for j in range(i, exit_idx + 1):
            eff_spr_j = spr_raw[j] * cfg.spread_multiplier
            if sig > 0:
                # Worst-Case First rule: check SL before TP within the same M1 bar
                if l[j] <= sl_px:
                    exit_px, exit_idx, exit_reason = sl_px, j, "SL"
                    break
                if h[j] >= tp_px:
                    exit_px, exit_idx, exit_reason = tp_px, j, "TP"
                    break
            else:
                if h[j] + eff_spr_j >= sl_px:
                    exit_px, exit_idx, exit_reason = sl_px, j, "SL"
                    break
                if l[j] + eff_spr_j <= tp_px:
                    exit_px, exit_idx, exit_reason = tp_px, j, "TP"
                    break

        if exit_px is None:
            eff_spr_end = spr_raw[exit_idx] * cfg.spread_multiplier
            exit_px = c[exit_idx] + (0.0 if sig > 0 else eff_spr_end)

        raw_price_move = (exit_px - entry_px) if sig > 0 else (entry_px - exit_px)
        gross_with_spread_usd = raw_price_move * ounces
        mid_spread_cost_usd = eff_spr_entry * ounces
        gross_mid_usd = gross_with_spread_usd + mid_spread_cost_usd

        slip_per_oz = cfg.adverse_slippage_usd_per_oz + (cfg.vol_slip_atr_fraction * atr[i])
        slip_usd = slip_per_oz * ounces
        swap_usd = _compute_overnight_swap_usd(dt_list[i], dt_list[exit_idx], sig, lots, cfg)
        net_pnl_usd = gross_with_spread_usd - slip_usd - comm_usd + swap_usd

        dt_entry = dt_list[i]
        trades.append({
            "ts": dt_entry.isoformat(),
            "exit_ts": dt_list[exit_idx].isoformat(),
            "year": dt_entry.year,
            "split": classify_three_way_split(dt_entry.year),
            "zone": zones[i],
            "side": "BUY" if sig > 0 else "SELL",
            "exit_reason": exit_reason,
            "gross_mid_usd": float(gross_mid_usd),
            "spread_cost_usd": float(mid_spread_cost_usd),
            "slippage_cost_usd": float(slip_usd),
            "commission_usd": float(comm_usd),
            "swap_usd": float(swap_usd),
            "pnl_usd": float(net_pnl_usd),
        })
        i = exit_idx + 1

    return trades


def _summarize_trades_slice(trades: List[Dict[str, Any]], initial_capital: float = 100.0) -> Dict[str, Any]:
    n = len(trades)
    if n == 0:
        return {
            "total_trades": 0,
            "win_rate_pct": 0.0,
            "net_pnl_usd": 0.0,
            "gross_win_usd": 0.0,
            "gross_loss_usd": 0.0,
            "profit_factor": 0.0,
            "expectancy_usd": 0.0,
            "max_drawdown_usd": 0.0,
            "max_drawdown_pct": 0.0,
            "sharpe_annualized": 0.0,
        }

    pnl = np.asarray([t["pnl_usd"] for t in trades], dtype=float)
    wins = pnl[pnl > 0.0]
    losses = pnl[pnl < 0.0]
    gross_win = float(wins.sum()) if len(wins) else 0.0
    gross_loss = float(abs(losses.sum())) if len(losses) else 0.0
    net_pnl = float(pnl.sum())
    pf = round(gross_win / gross_loss, 3) if gross_loss > 0.0 else (99.99 if gross_win > 0.0 else 0.0)

    eq = initial_capital + np.cumsum(pnl)
    peak = np.maximum.accumulate(np.insert(eq, 0, initial_capital))[1:]
    dd_arr = eq - peak
    worst_idx = int(np.argmin(dd_arr))
    max_dd_usd = float(abs(dd_arr[worst_idx]))
    max_dd_pct = round(100.0 * max_dd_usd / max(float(peak[worst_idx]), initial_capital), 2)

    daily_map: Dict[str, float] = {}
    for t in trades:
        day_key = t["ts"][:10]
        daily_map[day_key] = daily_map.get(day_key, 0.0) + float(t["pnl_usd"])
    daily_vals = np.asarray(list(daily_map.values()), dtype=float)
    if len(daily_vals) >= 2 and float(np.std(daily_vals, ddof=1)) > 1e-12:
        sharpe = round(float(np.mean(daily_vals) / np.std(daily_vals, ddof=1) * math.sqrt(252.0)), 3)
    else:
        sharpe = 0.0

    return {
        "total_trades": n,
        "win_rate_pct": round(100.0 * len(wins) / n, 2),
        "net_pnl_usd": round(net_pnl, 2),
        "gross_win_usd": round(gross_win, 2),
        "gross_loss_usd": round(gross_loss, 2),
        "profit_factor": pf,
        "expectancy_usd": round(net_pnl / n, 4),
        "max_drawdown_usd": round(max_dd_usd, 2),
        "max_drawdown_pct": max_dd_pct,
        "sharpe_annualized": sharpe,
    }


def compute_break_even_cost_multiplier(trades: List[Dict[str, Any]]) -> float:
    """
    Compute multiplier `k` on variable costs (spread + slippage) where Net PnL = 0,
    holding contractual broker commission and overnight swap fixed.
    """
    if not trades:
        return 0.0
    var_cost = sum(t["spread_cost_usd"] + t["slippage_cost_usd"] for t in trades)
    pre_var_pnl = sum(t["gross_mid_usd"] - t["commission_usd"] + t["swap_usd"] for t in trades)
    if pre_var_pnl <= 0.0 or var_cost <= 1e-12:
        return 0.0
    return round(pre_var_pnl / var_cost, 3)


def compute_institutional_metrics(
    trades: List[Dict[str, Any]],
    initial_capital: float = 100.0,
) -> Dict[str, Any]:
    """Build mandatory V6.1 institutional backtest metrics dictionary."""
    overall = _summarize_trades_slice(trades, initial_capital=initial_capital)
    yearly_totals: Dict[int, float] = {}
    for t in trades:
        y = int(t["year"])
        yearly_totals[y] = yearly_totals.get(y, 0.0) + float(t["pnl_usd"])
    yearly_pnl = {str(y): round(yearly_totals[y], 2) for y in sorted(yearly_totals)}

    split_metrics: Dict[str, Dict[str, Any]] = {}
    for sp in ("TRAIN_2020_2023", "VAL_2024_2025", "LOCKED_OOS_VAULT_2026_PLUS"):
        sub = [t for t in trades if t["split"] == sp]
        split_metrics[sp] = _summarize_trades_slice(sub, initial_capital=initial_capital)

    return {
        **overall,
        "yearly_pnl_usd": yearly_pnl,
        "split_metrics": split_metrics,
        "break_even_cost_multiplier": compute_break_even_cost_multiplier(trades),
    }


def evaluate_strategy_v6(
    data: Any,
    signal_arr: np.ndarray,
    strategy_name: str,
    sl_atr: float = 1.8,
    tp_atr: float = 3.0,
    max_hold_bars: int = 30,
    allowed_zones: Optional[Iterable[str]] = None,
    lots: float = 0.01,
    max_spread_usd: float = 0.60,
    initial_capital: float = 100.0,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """Run Baseline + P95 Slippage Stress + Vol-Scaled Stress and emit V6.1 summary."""
    trades_base = run_backtest_m1_v6(
        data, signal_arr, sl_atr=sl_atr, tp_atr=tp_atr, max_hold_bars=max_hold_bars,
        allowed_zones=allowed_zones, lots=lots, max_spread_usd=max_spread_usd,
        cost_config=COST_PRESETS["BASELINE_EMPIRICAL"],
    )
    base_metrics = compute_institutional_metrics(trades_base, initial_capital=initial_capital)

    stress_results: Dict[str, Any] = {}
    for preset_key in ("STRESS_P95", "STRESS_VOL_SCALED"):
        trades_s = run_backtest_m1_v6(
            data, signal_arr, sl_atr=sl_atr, tp_atr=tp_atr, max_hold_bars=max_hold_bars,
            allowed_zones=allowed_zones, lots=lots, max_spread_usd=max_spread_usd,
            cost_config=COST_PRESETS[preset_key],
        )
        stress_results[preset_key] = _summarize_trades_slice(trades_s, initial_capital=initial_capital)

    payload = {
        "strategy_name": strategy_name,
        "engine_version": ENGINE_VERSION,
        "lots": lots,
        "commission_round_trip_usd": pepperstone_razor_commission_usd(lots),
        **base_metrics,
        "cost_stress": stress_results,
    }
    return payload, trades_base
