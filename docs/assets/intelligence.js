import {
  mountShell,
  updateShellTelemetry,
  escapeHtml,
  formatRelativeTime,
} from './shell.js?v=6.3.0';

const DATA_PATHS = {
  ctraderHistory: 'data/ctrader_backtest_history.json',
  colabBacktest: 'data/xau_7y_colab_backtest.json',
  colabAudit: 'data/xau_7y_colab_audit.json',
  calibratedCosts: 'data/calibrated_costs.json',
  summary: 'data/intelligence_summary.json',
  regimeMatrix: 'data/regime_strategy_matrix.json',
  watchdog: 'data/watchdog_status.json',
  webAlerts: 'data/web_alerts.json',
  liveStatus: 'data/live_status.json',
  overviewSummary: 'data/overview_summary.json',
};

const ZONE7_META = [
  { key: 'ASIA', label: 'ASIA', hours: '00:00–07:00 UTC', isTrans: false },
  { key: 'ASIA_TO_LONDON', label: 'ASIA→LDN', hours: '07:00–08:00 UTC', isTrans: true },
  { key: 'LONDON', label: 'LONDON', hours: '08:00–12:30 UTC', isTrans: false },
  { key: 'LONDON_TO_NY', label: 'LDN→NY', hours: '12:30–14:00 UTC', isTrans: true },
  { key: 'NY', label: 'NY', hours: '14:00–20:30 UTC', isTrans: false },
  { key: 'NY_TO_CLOSE', label: 'NY→CLOSE', hours: '20:30–22:00 UTC', isTrans: true },
  { key: 'OVERNIGHT', label: 'OVERNIGHT', hours: '22:00–00:00 UTC', isTrans: false },
];

