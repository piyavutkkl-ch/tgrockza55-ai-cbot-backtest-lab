#!/usr/bin/env python3
"""
Sync cTrader Native Backtest Results, Real-Tick Trade Charts & Strategy Analysis
================================================================================
Archives original cTrader Backtesting files (`report.html`, `events.json`,
`parameters.cbotset`, `log.txt`) untouched into `docs/reports/<run_id>/`,
generates real-tick M1 candlestick trade charts (PNG via Pillow + NumPy) for
best win & worst loss trades from Spotware BacktestingCache, builds structured
strategy analysis metadata, updates `docs/data/ctrader_backtest_history.json`,
and optionally rebuilds catalog, verifies UI, commits, and pushes to GitHub Pages.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
REPORTS_DIR = DOCS_DIR / "reports"
HISTORY_JSON = DOCS_DIR / "data" / "ctrader_backtest_history.json"
SCHEMA_VERSION = "1.1.0-CTRADER-BACKTEST-HISTORY"
ARCHIVE_FILES = ("report.html", "events.json", "parameters.cbotset", "log.txt")
TICK_DTYPE = np.dtype([("ts_ms", "<i8"), ("bid_i", "<i8"), ("ask_i", "<i8")])


def _default_search_roots() -> List[Path]:
    home = Path.home()
    return [
        home / "OneDrive" / "เอกสาร" / "cAlgo" / "Data" / "cBots",
        home / "Documents" / "cAlgo" / "Data" / "cBots",
        home / "OneDrive" / "Documents" / "cAlgo" / "Data" / "cBots",
    ]


def _tick_cache_dir(symbol: str) -> Optional[Path]:
    appdata = os.environ.get("APPDATA", "")
    if not appdata:
        return None
    base = Path(appdata) / "Spotware" / "Cache"
    for candidate in (
        base / "Spotware" / "BacktestingCache" / "V1" / "demo_1e96816b" / symbol / "t1",
        base / "pepperstone" / "BacktestingCache" / "V1" / "demo_1e96816b" / symbol / "t1",
    ):
        if candidate.exists():
            return candidate
    return None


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


def _parse_log_metadata(src_dir: Path) -> Dict[str, Any]:
    log_path = src_dir / "log.txt"
    info: Dict[str, Any] = {"strategy_title": "", "theory": "", "entry": "", "exit": ""}
    if not log_path.exists():
        return info
    for line in log_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        if "| Info |" not in line:
            continue
        msg = line.split("| Info |", 1)[1].strip()
        if msg.startswith("Strategy:"):
            info["strategy_title"] = msg.split("Strategy:", 1)[1].strip()
        elif msg.startswith("Theory:"):
            info["theory"] = msg.split("Theory:", 1)[1].strip()
        elif msg.startswith("Entry:"):
            info["entry"] = msg.split("Entry:", 1)[1].strip()
        elif msg.startswith("Exit:"):
            info["exit"] = msg.split("Exit:", 1)[1].strip()
    return info


def _ms_to_iso(ms: Any) -> Optional[str]:
    try:
        return datetime.fromtimestamp(float(ms) / 1000.0, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return None


def _pair_trades(events: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], Dict[str, Any], Optional[str], Optional[str]]:
    if not events:
        return [], {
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

    opens_by_id: Dict[int, Dict[str, Any]] = {}
    paired: List[Dict[str, Any]] = []
    prev_bal = initial_bal
    peak_bal = initial_bal
    max_dd = 0.0
    wins = 0
    losses = 0
    gross_profit_sum = 0.0
    net_win_sum = 0.0
    net_loss_sum = 0.0

    for e in events:
        ev_name = str(e.get("event") or "")
        pid = e.get("positionId")
        if ev_name == "Create Position" and pid is not None:
            opens_by_id[int(pid)] = e
            continue

        bal = e.get("balance")
        is_close = (e.get("closePrice") is not None or bal is not None) and ev_name != "Create Position"
        if not is_close:
            continue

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

        op = opens_by_id.get(int(pid)) if pid is not None else None
        open_ms = int(op["time"]) if op and op.get("time") is not None else int(e["time"])
        close_ms = int(e["time"])
        paired.append({
            "positionId": pid,
            "side": str(e.get("type") or (op or {}).get("type") or "Sell"),
            "open_ms": open_ms,
            "close_ms": close_ms,
            "entryPrice": float(e.get("entryPrice") or (op or {}).get("entryPrice") or 0.0),
            "closePrice": float(e.get("closePrice") or 0.0),
            "sl": e.get("sl"),
            "tp": e.get("tp"),
            "event": ev_name,
            "pips": float(e.get("pips") or 0.0),
            "grossProfit": round(gp, 2),
            "netProfit": round(trade_net, 2),
        })

    total_trades = len(paired)
    net_pnl = prev_bal - initial_bal
    wr = round(100.0 * wins / total_trades, 2) if total_trades > 0 else 0.0
    pf = round(net_win_sum / net_loss_sum, 3) if net_loss_sum > 0 else (99.99 if net_win_sum > 0 else 0.0)

    metrics = {
        "initial_balance_usd": round(initial_bal, 2),
        "final_balance_usd": round(prev_bal, 2),
        "total_trades": total_trades,
        "wins": wins,
        "losses": losses,
        "win_rate_pct": wr,
        "net_pnl_usd": round(net_pnl, 2),
        "gross_profit_usd": round(gross_profit_sum, 2),
        "profit_factor": pf,
        "max_drawdown_usd": round(max_dd, 2),
    }
    return paired, metrics, period_start, period_end


def _load_ticks_window(symbol: str, start_ms: int, end_ms: int) -> Optional[np.ndarray]:
    cache_dir = _tick_cache_dir(symbol)
    if cache_dir is None:
        return None
    dt0 = datetime.fromtimestamp(start_ms / 1000.0, tz=timezone.utc)
    dt1 = datetime.fromtimestamp(end_ms / 1000.0, tz=timezone.utc)
    day_cursor = datetime(dt0.year, dt0.month, dt0.day, tzinfo=timezone.utc)
    end_day = datetime(dt1.year, dt1.month, dt1.day, tzinfo=timezone.utc)

    chunks: List[np.ndarray] = []
    while day_cursor.timestamp() <= end_day.timestamp():
        fn = cache_dir / f"{day_cursor.strftime('%Y%m%d')}.zticks"
        if fn.exists() and fn.stat().st_size > 23:
            try:
                raw = gzip.decompress(fn.read_bytes())
                n_rec = len(raw) // 24
                if n_rec > 0:
                    arr = np.frombuffer(raw[: n_rec * 24], dtype=TICK_DTYPE)
                    mask = (arr["ts_ms"] >= start_ms) & (arr["ts_ms"] <= end_ms) & (arr["bid_i"] > 0)
                    if np.any(mask):
                        chunks.append(arr[mask])
            except Exception:
                pass
        day_cursor = datetime.fromtimestamp(day_cursor.timestamp() + 86400, tz=timezone.utc)

    if not chunks:
        return None
    merged = np.concatenate(chunks)
    merged.sort(order="ts_ms")
    return merged


def _load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = (
        ["C:/Windows/Fonts/consolab.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/consola.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for fp in candidates:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _render_trade_png(
    out_path: Path,
    trade: Dict[str, Any],
    ticks: np.ndarray,
    strategy_code: str,
    symbol: str,
    timeframe: str,
) -> bool:
    """Render dark-mode M1 candlestick PNG from real broker ticks around a trade."""
    ts_ms = ticks["ts_ms"]
    bids = ticks["bid_i"] * 1e-5
    min_keys = (ts_ms // 60000) * 60000
    uniq_mins = np.unique(min_keys)
    if len(uniq_mins) < 3:
        return False

    bars: List[Tuple[int, float, float, float, float]] = []
    for mk in uniq_mins:
        sub = bids[min_keys == mk]
        if len(sub) == 0:
            continue
        bars.append((int(mk), float(sub[0]), float(np.max(sub)), float(np.min(sub)), float(sub[-1])))

    if len(bars) < 3:
        return False

    W, H = 960, 440
    PAD_L, PAD_R, PAD_T, PAD_B = 64, 86, 58, 44
    PLOT_W = W - PAD_L - PAD_R
    PLOT_H = H - PAD_T - PAD_B

    img = Image.new("RGB", (W, H), (11, 17, 30))
    draw = ImageDraw.Draw(img)
    f_title = _load_font(16, bold=True)
    f_sub = _load_font(12, bold=False)
    f_axis = _load_font(11, bold=False)

    prices_all = [p for b in bars for p in (b[2], b[3])]
    prices_all.extend([trade["entryPrice"], trade["closePrice"]])
    if trade.get("sl") is not None:
        prices_all.append(float(trade["sl"]))
    if trade.get("tp") is not None:
        prices_all.append(float(trade["tp"]))

    p_min, p_max = min(prices_all), max(prices_all)
    span = max(p_max - p_min, 0.5)
    p_min -= span * 0.12
    p_max += span * 0.12

    def py(price: float) -> int:
        return int(PAD_T + (p_max - price) / (p_max - p_min) * PLOT_H)

    def px(idx: float) -> int:
        return int(PAD_L + (idx + 0.5) / len(bars) * PLOT_W)

    # Header
    is_win = trade["netProfit"] >= 0
    badge_col = (34, 197, 94) if is_win else (239, 68, 68)
    status_lbl = "WIN / TP" if is_win else "LOSS / SL"
    open_str = datetime.fromtimestamp(trade["open_ms"] / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    hold_sec = max(0, int((trade["close_ms"] - trade["open_ms"]) / 1000))
    title = f"{strategy_code} | {symbol} {timeframe} | PID#{trade['positionId']} {trade['side'].upper()} [{status_lbl}]"
    subtitle = (
        f"{open_str} | Hold {hold_sec}s | Entry {trade['entryPrice']:.2f} -> Close {trade['closePrice']:.2f} "
        f"| Net ${trade['netProfit']:+.2f} ({trade['pips']:+.1f} pips)"
    )
    draw.text((16, 12), title, fill=(241, 245, 249), font=f_title)
    draw.text((16, 34), subtitle, fill=(148, 163, 184), font=f_sub)
    draw.rectangle([W - 140, 12, W - 16, 36], outline=badge_col, width=1)
    draw.text((W - 130, 17), f"Net ${trade['netProfit']:+.2f}", fill=badge_col, font=f_sub)

    # Plot grid
    draw.rectangle([PAD_L, PAD_T, W - PAD_R, H - PAD_B], fill=(15, 23, 42), outline=(30, 41, 59))
    for k in range(5):
        frac = k / 4.0
        yy = int(PAD_T + frac * PLOT_H)
        pval = p_max - frac * (p_max - p_min)
        draw.line([(PAD_L, yy), (W - PAD_R, yy)], fill=(30, 41, 59), width=1)
        draw.text((W - PAD_R + 6, yy - 6), f"{pval:.2f}", fill=(148, 163, 184), font=f_axis)

    # Horizontal Entry / SL / TP reference lines
    def draw_ref_line(val: float, color: Tuple[int, int, int], label: str) -> None:
        yy = py(val)
        for x0 in range(PAD_L, W - PAD_R, 10):
            draw.line([(x0, yy), (min(x0 + 5, W - PAD_R), yy)], fill=color, width=1)
        draw.text((PAD_L + 4, max(PAD_T + 2, yy - 13)), f"{label} {val:.2f}", fill=color, font=f_axis)

    draw_ref_line(trade["entryPrice"], (56, 189, 248), "ENTRY")
    if trade.get("sl") is not None:
        draw_ref_line(float(trade["sl"]), (239, 68, 68), "SL")
    if trade.get("tp") is not None:
        draw_ref_line(float(trade["tp"]), (34, 197, 94), "TP")

    # Candlesticks
    candle_w = max(4, min(14, int(PLOT_W / len(bars) * 0.65)))
    entry_mk = (trade["open_ms"] // 60000) * 60000
    close_mk = (trade["close_ms"] // 60000) * 60000
    entry_idx: Optional[int] = None
    close_idx: Optional[int] = None

    step_lbl = max(1, len(bars) // 7)
    for idx, (mk, o, hi, lo, cl) in enumerate(bars):
        cx = px(idx)
        bull = cl >= o
        col = (34, 197, 94) if bull else (239, 68, 68)
        draw.line([(cx, py(hi)), (cx, py(lo))], fill=col, width=1)
        y_o, y_c = py(o), py(cl)
        top, bot = min(y_o, y_c), max(y_o, y_c)
        if bot - top < 2:
            bot = top + 2
        draw.rectangle([cx - candle_w // 2, top, cx + candle_w // 2, bot], fill=col)

        if mk == entry_mk:
            entry_idx = idx
        if mk == close_mk:
            close_idx = idx
        if idx % step_lbl == 0:
            t_lbl = datetime.fromtimestamp(mk / 1000.0, tz=timezone.utc).strftime("%H:%M")
            draw.text((cx - 14, H - PAD_B + 8), t_lbl, fill=(148, 163, 184), font=f_axis)

    # Highlight signal bar [entry - 1]
    if entry_idx is not None and entry_idx > 0:
        sx = px(entry_idx - 1)
        draw.rectangle([sx - candle_w, PAD_T + 2, sx + candle_w, H - PAD_B - 2], outline=(245, 179, 1), width=1)
        draw.text((sx - 18, PAD_T + 4), "SIGNAL", fill=(245, 179, 1), font=f_axis)

    if entry_idx is not None:
        ex, ey = px(entry_idx), py(trade["entryPrice"])
        draw.polygon([(ex, ey + 10), (ex - 6, ey - 2), (ex + 6, ey - 2)], fill=(56, 189, 248))

    if close_idx is not None:
        cx_p, cy_p = px(close_idx), py(trade["closePrice"])
        draw.ellipse([cx_p - 5, cy_p - 5, cx_p + 5, cy_p + 5], fill=badge_col, outline=(255, 255, 255))

    draw.text((16, H - 18), "Source: Real Pepperstone cTrader Ticks (.zticks) + events.json", fill=(100, 116, 139), font=f_axis)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="PNG")
    return True


def generate_trade_charts(
    dest_dir: Path,
    run_id: str,
    symbol: str,
    timeframe: str,
    strategy_code: str,
    paired_trades: List[Dict[str, Any]],
) -> List[Dict[str, str]]:
    """Generate real-tick candlestick PNG charts for best win & worst loss trades."""
    charts: List[Dict[str, str]] = []
    if paired_trades:
        winners = [t for t in paired_trades if t["netProfit"] > 0]
        losers = [t for t in paired_trades if t["netProfit"] < 0]
        targets: List[Tuple[str, str, Dict[str, Any]]] = []
        if winners:
            best = max(winners, key=lambda t: t["netProfit"])
            targets.append(("chart_win.png", f"ตัวอย่างไม้ชนะจริง (PID#{best['positionId']} · +${best['netProfit']:.2f})", best))
        if losers:
            worst = min(losers, key=lambda t: t["netProfit"])
            targets.append(("chart_loss.png", f"ตัวอย่างไม้แพ้ SL จริง (PID#{worst['positionId']} · -${abs(worst['netProfit']):.2f})", worst))

        for fname, title, tr in targets:
            ticks = _load_ticks_window(symbol, tr["open_ms"] - 25 * 60_000, tr["close_ms"] + 15 * 60_000)
            if ticks is not None and len(ticks) > 0:
                out_png = dest_dir / fname
                if _render_trade_png(out_png, tr, ticks, strategy_code, symbol, timeframe):
                    dt_str = datetime.fromtimestamp(tr["open_ms"] / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
                    charts.append({
                        "title": title,
                        "caption": f"{tr['side']} @ {tr['entryPrice']:.2f} ➔ {tr['closePrice']:.2f} ({tr['event']}) | {dt_str}",
                        "image": f"reports/{run_id}/{fname}",
                    })

    # Include any optional user screenshots placed under screenshots/
    ss_dir = dest_dir / "screenshots"
    if ss_dir.exists():
        for fp in sorted(ss_dir.iterdir()):
            if fp.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
                charts.append({
                    "title": f"Screenshot: {fp.stem}",
                    "caption": "ภาพประกอบเพิ่มเติมจากหน้าจอ cTrader",
                    "image": f"reports/{run_id}/screenshots/{fp.name}",
                })
    return charts


def _utc_session_label(ms: int) -> str:
    dt = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc)
    hm = dt.hour * 60 + dt.minute
    if 0 <= hm < 420:
        return "ASIA"
    if 420 <= hm < 480:
        return "ASIA_TO_LONDON"
    if 480 <= hm < 750:
        return "LONDON"
    if 750 <= hm < 840:
        return "LONDON_TO_NY"
    if 840 <= hm < 1230:
        return "NY"
    if 1230 <= hm < 1320:
        return "NY_TO_CLOSE"
    return "OVERNIGHT"


def build_strategy_analysis(
    strategy_code: str,
    symbol: str,
    timeframe: str,
    raw_params: Dict[str, Any],
    log_meta: Dict[str, Any],
    paired_trades: List[Dict[str, Any]],
    metrics: Dict[str, Any],
    charts: List[Dict[str, str]],
) -> Dict[str, Any]:
    """Generate structured Thai explanation (entry/exit rules & winning vs losing periods)."""
    p1 = raw_params.get("P1", raw_params.get("MinBodyPrice", 0))
    p2 = raw_params.get("P2", raw_params.get("HoldBars", 1))
    p3 = raw_params.get("P3", 0)
    p4 = raw_params.get("P4", 0)
    lots = raw_params.get("Lots", 0.01)
    sl = raw_params.get("StopLossPips", 0)
    tp = raw_params.get("TakeProfitPips", 0)

    if strategy_code == "PREV_DOWN_SELL":
        entry_rules = [
            f"ตรวจจับเฉพาะแท่งเทียน {timeframe} ที่ปิดแล้ว (Zero-Lookahead: แท่ง [1]) เพื่อหาโมเมนตัมขาลง",
            f"เงื่อนไขเข้า SELL: ราคาปิด < ราคาเปิด และขนาดตัวแท่ง (Open - Close) >= {p1} USD/oz (เปิดออเดอร์ที่ราคาเปิดแท่งถัดไป {lots} lot)",
        ]
        exit_rules = [
            f"Time Exit: ปิดสถานะอัตโนมัติเมื่อถือครบ {p2} แท่ง ({timeframe})",
            f"Risk Protection: Stop Loss = {sl} pips ($2.00) · Take Profit = {tp} pips ($4.00)",
        ]
    elif strategy_code == "XAU_VOL_EDGE_V1":
        entry_rules = [
            "Zero-Lookahead [1]: กรองแท่งปิด M1 ที่มี Volatility Expansion (Range >= 1.2x ATR(14)) และ Body/Range >= 0.45",
            f"Breakout + Trend Alignment: ทะลุ Donchian Lookback {int(p1) if p1 else 20} แท่ง ร่วมกับ EMA(20)/EMA(50) เรียงทิศ (Cooldown {int(p4) if p4 else 15} แท่ง)",
            "Session & 3Y No-Trade Guard: เทรด 00:00–20:30 UTC เท่านั้น (ตัด ASIA_THURSDAY, LONDON_WEDNESDAY, NY_FRIDAY, Spread > $0.35 และช่วง Rollover 20:30+ UTC)",
        ]
        exit_rules = [
            f"ATR Adaptive SL/TP: StopDistance = {p2}x ATR(14) · Take Profit = {p3}R ({lots} lot)",
            "Breakeven Lock: เลื่อน SL กันทุนที่ราคาเข้าอัตโนมัติเมื่อกำไรถึง +1.2R",
            "Daily Session Flat: ปิดทุกออเดอร์ที่เวลา 20:30 UTC เพื่อเลี่ยง Spread Spike ช่วงรอยต่อ NY_TO_CLOSE",
        ]
    elif strategy_code == "XAU_DAILY_EDGE_V2":
        entry_rules = [
            "1. Session & Macro Window: เทรดเฉพาะช่วง ASIA (00:00–07:00 UTC) วันจันทร์–ศุกร์ ร่วมกับ Macro Trend EMA(200)",
            f"2. Daily Profit Lock (${p4}/วัน): หยุดเปิดออเดอร์ใหม่ของวันทันทีเมื่อกำไรสะสมวันนี้ >= ${p4}",
            f"3. Volatility Expansion + Breakout: Range[1] >= 1.2x ATR(14), Body/Range >= 0.45 ทะลุ Donchian {int(p1) if p1 else 20} แท่ง + EMA(20)/EMA(50) (Spread <= $0.35, Cooldown 15 แท่ง)",
        ]
        exit_rules = [
            f"ATR Adaptive SL/TP: StopDistance = {p2}x ATR(14) · Take Profit = {p3}R ({lots} lot · มี SL ทุกไม้)",
            "Breakeven 1.5R: เลื่อน SL กันทุนที่ราคาเข้าเมื่อกำไรถึง +1.5R",
            "ASIA Session Flat: ปิดสถานะทั้งหมดอัตโนมัติเวลา 07:00 UTC",
        ]
    else:
        entry_rules = [log_meta["entry"]] if log_meta.get("entry") else [f"กลยุทธ์ {strategy_code} ({symbol} {timeframe}) ขนาด {lots} lot | P1={p1}, P2={p2}"]
        exit_rules = [log_meta["exit"]] if log_meta.get("exit") else [f"SL={sl} pips · TP={tp} pips"]

    wins_list = sorted([t for t in paired_trades if t["netProfit"] > 0], key=lambda t: t["netProfit"], reverse=True)
    losses_list = sorted([t for t in paired_trades if t["netProfit"] < 0], key=lambda t: t["netProfit"])

    win_lines: List[str] = []
    for t in wins_list[:15]:
        dt_s = datetime.fromtimestamp(t["open_ms"] / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        sess = _utc_session_label(t["open_ms"])
        dur = max(0, int((t["close_ms"] - t["open_ms"]) / 1000))
        win_lines.append(
            f"PID#{t['positionId']} ({dt_s} · {sess}): {t['side']} ที่ {t['entryPrice']:.2f} ➔ {t['event']} ที่ {t['closePrice']:.2f} "
            f"(กำไรสุทธิ +${t['netProfit']:.2f} · ถือ {dur} วินาที)"
        )
    if len(wins_list) > 15:
        win_lines.append(f"... และไม้ชนะอื่นอีก {len(wins_list) - 15} ไม้ (รวมชนะทั้งหมด {len(wins_list)} ไม้)")

    loss_lines: List[str] = []
    for t in losses_list[:15]:
        dt_s = datetime.fromtimestamp(t["open_ms"] / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        sess = _utc_session_label(t["open_ms"])
        dur = max(0, int((t["close_ms"] - t["open_ms"]) / 1000))
        loss_lines.append(
            f"PID#{t['positionId']} ({dt_s} · {sess}): {t['side']} ที่ {t['entryPrice']:.2f} ➔ {t['event']} ที่ {t['closePrice']:.2f} "
            f"(ขาดทุน -${abs(t['netProfit']):.2f} · ถือ {dur} วินาที)"
        )
    if len(losses_list) > 15:
        be_count = sum(1 for t in losses_list if -0.25 <= t["netProfit"] < 0)
        loss_lines.append(f"... และไม้อื่นอีก {len(losses_list) - 15} ไม้ (รวม SL/BE {len(losses_list)} ไม้ · ในนี้เป็นไม้ Breakeven/Scratch [-$0.25..$0]: {be_count} ไม้)")

    if not win_lines:
        win_lines.append("ยังไม่มีไม้ชนะในรอบทดสอบนี้")
    if not loss_lines:
        loss_lines.append("ไม่มีไม้แพ้ในรอบทดสอบนี้")

    win_sessions = sorted({_utc_session_label(t["open_ms"]) for t in wins_list})
    loss_sessions = sorted({_utc_session_label(t["open_ms"]) for t in losses_list})
    summary = (
        f"ทดสอบ {symbol} ({timeframe}) รวม {metrics['total_trades']} ไม้ · ชนะ {metrics['wins']} ไม้ / แพ้ {metrics['losses']} ไม้ "
        f"(Win Rate {metrics['win_rate_pct']}%, PF {metrics['profit_factor']}) กำไรสุทธิ ${metrics['net_pnl_usd']:+.2f}"
    )

    daily_pnl: Dict[str, float] = {}
    monthly_pnl: Dict[str, Dict[str, Any]] = {}
    for t in paired_trades:
        dt_open = datetime.fromtimestamp(t["open_ms"] / 1000.0, tz=timezone.utc)
        yd = dt_open.strftime("%Y-%m-%d")
        ym = dt_open.strftime("%Y-%m")
        daily_pnl[yd] = round(daily_pnl.get(yd, 0.0) + t["netProfit"], 2)
        slot = monthly_pnl.setdefault(ym, {"trades": 0, "net_pnl_usd": 0.0})
        slot["trades"] += 1
        slot["net_pnl_usd"] = round(slot["net_pnl_usd"] + t["netProfit"], 2)

    green_days = sum(1 for v in daily_pnl.values() if v > 0)
    red_days = sum(1 for v in daily_pnl.values() if v < 0)
    total_days = len(daily_pnl)
    daily_wr = round(100.0 * green_days / total_days, 1) if total_days > 0 else 0.0
    green_months = sum(1 for v in monthly_pnl.values() if v["net_pnl_usd"] > 0)

    monthly_str = ""
    if len(monthly_pnl) > 1:
        parts = [f"{ym}: ${v['net_pnl_usd']:+.2f} ({v['trades']} ไม้)" for ym, v in sorted(monthly_pnl.items())]
        monthly_str = f" · ผลรายเดือน ({green_months}/{len(monthly_pnl)} เดือนบวก): [{', '.join(parts)}]"

    if strategy_code == "XAU_DAILY_EDGE_V2":
        be_scratches = sum(1 for t in losses_list if -0.25 <= t["netProfit"] < 0)
        takeaway = (
            f"ความสม่ำเสมอรายวัน: บวก {green_days}/{total_days} วัน ({daily_wr}%) · แพ้ {red_days} วัน"
            f"{monthly_str} · สุทธิ ${metrics['net_pnl_usd']:+.2f} (PF {metrics['profit_factor']}, MaxDD -${metrics['max_drawdown_usd']:.2f}, BE Scratches {be_scratches} ไม้). "
            f"[หมายเหตุ DEC-V6-006 Overfit Risk]: พารามิเตอร์ชุดนี้ผ่านการเลือก/ปรับบนข้อมูล ม.ค.–พ.ย. 2026 ตามคำสั่ง Human Override (ยังคง SL ทุกไม้) ควรเฝ้าระวัง Out-of-Sample เดือนใหม่ต่อเนื่อง"
        )
    elif strategy_code == "XAU_VOL_EDGE_V1":
        be_scratches = sum(1 for t in losses_list if -0.25 <= t["netProfit"] < 0)
        zone_pnl: Dict[str, float] = {}
        for t in paired_trades:
            z = _utc_session_label(t["open_ms"])
            zone_pnl[z] = zone_pnl.get(z, 0.0) + t["netProfit"]
        zone_summary = ", ".join(f"{k}: ${v:+.2f}" for k, v in sorted(zone_pnl.items(), key=lambda x: x[1], reverse=True))
        verdict_phrase = (
            f"ช่วยให้ไม้ Breakout ที่วิ่งยาวทำกำไรเฉลี่ยชดเชยไม้ SL/BE ได้สุทธิ ${metrics['net_pnl_usd']:+.2f}"
            if metrics["net_pnl_usd"] >= 0
            else f"ผลรวมสุทธิ ${metrics['net_pnl_usd']:+.2f} (กำไรในโซนบวกยังไม่พอชดเชยช่วงขาดทุนตลอดทั้งช่วง — ควรคัดกรองโซน/เดือนที่ติดลบหนัก)"
        )
        takeaway = (
            f"ผลแยกตามโซน UTC: [{zone_summary}]{monthly_str} · กลยุทธ์ใช้ Asymmetric RR 1:{p3} + Breakeven 1.2R "
            f"(มีไม้กันทุน Breakeven/Scratch {be_scratches} ไม้จาก {metrics['losses']} ไม้ติดลบเล็กน้อยหลังหักค่าคอมฯ $0.08/0.01 lot) "
            f"— {verdict_phrase}"
        )
    elif strategy_code == "PREV_DOWN_SELL":
        takeaway = (
            f"ไม้ชนะทั้งหมดเกิดขึ้นในช่วง {', '.join(win_sessions) or '-'} (จังหวะไหลลงต่อเนื่องหลังแท่งทิ้งดิ่ง >= ${p1} แตะ TP $4.00 ภายในไม่กี่วินาที) "
            f"ส่วนไม้แพ้ใน {', '.join(loss_sessions) or '-'} เกิดจากราคาดีดกลับทันที (V-Shape Rebound) ชน SL $2.00 ภายใน 0–1 วินาทีหลังเปิดแท่ง "
            f"— รอบถัดไปควรเพิ่มระยะทดสอบเป็น 2020–2026 และทดสอบกรองช่วง Volatility Rebound หรือเพิ่ม SL Buffer ตาม ATR"
        )
    else:
        takeaway = (
            f"ไม้ชนะอยู่ในช่วง {', '.join(win_sessions) or '-'} และไม้แพ้อยู่ในช่วง {', '.join(loss_sessions) or '-'}{monthly_str} "
            f"— สรุป Net ${metrics['net_pnl_usd']:+.2f} (PF {metrics['profit_factor']}, MaxDD -${metrics['max_drawdown_usd']:.2f})"
        )

    out_analysis: Dict[str, Any] = {
        "summary": summary,
        "entry_rules": entry_rules,
        "exit_rules": exit_rules,
        "winning_periods": win_lines,
        "losing_periods": loss_lines,
        "takeaway": takeaway,
        "charts": charts,
    }
    if monthly_pnl:
        out_analysis["monthly_pnl"] = {ym: monthly_pnl[ym] for ym in sorted(monthly_pnl.keys())}
    if total_days > 0:
        out_analysis["daily_consistency"] = {
            "green_days": green_days,
            "red_days": red_days,
            "active_days": total_days,
            "daily_win_rate_pct": daily_wr,
            "green_months": green_months,
            "total_months": len(monthly_pnl),
        }
    return out_analysis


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
    log_meta = _parse_log_metadata(src_dir)

    ev_path = src_dir / "events.json"
    events = json.loads(ev_path.read_text(encoding="utf-8-sig")) if ev_path.exists() else []
    paired_trades, metrics, period_start, period_end = _pair_trades(events if isinstance(events, list) else [])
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

    charts = generate_trade_charts(dest_dir, run_id, symbol, timeframe, strategy_code, paired_trades)
    analysis = build_strategy_analysis(
        strategy_code, symbol, timeframe, raw_params, log_meta, paired_trades, metrics, charts
    )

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
        "analysis": analysis,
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

    parser = argparse.ArgumentParser(description="Archive native cTrader backtest report + real-tick charts to web portal.")
    parser.add_argument("--source", type=str, default="", help="Path to cTrader Backtesting folder (auto-discovers latest if omitted)")
    parser.add_argument("--note", type=str, default="", help="Optional note for this backtest run")
    parser.add_argument("--force-new", action="store_true", help="Create a new history row even if source_hash matches")
    parser.add_argument("--push", action="store_true", help="Rebuild catalog, verify UI, commit and push to origin/main")
    args = parser.parse_args()

    src_dir = Path(args.source) if args.source else find_latest_backtesting_dir()
    entry = archive_backtest_run(src_dir, note=args.note, force_new=args.force_new)
    print(f"Archived cTrader backtest: {entry['run_id']}")
    print(f"  Strategy: {entry['strategy_code']} | {entry['symbol']} {entry['timeframe']} | Trades={entry['metrics']['total_trades']} | Net=${entry['metrics']['net_pnl_usd']:+.2f}")
    print(f"  Charts generated: {[c['image'] for c in entry['analysis']['charts']]}")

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
