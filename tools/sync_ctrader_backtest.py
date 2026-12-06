#!/usr/bin/env python3
"""
Sync cTrader Native Backtest Results & Original Report Archive to Web Portal
===========================================================================
Archives original cTrader Backtesting files (`report.html`, `events.json`,
`parameters.cbotset`, `log.txt`) untouched into `docs/reports/<run_id>/`,
prepends run metadata & metrics to `docs/data/ctrader_backtest_history.json`,
and optionally rebuilds catalog, verifies UI, commits, and pushes to GitHub Pages.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
REPORTS_DIR = DOCS_DIR / "reports"
HISTORY_JSON = DOCS_DIR / "data" / "ctrader_backtest_history.json"
SCHEMA_VERSION = "1.0.0-CTRADER-BACKTEST-HISTORY"
ARCHIVE_FILES = ("report.html", "events.json", "parameters.cbotset", "log.txt")


def _default_search_roots() -> List[Path]:
    home = Path.home()
    return [
        home / "OneDrive" / "เอกสาร" / "cAlgo" / "Data" / "cBots",
        home / "Documents" / "cAlgo" / "Data" / "cBots",
        home / "OneDrive" / "Documents" / "cAlgo" / "Data" / "cBots",
    ]


def find_latest_backtesting_dir() -> Path:
    """Locate the most recently modified cTrader Backtesting folder on this machine."""
    candidates: List[Tuple[float, Path]] = []
    for base in _default_search_roots():
        if not base.exists():
            continue
        for bt_dir in base.glob("*/*/Backtesting"):
            if not bt_dir.is_dir():
                continue
            markers = [bt_dir / f for f in ("report.html", "events.json") if (bt_dir / f).exists()]
            if markers:
                latest_mtime = max(m.stat().st_mtime for m in markers)
                candidates.append((latest_mtime, bt_dir))
    if not candidates:
        raise FileNotFoundError("No cTrader Backtesting folder with report.html or events.json found.")
    candidates.sort(key=lambda x: x[0], reverse=True)
    return candidates[0][1]


def _sanitize_id(text: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", text.strip())
    return cleaned.strip("_") or "UNKNOWN"


def _compute_source_hash(src_dir: Path) -> str:
    h = hashlib.sha256()
    for name in ("parameters.cbotset", "events.json"):
        fp = src_dir / name
        if fp.exists():
            h.update(name.encode("utf-8"))
            h.update(fp.read_bytes())
    rpt = src_dir / "report.html"
    if rpt.exists():
        st = rpt.stat()
        h.update(f"report:{st.st_size}".encode("utf-8"))
        with rpt.open("rb") as f:
            h.update(f.read(4096))
    return h.hexdigest()[:12]


def _parse_parameters(src_dir: Path) -> Tuple[str, str, str, Dict[str, Any]]:
    bot_name = src_dir.parent.parent.name if src_dir.parent.parent.name else "cbot"
    cbotset = src_dir / "parameters.cbotset"
    if not cbotset.exists():
        return bot_name, bot_name, "UNKNOWN", {}
    data = json.loads(cbotset.read_text(encoding="utf-8-sig"))
    chart = data.get("Chart") or {}
    params = data.get("Parameters") or {}
    symbol = str(chart.get("Symbol") or "UNKNOWN")
    timeframe = str(chart.get("Period") or "UNKNOWN")
    strategy_code = str(params.get("StrategyCode") or bot_name)
    return bot_name, strategy_code, symbol, {
        "timeframe": timeframe,
        "raw": params,
    }


def _ms_to_iso(ms: Any) -> Optional[str]:
    try:
        return datetime.fromtimestamp(float(ms) / 1000.0, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return None


def _parse_events(src_dir: Path) -> Tuple[Dict[str, Any], Optional[str], Optional[str]]:
    ev_path = src_dir / "events.json"
    if not ev_path.exists():
        return {
            "initial_balance_usd": 0.0,
            "final_balance_usd": 0.0,
            "total_trades": 0,
            "wins": 0,
            "losses": 0,
            "win_rate_pct": 0.0,
            "net_pnl_usd": 0.0,
            "gross_profit_usd": 0.0,
            "profit_factor": 0.0,
            "max_drawdown_usd": 0.0,
        }, None, None

    events = json.loads(ev_path.read_text(encoding="utf-8-sig"))
    if not isinstance(events, list) or not events:
        return {
            "initial_balance_usd": 1000.0,
            "final_balance_usd": 1000.0,
            "total_trades": 0,
            "wins": 0,
            "losses": 0,
            "win_rate_pct": 0.0,
            "net_pnl_usd": 0.0,
            "gross_profit_usd": 0.0,
            "profit_factor": 0.0,
            "max_drawdown_usd": 0.0,
        }, None, None

    times = [e["time"] for e in events if e.get("time") is not None]
    period_start = _ms_to_iso(min(times)) if times else None
    period_end = _ms_to_iso(max(times)) if times else None

    initial_bal = 1000.0
    for e in events:
        if e.get("equity") is not None:
            initial_bal = float(e["equity"])
            break

    prev_bal = initial_bal
    peak_bal = initial_bal
    max_dd = 0.0
    total_trades = 0
    wins = 0
    losses = 0
    gross_profit_sum = 0.0
    net_win_sum = 0.0
    net_loss_sum = 0.0

    for e in events:
        ev_name = str(e.get("event") or "")
        bal = e.get("balance")
        is_close = (e.get("closePrice") is not None or bal is not None) and ev_name != "Create Position"
        if not is_close:
            continue
        total_trades += 1
        gp = float(e.get("grossProfit") or 0.0)
        gross_profit_sum += gp

        if bal is not None:
            cur_bal = float(bal)
            trade_net = cur_bal - prev_bal
            prev_bal = cur_bal
        else:
            trade_net = gp

        if trade_net > 0:
            wins += 1
            net_win_sum += trade_net
        elif trade_net < 0:
            losses += 1
            net_loss_sum += abs(trade_net)

        if prev_bal > peak_bal:
            peak_bal = prev_bal
        dd = peak_bal - prev_bal
        if dd > max_dd:
            max_dd = dd

    final_bal = prev_bal
    net_pnl = final_bal - initial_bal
    wr = round(100.0 * wins / total_trades, 2) if total_trades > 0 else 0.0
    pf = round(net_win_sum / net_loss_sum, 3) if net_loss_sum > 0 else (99.99 if net_win_sum > 0 else 0.0)

    return {
        "initial_balance_usd": round(initial_bal, 2),
        "final_balance_usd": round(final_bal, 2),
        "total_trades": total_trades,
        "wins": wins,
        "losses": losses,
        "win_rate_pct": wr,
        "net_pnl_usd": round(net_pnl, 2),
        "gross_profit_usd": round(gross_profit_sum, 2),
        "profit_factor": pf,
        "max_drawdown_usd": round(max_dd, 2),
    }, period_start, period_end


def archive_backtest_run(
    src_dir: Path,
    note: str = "",
    force_new: bool = False,
) -> Dict[str, Any]:
    if not src_dir.exists() or not src_dir.is_dir():
        raise FileNotFoundError(f"Backtesting directory not found: {src_dir}")

    bot_name, strategy_code, symbol, param_info = _parse_parameters(src_dir)
    timeframe = param_info.get("timeframe", "UNKNOWN")
    raw_params = param_info.get("raw", {})
    metrics, period_start, period_end = _parse_events(src_dir)
    source_hash = _compute_source_hash(src_dir)

    mtimes = [(src_dir / f).stat().st_mtime for f in ARCHIVE_FILES if (src_dir / f).exists()]
    src_mtime_dt = datetime.fromtimestamp(max(mtimes) if mtimes else src_dir.stat().st_mtime, tz=timezone.utc)
    now_dt = datetime.now(timezone.utc)

    if HISTORY_JSON.exists():
        history = json.loads(HISTORY_JSON.read_text(encoding="utf-8-sig"))
    else:
        history = {"schema_version": SCHEMA_VERSION, "updated_at_utc": now_dt.isoformat(), "total_runs": 0, "runs": []}

    runs: List[Dict[str, Any]] = list(history.get("runs") or [])
    existing = next((r for r in runs if r.get("source_hash") == source_hash), None) if not force_new else None

    if existing:
        run_id = existing["run_id"]
    else:
        ts_slug = src_mtime_dt.strftime("%Y%m%d_%H%M%S")
        run_id = f"{ts_slug}_{_sanitize_id(strategy_code)}_{_sanitize_id(symbol)}_{_sanitize_id(timeframe)}"
        if any(r.get("run_id") == run_id for r in runs):
            run_id = f"{run_id}_{source_hash[:6]}"

    dest_dir = REPORTS_DIR / run_id
    dest_dir.mkdir(parents=True, exist_ok=True)

    rel_files: Dict[str, str] = {}
    report_size_kb = 0.0
    for name in ARCHIVE_FILES:
        src_file = src_dir / name
        if src_file.exists():
            dst_file = dest_dir / name
            shutil.copy2(src_file, dst_file)
            key = name.replace(".", "_")
            rel_files[key] = f"reports/{run_id}/{name}"
            if name == "report.html":
                report_size_kb = round(dst_file.stat().st_size / 1024.0, 1)

    compact_params = {
        k: raw_params[k]
        for k in ("StrategyCode", "P1", "P2", "P3", "P4", "Lots", "StopLossPips", "TakeProfitPips", "HoldBars", "MinBodyPrice")
        if k in raw_params
    }

    entry: Dict[str, Any] = {
        "run_id": run_id,
        "uploaded_at_utc": now_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source_mtime_utc": src_mtime_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "bot_name": bot_name,
        "strategy_code": strategy_code,
        "symbol": symbol,
        "timeframe": timeframe,
        "period_start_utc": period_start,
        "period_end_utc": period_end,
        "parameters": compact_params or raw_params,
        "metrics": metrics,
        "files": rel_files,
        "report_size_kb": report_size_kb,
        "note": note,
        "source_hash": source_hash,
    }

    if existing:
        runs = [entry if r.get("run_id") == run_id else r for r in runs]
    else:
        runs.insert(0, entry)

    history = {
        "schema_version": SCHEMA_VERSION,
        "updated_at_utc": now_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "total_runs": len(runs),
        "runs": runs,
    }
    HISTORY_JSON.parent.mkdir(parents=True, exist_ok=True)
    HISTORY_JSON.write_text(json.dumps(history, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Refresh top-bar / footer sync timestamps across portal JSON feeds
    now_iso = now_dt.isoformat()
    wd_path = DOCS_DIR / "data" / "watchdog_status.json"
    if wd_path.exists():
        wd = json.loads(wd_path.read_text(encoding="utf-8-sig"))
        wd["watchdog_heartbeat_utc"] = now_iso
        wd_path.write_text(json.dumps(wd, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    ls_path = DOCS_DIR / "data" / "live_status.json"
    if ls_path.exists():
        ls = json.loads(ls_path.read_text(encoding="utf-8-sig"))
        ls["timestamp_utc"] = now_iso
        if isinstance(ls.get("flywheel"), dict):
            ls["flywheel"]["last_updated"] = now_iso
        ls_path.write_text(json.dumps(ls, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    return entry


def _run_cmd(cmd: List[str]) -> None:
    res = subprocess.run(cmd, cwd=str(ROOT), check=False)
    if res.returncode != 0:
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Archive native cTrader backtest report to docs/reports & upload ledger.")
    parser.add_argument("--source", type=str, default="", help="Path to cTrader Backtesting folder (auto-discovers latest if omitted)")
    parser.add_argument("--note", type=str, default="", help="Optional note for this backtest run")
    parser.add_argument("--force-new", action="store_true", help="Create a new history row even if source_hash matches")
    parser.add_argument("--push", action="store_true", help="Rebuild catalog, verify UI, commit and push to origin/main")
    args = parser.parse_args()

    src_dir = Path(args.source) if args.source else find_latest_backtesting_dir()
    entry = archive_backtest_run(src_dir, note=args.note, force_new=args.force_new)
    print(f"Archived cTrader backtest: {entry['run_id']}")
    print(f"  Strategy: {entry['strategy_code']} | {entry['symbol']} {entry['timeframe']} | Trades={entry['metrics']['total_trades']} | Net=${entry['metrics']['net_pnl_usd']:+.2f}")
    print(f"  Files copied: {list(entry['files'].values())}")

    if args.push:
        _run_cmd([sys.executable, "tools/build_database_catalog.py"])
        _run_cmd([sys.executable, "tools/verify_8page_ui.py"])
        _run_cmd(["git", "add", "docs/data/ctrader_backtest_history.json", "docs/data/watchdog_status.json", "docs/data/live_status.json", "docs/assets/database_catalog.json", f"docs/reports/{entry['run_id']}"])
        _run_cmd(["git", "commit", "-m", f"data(ctrader): archive native backtest {entry['run_id']}"])
        _run_cmd(["git", "push", "origin", "main"])
        print("Deployed updated cTrader archive to GitHub Pages.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