const WEEKDAY_KEYS = [null, 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', null];

const INFO_GLOSSARY = {
  matrix: {
    title: 'XAUUSD Experiment Comparison Matrix — เกณฑ์เทียบผล',
    html: `
      <p>ตารางนี้ออกแบบมาสำหรับ <strong>XAUUSD เท่านั้น</strong> เพื่อเทียบผลทดสอบจริงจาก <strong>cTrader Experiments</strong> กับ <strong>Colab 7Y Empirical Baseline</strong> (ข้อมูล Tick จริง 2019–2026):</p>
      <ul>
        <li><strong>cTrader Experiments:</strong> ดึงตัวเลขจริงจาก Report และไฟล์ <code>events.json</code> ทุก Run ที่ Sync ขึ้นเว็บ</li>
        <li><strong>Colab 7Y Baseline &amp; Stress-Test:</strong> รันบน 2,440,629 แท่ง M1 พร้อมต้นทุน Pepperstone จริง ($0.08/0.01 lot + Adverse Slippage $0.1578/oz + ทดสอบ P95 $0.61/oz)</li>
        <li><strong>A vs B Comparator:</strong> เลือก Run สองตัวหรือเทียบ cTrader Run กับ Colab 7Y Baseline ได้ทันทีด้านล่างตาราง</li>
      </ul>`,
  },
  heatmap: {
    title: 'Day & Session Intelligence Heatmap — ความคาดหวัง & Overlap Check',
    html: `
      <p>เปรียบเทียบ <strong>XAUUSD 3Y Market Baseline (774 วัน)</strong> กับจังหวะเข้าเทรดจริงรายวัน × รายช่วงเวลาของแต่ละ <strong>Experiment Run</strong>:</p>
      <ul>
        <li><strong>Asia (00:00–08:00 UTC):</strong> 07:00–15:00 น. เวลาไทย</li>
        <li><strong>London (08:00–16:00 UTC):</strong> 15:00–23:00 น. เวลาไทย</li>
        <li><strong>New York (16:00–00:00 UTC):</strong> 23:00–07:00 น. เวลาไทย</li>
        <li><strong>Overlap Warning:</strong> ระบบตรวจจับอัตโนมัติว่า Experiment เข้าเทรดในช่วงที่ Baseline ระบุเป็น <em>No-Trade Zone</em> หรือชั่วโมงที่ Spread สูงผิดปกติ (เช่น Rollover 21:00 UTC เฉลี่ย $0.1776)</li>
      </ul>`,
  },
  v61: {
    title: 'V6.1 XAUUSD 7-Zone Matrix & Blowup Forensics',
    html: `
      <p>วิเคราะห์ XAUUSD แยกละเอียดเป็น <strong>7 โซนเวลา UTC (รวมช่วงรอยต่อ Session)</strong>:</p>
      <ul>
        <li><strong>Experiment 7-Zone Breakdown:</strong> แปลง Timestamp เปิดออเดอร์จริงจาก <code>events.json</code> ลง 7 โซน เพื่อเทียบกับคำแนะนำ Out-of-Sample ว่า Run นี้เข้าโซนไหนแล้วชนะหรือแพ้</li>
        <li><strong>Zero-SL Blowup Forensics:</strong> บันทึกเหตุการณ์ขาดทุนรุนแรงเมื่อไม่มี SL เพื่อดูว่าสภาพตลาดแบบใดที่ทำให้พอร์ตแตก</li>
        <li><strong>Regime Memory (No Ban):</strong> เก็บสถิติบริบทที่ชนะและแพ้ของทุกกลยุทธ์โดยไม่ลบทิ้ง</li>
      </ul>`,
  },
};

const state = {
  ctraderRuns: [],
  colabBacktest: null,
  colabAudit: null,
  calibratedCosts: null,
  summary: null,
  regimeMatrix: null,
  eventsCache: new Map(),
  matrixMode: 'ctrader_experiments',
  sortKey: 'net_pnl_usd',
  sortDir: 'desc',
  selectedRunId: '',
  compareA: '',
  compareB: '',
  heatmapView: 'xauusd_3y',
  selectedCellKey: 'ASIA_WEDNESDAY',
  v5Tab: 'matrix',
  v5ZoneFilter: 'ALL',
};

const dom = {};

function cacheDom() {
  const ids = [
    'syncNote', 'btnRefreshData', 'intelTickers', 'offlineBanner', 'offlineBannerText',
    'matrixSubtitle', 'matrixModeTabs', 'powerBanner', 'matrixBody', 'matrixFootnote',
    'compareSelectA', 'compareSelectB', 'compareResultCards',
    'heatmapSubtitle', 'heatmapViewPills', 'heatmapRunWrap', 'heatmapRunSelect',
    'heatmapOverlapBanner', 'heatmapGrid', 'inspBadge', 'inspTitle', 'inspReason', 'inspStats',
    'v5SitSubtitle', 'v5SubTabs', 'v5SummaryBar', 'exp7ZoneStrip', 'v5SituationalBody',
    'infoModal', 'infoModalTitle', 'infoModalBody', 'btnCloseInfo',
  ];
  for (const id of ids) {
    dom[id] = document.getElementById(id);
  }
}

async function fetchJson(url) {
  const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return res.json();
}

function fmtUsd(val, showSign = true) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  const sign = showSign ? (n > 0 ? '+' : n < 0 ? '-' : '') : (n < 0 ? '-' : '');
  return `${sign}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtNum(val, digits = 2) {
  const n = Number(val);
  return Number.isFinite(n) ? n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '—';
}

function fmtInt(val) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—';
}

function classifyHeatmapSession(dateUtc) {
  const h = dateUtc.getUTCHours();
  if (h < 8) return 'ASIA';
  if (h < 16) return 'LONDON';
  return 'NY';
}

function classifyZone7(dateUtc) {
  const hm = dateUtc.getUTCHours() * 60 + dateUtc.getUTCMinutes();
  if (hm < 7 * 60) return 'ASIA';
  if (hm < 8 * 60) return 'ASIA_TO_LONDON';
  if (hm < 12 * 60 + 30) return 'LONDON';
  if (hm < 14 * 60) return 'LONDON_TO_NY';
  if (hm < 20 * 60 + 30) return 'NY';
  if (hm < 22 * 60) return 'NY_TO_CLOSE';
  return 'OVERNIGHT';
}

function parseRunEvents(rawEvents, initialBalance = 1000) {
  if (!Array.isArray(rawEvents)) return [];
  const openMap = new Map();
  let lastBalance = Number.isFinite(Number(initialBalance)) ? Number(initialBalance) : 1000;
  const trades = [];

  for (const ev of rawEvents) {
    if (!ev || typeof ev !== 'object') continue;
    const pid = ev.positionId;
    if (ev.event === 'Create Position') {
      openMap.set(pid, ev);
      if (Number.isFinite(Number(ev.equity)) && trades.length === 0) {
        lastBalance = Number(ev.equity);
      }
      continue;
    }

    const isClose = ev.event !== 'Create Position' && (ev.closePrice != null || ev.balance != null);
    if (!isClose) continue;

    const openEv = openMap.get(pid);
    const openMs = Number(openEv?.time ?? ev.time ?? 0);
    const closeMs = Number(ev.time ?? openMs);
    const qty = Number(ev.quantity ?? openEv?.quantity ?? 0.01) || 0.01;
    const estComm = 2 * Math.ceil(3.5 * qty * 100) / 100;
    const gross = Number(ev.grossProfit ?? 0);
    let netPnl = gross - estComm;

    if (Number.isFinite(Number(ev.balance))) {
      const bal = Number(ev.balance);
      netPnl = Number((bal - lastBalance).toFixed(4));
      lastBalance = bal;
    }

    const dtOpen = new Date(openMs);
    const wdKey = WEEKDAY_KEYS[dtOpen.getUTCDay()] || null;
    const hmSession = classifyHeatmapSession(dtOpen);
    const zone7 = classifyZone7(dtOpen);

    trades.push({
      positionId: pid,
      side: ev.type || openEv?.type || '—',
      openMs,
      closeMs,
      openHourUtc: dtOpen.getUTCHours(),
      weekdayKey: wdKey,
      hmSession,
      cellKey: wdKey ? `${hmSession}_${wdKey}` : null,
      zone7,
      pips: Number(ev.pips ?? 0),
      grossProfit: gross,
      netPnl,
      win: netPnl > 0,
      exitReason: ev.event || 'Close',
    });
  }
  return trades;
}

async function ensureRunTrades(run) {
  if (!run || !run.run_id) return [];
  if (state.eventsCache.has(run.run_id)) {
    return state.eventsCache.get(run.run_id);
  }
  const relPath = run.files?.events_json;
  if (!relPath) {
    state.eventsCache.set(run.run_id, []);
    return [];
  }
  try {
    const raw = await fetchJson(relPath);
    const parsed = parseRunEvents(raw, run.metrics?.initial_balance_usd ?? 1000);
    state.eventsCache.set(run.run_id, parsed);
    return parsed;
  } catch (err) {
    console.warn(`Unable to load events for ${run.run_id}:`, err);
    state.eventsCache.set(run.run_id, []);
    return [];
  }
}

function getSelectedRun() {
  return state.ctraderRuns.find((r) => r.run_id === state.selectedRunId) || state.ctraderRuns[0] || null;
}

function renderTickers() {
  if (!dom.intelTickers) return;
  const runs = state.ctraderRuns;
  const lineage = state.colabBacktest?.data_lineage || {};
  const costXau = state.calibratedCosts?.symbols?.XAUUSD || {};
  const activeRun = getSelectedRun();

  const totalBars = Number(lineage.cleaned_bars || 2440629);
  const firstYr = String(lineage.first_bar_utc || '2019').slice(0, 4);
  const lastYr = String(lineage.last_bar_utc || '2026').slice(0, 4);

  const totalNetRuns = runs.reduce((acc, r) => acc + Number(r.metrics?.net_pnl_usd || 0), 0);
  const winRuns = runs.filter((r) => Number(r.metrics?.net_pnl_usd || 0) > 0).length;

  const comm001 = costXau.commission_per_001_lot_usd ?? 0.08;
  const advSlip = costXau.adverse_slippage?.combined_mean_rt_usd ?? 0.1578;
  const p95Slip = costXau.round_trip_slippage?.p95 ?? 0.61;
  const obsTrades = costXau.empirical_commission?.observed_trades ?? 325;

  const cards = [
    {
      badge: 'AU',
      tone: 'tone-gold',
      title: 'XAUUSD 7Y Cloud Lake',
      main: `${(totalBars / 1e6).toFixed(2)}M M1`,
      delta: `${firstYr}–${lastYr}`,
      deltaClass: 'up',
      sub: `Preserve High-Spread: ${fmtInt(lineage.extreme_spread_events_preserved || 15923)} events`,
    },
    {
      badge: 'EXP',
      tone: 'tone-sky',
      title: 'cTrader Experiments',
      main: `${runs.length} Run${runs.length === 1 ? '' : 's'}`,
      delta: fmtUsd(totalNetRuns),
      deltaClass: totalNetRuns >= 0 ? 'up' : 'down',
      sub: runs.length ? `กำไร ${winRuns}/${runs.length} Run · ล่าสุด ${activeRun?.strategy_code || '—'}` : 'ยังไม่มี Run ที่ Sync',
    },
    {
      badge: 'COST',
      tone: 'tone-amber',
      title: 'V6.1 Empirical Cost',
      main: `$${fmtNum(comm001, 2)} / 0.01`,
      delta: `Slip $${fmtNum(advSlip, 3)}`,
      deltaClass: 'up',
      sub: `บิลจริง ${obsTrades} ไม้ · P95 Stress +$${fmtNum(p95Slip, 2)}/oz`,
    },
    {
      badge: 'FOCUS',
      tone: 'tone-gold',
      title: 'Active Asset Scope',
      main: 'XAUUSD ONLY',
      delta: '3-Way + OOS',
      deltaClass: 'up',
      sub: 'ตัด Crypto / L2 DOM ออกแล้ว · โฟกัส Experiment & 7-Zone',
    },
  ];

  dom.intelTickers.innerHTML = cards
    .map(
      (c) => `
      <div class="ticker-chip">
        <div class="ticker-chip-left">
          <div class="ticker-badge ${c.tone}">${escapeHtml(c.badge)}</div>
          <div class="ticker-info">
            <div class="ticker-sym">${escapeHtml(c.title)}</div>
            <div class="ticker-price-row">
              <span class="ticker-price mono">${escapeHtml(c.main)}</span>
              <span class="ticker-delta ${c.deltaClass} mono">${escapeHtml(c.delta)}</span>
            </div>
            <div class="intel-ticker-sub">${escapeHtml(c.sub)}</div>
          </div>
        </div>
      </div>`
    )
    .join('');
}

function buildColabRows() {
  const strats = state.colabBacktest?.strategies || {};
  const rows = [];
  for (const [key, item] of Object.entries(strats)) {
    const oos = item.split_metrics?.LOCKED_OOS_VAULT_2026_PLUS || {};
    const p95 = item.cost_stress?.STRESS_P95 || {};
    rows.push({
      rowId: `COLAB::${key}`,
      sourceType: 'colab',
      runId: null,
      name: item.strategy_name || key,
      subLabel: `Colab 7Y Baseline · 0.01 lot ($${fmtNum(item.commission_round_trip_usd ?? 0.08)} comm)`,
      statusLabel: Number(item.net_pnl_usd) > 0 ? 'PASSED' : 'STRESS FAIL',
      statusClass: Number(item.net_pnl_usd) > 0 ? 'is-promoted' : 'is-defended',
      windowMain: '2020–2026 (7Y)',
      windowSub: `OOS 2026+: ${fmtUsd(oos.net_pnl_usd)} | P95: ${fmtUsd(p95.net_pnl_usd)}`,
      win_rate_pct: Number(item.win_rate_pct ?? 0),
      profit_factor: Number(item.profit_factor ?? 0),
      net_pnl_usd: Number(item.net_pnl_usd ?? 0),
      max_dd_usd: Math.abs(Number(item.max_drawdown_usd ?? 0)),
      expectancy_usd: Number(item.expectancy_usd ?? 0),
      trades: Number(item.total_trades ?? 0),
      tradesSub: `OOS ${fmtInt(oos.total_trades || 0)} ไม้`,
    });
  }
  return rows;
}

function buildCtraderRows() {
  return state.ctraderRuns.map((run) => {
    const m = run.metrics || {};
    const net = Number(m.net_pnl_usd ?? 0);
    const start = String(run.period_start_utc || '').slice(0, 10);
    const end = String(run.period_end_utc || '').slice(0, 10);
    const wr = Number(m.win_rate_pct ?? 0);
    const pf = Number(m.profit_factor ?? 0);
    const trades = Number(m.total_trades ?? 0);
    const exp = trades > 0 ? net / trades : 0;
    const isProfitable = net > 0 && pf >= 1;
    return {
      rowId: `CTRADER::${run.run_id}`,
      sourceType: 'ctrader',
      runId: run.run_id,
      name: run.strategy_code || run.bot_name || run.run_id,
      subLabel: `${run.symbol} · ${String(run.timeframe || 'm1').toUpperCase()} · ${run.analysis?.summary_short || run.notes || 'cTrader Tick Replay'}`,
      statusLabel: isProfitable ? 'PROFITABLE' : 'NEGATIVE',
      statusClass: isProfitable ? 'is-promoted' : 'is-defended',
      windowMain: `${start} → ${end}`,
      windowSub: `Init $${fmtNum(m.initial_balance_usd ?? 1000, 0)} → End $${fmtNum(m.final_balance_usd ?? 1000, 2)}`,
      win_rate_pct: wr,
      profit_factor: pf,
      net_pnl_usd: net,
      max_dd_usd: Math.abs(Number(m.max_drawdown_usd ?? 0)),
      expectancy_usd: exp,
      trades,
      tradesSub: `${fmtInt(m.wins ?? 0)}W / ${fmtInt(m.losses ?? 0)}L`,
    };
  });
}

function getAllComparatorItems() {
  return [...buildCtraderRows(), ...buildColabRows()];
}

function renderInlineBar(pct, barClass, refLeftPct, displayText) {
  const clamped = Math.max(0, Math.min(100, pct));
  return `
    <div class="inline-bar-cell">
      <div class="inline-bar-val mono">${escapeHtml(displayText)}</div>
      <div class="inline-track">
        <div class="inline-fill ${barClass}" style="width:${clamped.toFixed(1)}%"></div>
        <div class="inline-ref-tick" style="left:${refLeftPct}%"></div>
      </div>
    </div>`;
}

function renderMatrix() {
  if (!dom.matrixBody) return;
  const rows = state.matrixMode === 'ctrader_experiments' ? buildCtraderRows() : buildColabRows();

  if (dom.matrixSubtitle) {
    dom.matrixSubtitle.textContent =
      state.matrixMode === 'ctrader_experiments'
        ? 'ผล Experiment จริงจาก cTrader (XAUUSD) — คลิกแถวเพื่อดู Heatmap & 7-Zone ของ Run นั้น'
        : 'Colab 7Y Empirical Baseline & Stress-Test (2,440,629 แท่ง M1 · Commission $0.08 + Adverse Slippage $0.1578 / P95 $0.61)';
  }

  if (dom.powerBanner) {
    if (state.matrixMode === 'ctrader_experiments' && state.ctraderRuns.length < 2) {
      dom.powerBanner.hidden = false;
      dom.powerBanner.innerHTML = `<span class="power-tag">EXP</span> ขณะนี้มีผล cTrader Archive อยู่ <strong>${state.ctraderRuns.length} Run</strong> — เมื่อสั่ง Backtest ใหม่จาก cTrader แล้ว Sync ระบบจะเพิ่มแถวเปรียบเทียบให้อัตโนมัติ และเทียบกับ Colab 7Y Baseline ด้านล่างได้ทันที`;
    } else if (state.matrixMode === 'colab_7y') {
      dom.powerBanner.hidden = false;
      dom.powerBanner.innerHTML = `<span class="power-tag">7Y VAULT</span> ผลรัน Colab ใช้ต้นทุนจริง Pepperstone 4 ชั้น + แบ่ง <strong>Train (2020–2023) / Val (2024–2025) / Locked OOS (2026+)</strong> เพื่อป้องกัน Overfitting`;
    } else {
      dom.powerBanner.hidden = true;
    }
  }

  const key = state.sortKey;
  const mult = state.sortDir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'string') return va.localeCompare(vb) * mult;
    return ((Number(va) || 0) - (Number(vb) || 0)) * mult;
  });

  document.querySelectorAll('#sectionMatrix .sort-btn').forEach((btn) => {
    const k = btn.dataset.sort;
    btn.classList.toggle('is-sorted', k === key);
    const ind = btn.querySelector('.sort-ind');
    if (ind) ind.textContent = k === key ? (state.sortDir === 'asc' ? '▲' : '▼') : '';
  });

  if (!rows.length) {
    dom.matrixBody.innerHTML = `<tr><td colspan="8" class="empty-cell">ยังไม่มีข้อมูลในโหมดนี้</td></tr>`;
    return;
  }

  dom.matrixBody.innerHTML = rows
    .map((r) => {
      const isSelected = r.runId && r.runId === state.selectedRunId;
      const wrClass = r.win_rate_pct >= 50 ? 'is-good' : r.win_rate_pct >= 38 ? 'is-mid' : 'is-bad';
      const pfClass = r.profit_factor >= 1.5 ? 'is-good' : r.profit_factor >= 1.0 ? 'is-mid' : 'is-bad';
      const pfBarPct = (Math.min(r.profit_factor, 4) / 4) * 100;
      const netCls = r.net_pnl_usd > 0 ? 'pos' : r.net_pnl_usd < 0 ? 'neg' : 'val-neutral';
      const expCls = r.expectancy_usd > 0 ? 'pos' : r.expectancy_usd < 0 ? 'neg' : 'val-neutral';

      return `
        <tr class="${isSelected ? 'is-selected' : ''}" data-row-id="${escapeHtml(r.rowId)}" data-run-id="${escapeHtml(r.runId || '')}">
          <td>
            <div class="market-cell">
              <div class="asset-badge ${r.sourceType === 'ctrader' ? 'tone-gold' : 'tone-sky'}">${r.sourceType === 'ctrader' ? 'cT' : '7Y'}</div>
              <div class="market-meta">
                <div class="market-name-row">
                  <span class="market-name">${escapeHtml(r.name)}</span>
                  <span class="status-chip ${r.statusClass}">${escapeHtml(r.statusLabel)}</span>
                </div>
                <div class="strategy-sub">${escapeHtml(r.subLabel)}</div>
              </div>
            </div>
          </td>
          <td>
            <div class="tf-main mono">${escapeHtml(r.windowMain)}</div>
            <div class="tf-sub">${escapeHtml(r.windowSub)}</div>
          </td>
          <td>${renderInlineBar(r.win_rate_pct, wrClass, 50, `${fmtNum(r.win_rate_pct, 2)}%`)}</td>
          <td>${renderInlineBar(pfBarPct, pfClass, 25, fmtNum(r.profit_factor, 2))}</td>
          <td class="num-col mono ${netCls}">${escapeHtml(fmtUsd(r.net_pnl_usd))}</td>
          <td class="num-col mono neg">-${escapeHtml(fmtUsd(r.max_dd_usd, false))}</td>
          <td class="num-col mono ${expCls}">${escapeHtml(fmtUsd(r.expectancy_usd))}</td>
          <td class="num-col trades-cell">
            <div class="mono">${fmtInt(r.trades)}</div>
            <div class="trades-daily">${escapeHtml(r.tradesSub)}</div>
          </td>
        </tr>`;
    })
    .join('');

  renderComparator();
}

function populateSelectors() {
  const allItems = getAllComparatorItems();
  if (!state.compareA && allItems.length) {
    state.compareA = allItems[0].rowId;
  }
  if (!state.compareB && allItems.length) {
    const colabFirst = allItems.find((i) => i.sourceType === 'colab');
    state.compareB = (colabFirst || allItems[Math.min(1, allItems.length - 1)]).rowId;
  }

  const optsHtml = allItems
    .map((item) => {
      const prefix = item.sourceType === 'ctrader' ? '[cTrader] ' : '[Colab 7Y] ';
      return `<option value="${escapeHtml(item.rowId)}">${escapeHtml(prefix + item.name)} (${escapeHtml(fmtUsd(item.net_pnl_usd))})</option>`;
    })
    .join('');

  if (dom.compareSelectA) {
    dom.compareSelectA.innerHTML = optsHtml;
    dom.compareSelectA.value = state.compareA;
  }
  if (dom.compareSelectB) {
    dom.compareSelectB.innerHTML = optsHtml;
    dom.compareSelectB.value = state.compareB;
  }

  if (dom.heatmapRunSelect) {
    if (!state.ctraderRuns.length) {
      dom.heatmapRunSelect.innerHTML = '<option value="">ไม่มี cTrader Run</option>';
    } else {
      dom.heatmapRunSelect.innerHTML = state.ctraderRuns
        .map(
          (r) =>
            `<option value="${escapeHtml(r.run_id)}">${escapeHtml(r.strategy_code)} · ${escapeHtml(String(r.period_start_utc || '').slice(0, 10))} (${escapeHtml(fmtUsd(r.metrics?.net_pnl_usd))})</option>`
        )
        .join('');
      dom.heatmapRunSelect.value = state.selectedRunId;
    }
  }
}

function renderComparator() {
  if (!dom.compareResultCards) return;
  const allItems = getAllComparatorItems();
  const itemA = allItems.find((x) => x.rowId === state.compareA) || allItems[0];
  const itemB = allItems.find((x) => x.rowId === state.compareB) || allItems[Math.min(1, allItems.length - 1)];

  if (!itemA || !itemB) {
    dom.compareResultCards.innerHTML = '<div class="intel-cmp-empty">ยังไม่มีข้อมูลเพียงพอสำหรับเทียบ</div>';
    return;
  }

  const diffWr = itemA.win_rate_pct - itemB.win_rate_pct;
  const diffPf = itemA.profit_factor - itemB.profit_factor;
  const diffExp = itemA.expectancy_usd - itemB.expectancy_usd;
  const diffNet = itemA.net_pnl_usd - itemB.net_pnl_usd;
  const diffDd = itemA.max_dd_usd - itemB.max_dd_usd;

  const cards = [
    {
      label: 'Win Rate Δ (A - B)',
      val: `${diffWr >= 0 ? '+' : ''}${fmtNum(diffWr, 2)}pp`,
      cls: diffWr >= 0 ? 'pos' : 'neg',
      sub: `A: ${fmtNum(itemA.win_rate_pct, 2)}% vs B: ${fmtNum(itemB.win_rate_pct, 2)}%`,
    },
    {
      label: 'Profit Factor Δ',
      val: `${diffPf >= 0 ? '+' : ''}${fmtNum(diffPf, 2)}`,
      cls: diffPf >= 0 ? 'pos' : 'neg',
      sub: `A: ${fmtNum(itemA.profit_factor, 2)} vs B: ${fmtNum(itemB.profit_factor, 2)}`,
    },
    {
      label: 'Expectancy / Trade Δ',
      val: fmtUsd(diffExp),
      cls: diffExp >= 0 ? 'pos' : 'neg',
      sub: `A: ${fmtUsd(itemA.expectancy_usd)} vs B: ${fmtUsd(itemB.expectancy_usd)}`,
    },
    {
      label: 'Max Drawdown Diff',
      val: fmtUsd(diffDd),
      cls: diffDd <= 0 ? 'pos' : 'neg',
      sub: `A: -$${fmtNum(itemA.max_dd_usd)} vs B: -$${fmtNum(itemB.max_dd_usd)}`,
    },
    {
      label: 'Net PnL Diff (A - B)',
      val: fmtUsd(diffNet),
      cls: diffNet >= 0 ? 'pos' : 'neg',
      sub: `A: ${fmtInt(itemA.trades)} ไม้ vs B: ${fmtInt(itemB.trades)} ไม้`,
    },
  ];

  dom.compareResultCards.innerHTML = cards
    .map(
      (c) => `
      <div class="intel-cmp-card">
        <div class="intel-cmp-label">${escapeHtml(c.label)}</div>
        <div class="intel-cmp-val mono ${c.cls}">${escapeHtml(c.val)}</div>
        <div class="intel-cmp-sub">${escapeHtml(c.sub)}</div>
      </div>`
    )
    .join('');
}

function buildExperimentHeatmapData(trades, baseCells) {
  const hourlySpread = state.calibratedCosts?.symbols?.XAUUSD?.hourly_spread_profile || {};
  const cells = {};
  const overlapWarnings = [];

  for (const t of trades) {
    if (!t.cellKey) continue;
    if (!cells[t.cellKey]) {
      cells[t.cellKey] = {
        trades: 0,
        wins: 0,
        losses: 0,
        netPnl: 0,
        grossWin: 0,
        grossLoss: 0,
        highSpreadTrades: 0,
        tradesList: [],
      };
    }
    const bucket = cells[t.cellKey];
    bucket.trades += 1;
    if (t.win) {
      bucket.wins += 1;
      bucket.grossWin += t.netPnl;
    } else {
      bucket.losses += 1;
      bucket.grossLoss += Math.abs(t.netPnl);
    }
    bucket.netPnl += t.netPnl;
    const hSpread = Number(hourlySpread[String(t.openHourUtc)] ?? 0);
    if (hSpread >= 0.14 || t.zone7 === 'NY_TO_CLOSE' || t.zone7 === 'OVERNIGHT') {
      bucket.highSpreadTrades += 1;
    }
    bucket.tradesList.push(t);
  }

  const normalized = {};
  for (const [cellKey, b] of Object.entries(cells)) {
    const wr = b.trades > 0 ? (b.wins / b.trades) * 100 : 0;
    const pf = b.grossLoss > 0 ? b.grossWin / b.grossLoss : b.grossWin > 0 ? 9.99 : 0;
    const exp = b.trades > 0 ? b.netPnl / b.trades : 0;
    const baseCell = baseCells?.[cellKey] || {};
    const baseIsNoTrade = Boolean(baseCell.is_no_trade);

    let tier = 'low_edge';
    let tierLabel = 'Low / Neutral';
    if (b.netPnl > 0 && pf >= 1.5) {
      tier = 'strong_edge';
      tierLabel = 'Profitable Edge';
    } else if (b.netPnl > 0) {
      tier = 'moderate_edge';
      tierLabel = 'Moderate Edge';
    } else if (baseIsNoTrade || b.netPnl < 0) {
      tier = 'no_trade_zone';
      tierLabel = baseIsNoTrade ? 'Overlap No-Trade!' : 'Negative Cell';
    }

    if (baseIsNoTrade || b.highSpreadTrades > 0) {
      overlapWarnings.push({
        cellKey,
        trades: b.trades,
        netPnl: b.netPnl,
        baseIsNoTrade,
        highSpreadTrades: b.highSpreadTrades,
      });
    }

    normalized[cellKey] = {
      primary_value: fmtUsd(b.netPnl),
      win_rate_pct: Number(wr.toFixed(1)),
      profit_factor: Number(pf.toFixed(2)),
      z_score: null,
      sample_size: b.trades,
      wins: b.wins,
      losses: b.losses,
      expectancy_usd: exp,
      edge_tier: tier,
      tier_label: tierLabel,
      is_no_trade: tier === 'no_trade_zone',
      base_tier_label: baseCell.tier_label || '—',
      base_primary: baseCell.primary_value || '—',
      high_spread_trades: b.highSpreadTrades,
      reason: `เข้าเทรด ${b.trades} ไม้ (${b.wins}W/${b.losses}L) · Expectancy ${fmtUsd(exp)}/ไม้ · Market 3Y Baseline ช่องนี้: ${baseCell.tier_label || '—'} (${baseCell.primary_value || '—'})`,
    };
  }

  return { normalized, overlapWarnings };
}

function updateCellInspector(cellKey, sess, wd, cell, isExpMode) {
  if (!dom.inspTitle) return;
  if (!cell || (!cell.sample_size && !cell.primary_value)) {
    dom.inspBadge.className = 'inspector-badge';
    dom.inspBadge.textContent = 'ไม่มีออเดอร์';
    dom.inspTitle.textContent = `${sess.name} · วัน${wd.th} (${wd.short})`;
    dom.inspReason.textContent = isExpMode
      ? 'Experiment Run ที่เลือกไม่ได้เปิดออเดอร์ในช่วงเวลาและวันนี้'
      : 'ไม่มีข้อมูล Baseline ในช่องนี้';
    dom.inspStats.innerHTML = '';
    return;
  }

  const badgeCls =
    cell.edge_tier === 'strong_edge' || cell.edge_tier === 'moderate_edge'
      ? 'is-good'
      : cell.edge_tier === 'no_trade_zone'
      ? 'is-bad'
      : 'is-warn';

  dom.inspBadge.className = `inspector-badge ${badgeCls}`;
  dom.inspBadge.textContent = cell.tier_label || cell.edge_tier;
  dom.inspTitle.textContent = `${sess.name} (${sess.hours}) · วัน${wd.th} — ${cell.primary_value}`;
  dom.inspReason.textContent = cell.reason || '—';

  const stats = isExpMode
    ? [
        ['Trades', `${fmtInt(cell.sample_size)} (${cell.wins}W/${cell.losses}L)`],
        ['Win Rate', `${fmtNum(cell.win_rate_pct, 1)}%`],
        ['Profit Factor', fmtNum(cell.profit_factor, 2)],
        ['Expectancy', fmtUsd(cell.expectancy_usd)],
        ['3Y Baseline', `${cell.base_tier_label} (${cell.base_primary})`],
      ]
    : [
        ['Win Rate', `${fmtNum(cell.win_rate_pct, 1)}%`],
        ['Profit Factor', fmtNum(cell.profit_factor, 2)],
        ['Z-Score', cell.z_score != null ? `${cell.z_score >= 0 ? '+' : ''}${fmtNum(cell.z_score, 2)}` : '—'],
        ['Days Sample', fmtInt(cell.sample_size)],
      ];

  dom.inspStats.innerHTML = stats
    .map(([k, v]) => `<span class="insp-kv"><span>${escapeHtml(k)}:</span> <strong>${escapeHtml(String(v))}</strong></span>`)
    .join('');
}

async function renderHeatmap() {
  if (!dom.heatmapGrid) return;
  const hm = state.summary?.day_session_heatmap;
  if (!hm) {
    dom.heatmapGrid.innerHTML = '<div style="padding:16px;color:var(--text-muted);">ไม่พบข้อมูล Day & Session Heatmap</div>';
    return;
  }

  const weekdays = hm.weekdays || [];
  const sessions = hm.sessions || [];
  const baseView = hm.views?.xauusd_3y || {};
  const baseCells = baseView.cells || {};
  const isExpMode = state.heatmapView === 'experiment_run';

  if (dom.heatmapRunWrap) {
    dom.heatmapRunWrap.hidden = !isExpMode;
  }

  let cellsToRender = baseCells;
  let overlapWarnings = [];
  const activeRun = getSelectedRun();

  if (isExpMode) {
    const trades = await ensureRunTrades(activeRun);
    const expData = buildExperimentHeatmapData(trades, baseCells);
    cellsToRender = expData.normalized;
    overlapWarnings = expData.overlapWarnings;

    if (dom.heatmapSubtitle && activeRun) {
      dom.heatmapSubtitle.textContent = `แผนที่เข้าเทรดจริงของ ${activeRun.strategy_code} (${trades.length} ไม้, Net ${fmtUsd(activeRun.metrics?.net_pnl_usd)}) เทียบ No-Trade Zone`;
    }
    if (dom.heatmapOverlapBanner) {
      dom.heatmapOverlapBanner.hidden = false;
      const noTradeHits = overlapWarnings.filter((w) => w.baseIsNoTrade);
      const highSpreadHits = overlapWarnings.reduce((s, w) => s + w.highSpreadTrades, 0);
      if (noTradeHits.length || highSpreadHits > 0) {
        const listStr = noTradeHits
          .map((w) => `${w.cellKey} (${w.trades} ไม้, ${fmtUsd(w.netPnl)})`)
          .join(', ');
        dom.heatmapOverlapBanner.className = 'intel-overlap-banner is-alert';
        dom.heatmapOverlapBanner.innerHTML = `⚠️ <strong>Overlap &amp; Spread Warning:</strong> ${
          noTradeHits.length ? `พบเข้าเทรดตรงกับ <strong>No-Trade Zone</strong> ของ XAUUSD 3Y Baseline: ${escapeHtml(listStr)} ` : ''
        }${highSpreadHits > 0 ? `· พบ ${highSpreadHits} ไม้เปิดในช่วง Rollover/High-Spread (NY_TO_CLOSE/OVERNIGHT หรือ Spread >= $0.14)` : ''}`;
      } else {
        dom.heatmapOverlapBanner.className = 'intel-overlap-banner is-clean';
        dom.heatmapOverlapBanner.innerHTML = `✅ <strong>Clean Timing Check:</strong> ออเดอร์ทั้ง ${trades.length} ไม้ของ Run นี้อยู่นอกช่อง No-Trade Zone ของ XAUUSD 3Y Baseline และไม่ชนช่วง Rollover Spread สูง`;
      }
    }
  } else {
    if (dom.heatmapSubtitle) {
      dom.heatmapSubtitle.textContent = baseView.subtitle || 'XAUUSD Historical 3Y Baseline (774 วัน) — ความคาดหวังกำไรรายวัน × ช่วงเวลา';
    }
    if (dom.heatmapOverlapBanner) {
      dom.heatmapOverlapBanner.hidden = true;
    }
  }

  dom.heatmapGrid.innerHTML = '';
  const corner = document.createElement('div');
  corner.className = 'hm-corner';
  corner.innerHTML = `<span>${isExpMode ? 'EXPERIMENT<br/>NET PNL (UTC)' : '3Y EXPECTANCY<br/>(% / SESSION)'}</span><small>UTC / TH (+7)</small>`;
  dom.heatmapGrid.appendChild(corner);

  for (const wd of weekdays) {
    const col = document.createElement('div');
    col.className = 'hm-col-head';
    col.setAttribute('role', 'columnheader');
    col.innerHTML = `<span class="hm-col-en">${escapeHtml(wd.key)}</span><span class="hm-col-th">วัน${escapeHtml(wd.th)}</span>`;
    dom.heatmapGrid.appendChild(col);
  }

  let firstSelectedArgs = null;

  for (const sess of sessions) {
    const rHead = document.createElement('div');
    rHead.className = 'hm-row-head';
    rHead.setAttribute('role', 'rowheader');
    rHead.innerHTML = `
      <span class="hm-row-title">${escapeHtml(sess.name)}</span>
      <span class="hm-row-hours">${escapeHtml(sess.hours)}</span>
      <span class="hm-row-th">TH: ${escapeHtml(sess.th)}</span>`;
    dom.heatmapGrid.appendChild(rHead);

    for (const wd of weekdays) {
      const cellKey = `${sess.key}_${wd.key}`;
      const cell = cellsToRender[cellKey];
      const baseCell = baseCells[cellKey];
      const btn = document.createElement('button');
      btn.type = 'button';

      if (cell) {
        const tier = cell.edge_tier || 'low_edge';
        btn.className = `hm-cell tier-${tier}`;
        btn.dataset.cellKey = cellKey;
        const icon = cell.is_no_trade ? '<span class="hm-hazard-icon" aria-hidden="true">⚠</span>' : '';
        const subText = isExpMode
          ? `${cell.sample_size} ไม้ (${cell.wins}W/${cell.losses}L) · Base: ${baseCell?.is_no_trade ? '⚠ No-Trade' : baseCell?.primary_value || '—'}`
          : `WR ${fmtNum(cell.win_rate_pct, 0)}% · Z ${cell.z_score >= 0 ? '+' : ''}${fmtNum(cell.z_score, 1)}`;
        btn.innerHTML = `
          ${icon}
          <span class="hm-val mono">${escapeHtml(cell.primary_value)}</span>
          <span class="hm-tier">${escapeHtml(cell.tier_label)}</span>
          <span class="hm-sub">${escapeHtml(subText)}</span>`;
      } else {
        btn.className = 'hm-cell tier-empty';
        const baseBadge = baseCell?.is_no_trade ? '3Y: ⚠ No-Trade' : `3Y: ${baseCell?.primary_value || '—'}`;
        btn.innerHTML = `
          <span class="hm-val mono" style="opacity:0.45">—</span>
          <span class="hm-tier" style="opacity:0.6">0 Trades</span>
          <span class="hm-sub">${escapeHtml(baseBadge)}</span>`;
      }

      if (state.selectedCellKey === cellKey) {
        btn.classList.add('is-selected');
        firstSelectedArgs = [cellKey, sess, wd, cell, isExpMode];
      }

      const activate = () => {
        state.selectedCellKey = cellKey;
        dom.heatmapGrid.querySelectorAll('.hm-cell.is-selected').forEach((el) => el.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        updateCellInspector(cellKey, sess, wd, cell, isExpMode);
      };

      btn.addEventListener('click', activate);
      btn.addEventListener('mouseenter', () => updateCellInspector(cellKey, sess, wd, cell, isExpMode));
      dom.heatmapGrid.appendChild(btn);
    }
  }

  if (firstSelectedArgs) {
    updateCellInspector(...firstSelectedArgs);
  } else {
    updateCellInspector('ASIA_WEDNESDAY', sessions[0] || { name: 'ASIA' }, weekdays[2] || { th: 'พุธ', short: 'WED' }, cellsToRender['ASIA_WEDNESDAY'], isExpMode);
  }
}

function renderExp7ZoneStrip(trades, activeRun) {
  if (!dom.exp7ZoneStrip) return;
  const counts = {};
  for (const z of ZONE7_META) {
    counts[z.key] = { trades: 0, wins: 0, netPnl: 0 };
  }
  for (const t of trades) {
    const b = counts[t.zone7];
    if (!b) continue;
    b.trades += 1;
    if (t.win) b.wins += 1;
    b.netPnl += t.netPnl;
  }

  const runLabel = activeRun ? `${activeRun.strategy_code} (${trades.length} ไม้)` : 'ไม่มี Run ที่เลือก';
  dom.exp7ZoneStrip.innerHTML = `
    <div class="intel-7zone-head">
      <span class="intel-compare-tag">EXPERIMENT 7-ZONE BREAKDOWN</span>
      <span class="intel-7zone-sub">จำแนกจุดเปิดออเดอร์ของ <strong>${escapeHtml(runLabel)}</strong> ตาม 7 โซนเวลา UTC (ตรงกับ Research/Hybrid Merger)</span>
    </div>
    <div class="intel-7zone-grid">
      ${ZONE7_META.map((z) => {
        const b = counts[z.key];
        const cls = b.trades === 0 ? '' : b.netPnl > 0 ? 'is-pos' : 'is-neg';
        return `
          <div class="intel-7zone-cell ${cls} ${z.isTrans ? 'is-trans' : ''}" data-zone-pick="${escapeHtml(z.key)}">
            <div class="z7-name">${escapeHtml(z.label)}${z.isTrans ? ' ⚡' : ''}</div>
            <div class="z7-hours">${escapeHtml(z.hours)}</div>
            <div class="z7-val mono">${b.trades ? `${b.trades} ไม้ · ${fmtUsd(b.netPnl)}` : '0 ไม้'}</div>
            <div class="z7-wr">${b.trades ? `${b.wins}W / ${b.trades - b.wins}L` : '—'}</div>
          </div>`;
      }).join('')}
    </div>`;
}

async function renderV5SituationalSection() {
  if (!dom.v5SituationalBody) return;
  const activeRun = getSelectedRun();
  const trades = await ensureRunTrades(activeRun);
  renderExp7ZoneStrip(trades, activeRun);

  const symData = state.regimeMatrix?.symbols?.XAUUSD;
  if (!symData) {
    dom.v5SituationalBody.innerHTML = '<div style="padding:16px;color:var(--text-muted);">ไม่พบข้อมูล V6.1 XAUUSD Situational Matrix</div>';
    return;
  }

  const matrix = symData.regime_strategy_matrix || [];
  const win = symData.data_window || {};
  const blow = symData.blowup_forensics || {};
  const mem = symData.strategy_memory || {};

  if (dom.v5SummaryBar) {
    dom.v5SummaryBar.innerHTML = [
      `📊 Symbol Locked: <strong>XAUUSD</strong>`,
      `🕒 Window: <strong>${escapeHtml(win.start_time_utc || '—')} → ${escapeHtml(win.end_time_utc || '—')}</strong>`,
      `🔬 Regime Situations: <strong>${matrix.length}</strong>`,
      `💥 Blowup Events: <strong>${fmtInt(blow.total_severe_events ?? 0)}</strong> (Zero-SL: ${fmtInt(blow.zero_sl_events ?? 0)})`,
      `🛡️ Active Strategies: <strong>${Object.keys(mem).length}</strong>`,
    ]
      .map((s) => `<span class="v5-pill-stat">${s}</span>`)
      .join('');
  }

  if (state.v5Tab === 'matrix') {
    const zones = ['ALL', ...ZONE7_META.map((z) => z.key)];
    const filtered = state.v5ZoneFilter === 'ALL' ? matrix : matrix.filter((r) => r.session_zone === state.v5ZoneFilter);

    dom.v5SituationalBody.innerHTML = `
      <div class="v5-filter-row">
        <span style="font-size:11px;color:var(--text-muted);margin-right:4px;">กรองตามโซน UTC:</span>
        ${zones
          .map(
            (z) =>
              `<button type="button" class="view-pill ${state.v5ZoneFilter === z ? 'active' : ''}" data-zfilter="${escapeHtml(z)}">${escapeHtml(z)}</button>`
          )
          .join('')}
      </div>
      <div class="table-scroll">
        <table class="v5-sit-table">
          <thead>
            <tr>
              <th>Session Zone</th>
              <th>Regime</th>
              <th>Best Strategy (OOS Verified)</th>
              <th>OOS Result</th>
              <th>IS Result</th>
              <th>สรุปผลจริงในสถานการณ์</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((r) => {
                const bc = r.best_candidate || {};
                const oos = bc.oos_stats || {};
                const isS = bc.is_stats || {};
                const oosCls = Number(oos.net_pnl_usd) > 0 ? 'pos' : Number(oos.net_pnl_usd) < 0 ? 'neg' : '';
                const isTrans = String(r.session_zone || '').includes('_TO_');
                return `
                  <tr>
                    <td class="mono"><strong>${escapeHtml(r.session_zone)}</strong>${isTrans ? ' <span class="status-chip is-warn">รอยต่อ</span>' : ''}</td>
                    <td class="mono">${escapeHtml(r.macro_regime)}</td>
                    <td>
                      <strong>${escapeHtml(bc.strategy_id || '—')}</strong> · <span class="mono">${escapeHtml(bc.profile || '—')}</span>
                      <div style="font-size:11px;color:var(--text-muted);">SL ${fmtNum(bc.sl_atr, 1)} ATR · RR 1:${fmtNum(bc.rr, 1)}</div>
                    </td>
                    <td class="mono ${oosCls}">
                      ${fmtInt(oos.trades)} ไม้ (${fmtInt(oos.wins)}W, ${fmtNum(oos.win_rate_pct, 1)}%)<br/>
                      <strong>${fmtUsd(oos.net_pnl_usd)}</strong> · PF ${fmtNum(oos.profit_factor, 2)}
                    </td>
                    <td class="mono" style="color:var(--text-muted);">
                      ${fmtInt(isS.trades)} ไม้ · ${fmtUsd(isS.net_pnl_usd)}
                    </td>
                    <td>${escapeHtml(r.verdict_th || '—')}</td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`;

    dom.v5SituationalBody.querySelectorAll('[data-zfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.v5ZoneFilter = btn.dataset.zfilter || 'ALL';
        renderV5SituationalSection();
      });
    });
    return;
  }

  if (state.v5Tab === 'forensics') {
    const cases = blow.top_cases || [];
    dom.v5SituationalBody.innerHTML = `
      <div class="table-scroll">
        <table class="v5-sit-table">
          <thead>
            <tr>
              <th>Strategy / Mode</th>
              <th>Side</th>
              <th>Entry → Worst (UTC)</th>
              <th>Zone (Entry → Worst)</th>
              <th>MAE / PnL</th>
              <th>Spread Worst</th>
              <th>Diagnosis &amp; Countermeasure</th>
            </tr>
          </thead>
          <tbody>
            ${cases
              .map(
                (c) => `
              <tr>
                <td class="mono"><strong>${escapeHtml(c.strategy_id)}</strong><br/><span style="color:var(--text-muted);font-size:11px;">${escapeHtml(c.sl_mode || c.profile)}</span></td>
                <td class="mono">${escapeHtml(c.side)}</td>
                <td class="mono" style="font-size:11px;">${escapeHtml(c.entry_time)}<br/>➔ ${escapeHtml(c.worst_time)}</td>
                <td class="mono" style="font-size:11px;">${escapeHtml(c.entry_zone)} ➔ <strong>${escapeHtml(c.worst_zone)}</strong></td>
                <td class="mono neg"><strong>${fmtNum(c.mae_atr, 1)} ATR</strong><br/>${fmtUsd(c.pnl_usd)}</td>
                <td class="mono">${fmtNum(c.spread_at_worst, 3)}</td>
                <td>
                  <strong>${escapeHtml(c.diagnosis)}</strong>
                  <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">${escapeHtml(c.recommended_countermeasure)}</div>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
    return;
  }

  const memEntries = Object.entries(mem);
  dom.v5SituationalBody.innerHTML = `
    <div class="v5-mem-grid">
      ${memEntries
        .map(([sid, m]) => {
          const wins = m.winning_contexts_oos || [];
          const fails = m.forensic_failure_hotspots || [];
          return `
            <div class="v5-mem-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong class="mono">${escapeHtml(sid)} · ${escapeHtml(m.name || '')}</strong>
                <span class="status-chip is-promoted">${escapeHtml(m.status || 'ACTIVE')}</span>
              </div>
              <div style="font-size:11px;color:var(--text-muted);">Family: ${escapeHtml(m.family || '—')}</div>
              <div>
                <div style="font-size:11px;font-weight:700;color:#22c55e;">✅ Winning Contexts (OOS):</div>
                <ul class="v5-mem-list">
                  ${wins.length ? wins.map((w) => `<li>${escapeHtml(w)}</li>`).join('') : '<li>ยังไม่มี Context ชนะโดดเด่น</li>'}
                </ul>
              </div>
              <div>
                <div style="font-size:11px;font-weight:700;color:#f87171;">⚠️ Failure Hotspots:</div>
                <ul class="v5-mem-list">
                  ${fails.length ? fails.map((f) => `<li>${escapeHtml(f.context)} (${fmtInt(f.count)}x)</li>`).join('') : '<li>ไม่พบ Hotspot</li>'}
                </ul>
              </div>
            </div>`;
        })
        .join('')}
    </div>`;
}

function openInfoModal(topic) {
  const info = INFO_GLOSSARY[topic];
  if (!info || !dom.infoModal) return;
  dom.infoModalTitle.textContent = info.title;
  dom.infoModalBody.innerHTML = info.html;
  dom.infoModal.hidden = false;
}

function closeInfoModal() {
  if (dom.infoModal) dom.infoModal.hidden = true;
}

function bindEvents() {
  dom.btnRefreshData?.addEventListener('click', () => loadAllData());

  dom.matrixModeTabs?.querySelectorAll('.seg-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.matrixMode = btn.dataset.mode || 'ctrader_experiments';
      dom.matrixModeTabs.querySelectorAll('.seg-tab').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderMatrix();
    });
  });

  document.querySelectorAll('#sectionMatrix .sort-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.sort;
      if (state.sortKey === k) {
        state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      } else {
        state.sortKey = k;
        state.sortDir = 'desc';
      }
      renderMatrix();
    });
  });

  dom.matrixBody?.addEventListener('click', async (ev) => {
    const tr = ev.target.closest('tr[data-run-id]');
    if (!tr) return;
    const rid = tr.dataset.runId;
    if (rid) {
      state.selectedRunId = rid;
      state.compareA = `CTRADER::${rid}`;
      if (dom.compareSelectA) dom.compareSelectA.value = state.compareA;
      if (dom.heatmapRunSelect) dom.heatmapRunSelect.value = rid;
      state.heatmapView = 'experiment_run';
      dom.heatmapViewPills?.querySelectorAll('.view-pill').forEach((b) => {
        b.classList.toggle('active', b.dataset.view === 'experiment_run');
      });
      renderMatrix();
      await Promise.all([renderHeatmap(), renderV5SituationalSection()]);
    }
  });

  dom.compareSelectA?.addEventListener('change', () => {
    state.compareA = dom.compareSelectA.value;
    renderComparator();
  });

  dom.compareSelectB?.addEventListener('change', () => {
    state.compareB = dom.compareSelectB.value;
    renderComparator();
  });

  dom.heatmapViewPills?.querySelectorAll('.view-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.heatmapView = btn.dataset.view || 'xauusd_3y';
      dom.heatmapViewPills.querySelectorAll('.view-pill').forEach((b) => b.classList.toggle('active', b === btn));
      renderHeatmap();
    });
  });

  dom.heatmapRunSelect?.addEventListener('change', async () => {
    state.selectedRunId = dom.heatmapRunSelect.value;
    renderTickers();
    renderMatrix();
    await Promise.all([renderHeatmap(), renderV5SituationalSection()]);
  });

  dom.v5SubTabs?.querySelectorAll('.seg-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.v5Tab = btn.dataset.v5tab || 'matrix';
      dom.v5SubTabs.querySelectorAll('.seg-tab').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderV5SituationalSection();
    });
  });

  document.querySelectorAll('.intel-info-btn').forEach((btn) => {
    btn.addEventListener('click', () => openInfoModal(btn.dataset.info));
  });
  dom.btnCloseInfo?.addEventListener('click', closeInfoModal);
  dom.infoModal?.addEventListener('click', (e) => {
    if (e.target === dom.infoModal) closeInfoModal();
  });
}

async function loadAllData() {
  const entries = Object.entries(DATA_PATHS);
  const settled = await Promise.allSettled(entries.map(([, path]) => fetchJson(path)));
  const data = {};
  const failedSources = [];

  settled.forEach((res, idx) => {
    const [key, path] = entries[idx];
    if (res.status === 'fulfilled') {
      data[key] = res.value;
    } else {
      failedSources.push(path);
    }
  });

  const allRuns = Array.isArray(data.ctraderHistory?.runs) ? data.ctraderHistory.runs : [];
  state.ctraderRuns = allRuns.filter((r) => String(r.symbol || '').toUpperCase() === 'XAUUSD');
  state.colabBacktest = data.colabBacktest || null;
  state.colabAudit = data.colabAudit || null;
  state.calibratedCosts = data.calibratedCosts || null;
  state.summary = data.summary || null;
  state.regimeMatrix = data.regimeMatrix || null;

  if (!state.selectedRunId && state.ctraderRuns.length) {
    state.selectedRunId = state.ctraderRuns[0].run_id;
  }

  if (dom.offlineBanner) {
    const criticalFailed = failedSources.filter((p) => !p.includes('watchdog') && !p.includes('web_alerts'));
    dom.offlineBanner.hidden = criticalFailed.length === 0;
    if (criticalFailed.length && dom.offlineBannerText) {
      dom.offlineBannerText.textContent = `โหลดข้อมูลบางไฟล์ไม่สำเร็จ (${criticalFailed.join(', ')}) — กำลังแสดงข้อมูลส่วนที่โหลดได้`;
    }
  }

  const snapIso = data.ctraderHistory?.generated_utc || data.colabBacktest?.generated_utc || data.summary?.meta?.generated_utc;
  if (dom.syncNote) {
    dom.syncNote.textContent = snapIso ? `Data snapshot: ${formatRelativeTime(snapIso).short} (${snapIso.slice(0, 16).replace('T', ' ')} UTC)` : 'Data snapshot: Active';
  }

  updateShellTelemetry({
    watchdog: data.watchdog || null,
    webAlerts: data.webAlerts || null,
    liveStatus: data.liveStatus || null,
    overviewSummary: data.overviewSummary || null,
    failedSources,
  });

  populateSelectors();
  renderTickers();
  renderMatrix();
  await Promise.all([renderHeatmap(), renderV5SituationalSection()]);
}

document.addEventListener('DOMContentLoaded', async () => {
  mountShell({ activePage: 'intelligence.html', onRetry: loadAllData });
  cacheDom();
  bindEvents();
  await loadAllData();
});
