import { mountShell, updateShellTelemetry, escapeHtml, formatRelativeTime } from './shell.js?v=6.3.0';

const DATA_PATHS = {
  ctraderHistory: 'data/ctrader_backtest_history.json',
  colabBacktest: 'data/xau_7y_colab_backtest.json',
  calibratedCosts: 'data/calibrated_costs.json',
  watchdog: 'data/watchdog_status.json',
  webAlerts: 'data/web_alerts.json',
  liveStatus: 'data/live_status.json',
  overviewSummary: 'data/overview_summary.json',
};

function fmtUsd(v, signed = true) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '-' : '') : n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtNum(v, d = 2) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
}

function fmtInt(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—';
}

async function fetchJson(url) {
  const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return res.json();
}

function buildSparklineSvg(values, strokeColor) {
  if (!Array.isArray(values) || values.length < 2) {
    return '<div style="height:100%;display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--text-muted);">ยังไม่มีข้อมูลเส้นกราฟ</div>';
  }
  const W = 420;
  const H = 74;
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (W - pad * 2);
    const y = pad + (1 - (v - min) / span) * (H - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
      <polyline fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round" points="${pts.join(' ')}" />
    </svg>`;
}

async function renderLatestCtrader(runs) {
  const host = document.getElementById('card-latest-ctrader');
  if (!host) return;
  const xauRuns = (Array.isArray(runs) ? runs : []).filter((r) => String(r.symbol || '').toUpperCase() === 'XAUUSD');
  const latest = xauRuns[0];

  if (!latest) {
    host.innerHTML = `
      <div class="ov-card-head">
        <h2 class="ov-card-title">📋 Latest cTrader Run (XAUUSD)</h2>
        <span class="ov-pill">0 Runs</span>
      </div>
      <div class="ov-loading">ยังไม่มีผล cTrader Backtest ที่ Sync ขึ้นเว็บ</div>`;
    return;
  }

  const m = latest.metrics || {};
  const net = Number(m.net_pnl_usd ?? 0);
  const cls = net > 0 ? 'pos' : net < 0 ? 'neg' : '';
  const pillCls = net > 0 ? 'is-pos' : net < 0 ? 'is-neg' : '';
  const period = `${String(latest.period_start_utc || '').slice(0, 10)} → ${String(latest.period_end_utc || '').slice(0, 10)}`;

  let balSeries = [];
  if (latest.files?.events_json) {
    try {
      const evs = await fetchJson(latest.files.events_json);
      const initBal = Number(m.initial_balance_usd ?? 1000);
      balSeries = [initBal];
      for (const e of Array.isArray(evs) ? evs : []) {
        if (Number.isFinite(Number(e?.balance))) balSeries.push(Number(e.balance));
      }
    } catch (_) {}
  }

  host.innerHTML = `
    <div class="ov-card-head">
      <h2 class="ov-card-title">📋 Latest cTrader Run (${escapeHtml(latest.symbol)})</h2>
      <span class="ov-pill ${pillCls}">${escapeHtml(latest.strategy_code || latest.bot_name || 'RUN')}</span>
    </div>
    <div class="ov-big-row">
      <div class="ov-big-val mono ${cls}">${escapeHtml(fmtUsd(net))}</div>
      <div class="ov-big-sub mono">${escapeHtml(period)} · ${escapeHtml(String(latest.timeframe || 'm1').toUpperCase())}</div>
    </div>
    <div class="ov-stat-grid">
      <div class="ov-stat-box"><span class="ov-stat-lbl">Trades</span><span class="ov-stat-val mono">${fmtInt(m.total_trades)} (${fmtInt(m.wins)}W/${fmtInt(m.losses)}L)</span></div>
      <div class="ov-stat-box"><span class="ov-stat-lbl">Win Rate</span><span class="ov-stat-val mono">${fmtNum(m.win_rate_pct, 2)}%</span></div>
      <div class="ov-stat-box"><span class="ov-stat-lbl">Profit Factor</span><span class="ov-stat-val mono">${fmtNum(m.profit_factor, 2)}</span></div>
      <div class="ov-stat-box"><span class="ov-stat-lbl">Max DD</span><span class="ov-stat-val mono neg">-${escapeHtml(fmtUsd(m.max_drawdown_usd, false))}</span></div>
    </div>
    <div class="ov-spark-wrap">${buildSparklineSvg(balSeries, net >= 0 ? '#4ade80' : '#f87171')}</div>
    <div class="ov-btn-row">
      <a href="experiment-lab.html" class="ov-link-btn">🧪 เปิดใน Experiment Lab →</a>
      ${latest.files?.report_html ? `<a href="${escapeHtml(latest.files.report_html)}" target="_blank" rel="noopener noreferrer" class="ov-link-btn">📄 เปิด Report ดั้งเดิม</a>` : ''}
    </div>`;
}

function renderCloudLakeCard(colabBacktest, calibratedCosts) {
  const host = document.getElementById('card-cloud-lake');
  if (!host) return;
  const lin = colabBacktest?.data_lineage || {};
  const costXau = calibratedCosts?.symbols?.XAUUSD || {};
  const bars = Number(lin.cleaned_bars || 2440629);
  const firstDate = String(lin.first_bar_utc || '2019-12-29').slice(0, 10);
  const lastDate = String(lin.last_bar_utc || '2026-11-27').slice(0, 10);
  const comm = costXau.commission_per_001_lot_usd ?? 0.08;
  const slipBase = costXau.adverse_slippage?.combined_mean_rt_usd ?? 0.1578;
  const slipP95 = costXau.round_trip_slippage?.p95 ?? 0.61;
  const maxSpread = lin.max_spread_usd_preserved ?? 38.38;
  const extremeCount = lin.extreme_spread_events_preserved ?? 15923;
  const strats = Object.keys(colabBacktest?.strategies || {}).length;

  host.innerHTML = `
    <div class="ov-card-head">
      <h2 class="ov-card-title">☁️ XAUUSD 7Y Cloud Lake &amp; Empirical Cost</h2>
      <span class="ov-pill is-gold">V6.1 VERIFIED</span>
    </div>
    <div class="ov-big-row">
      <div class="ov-big-val mono">${fmtInt(bars)} M1</div>
      <div class="ov-big-sub mono">${escapeHtml(firstDate)} → ${escapeHtml(lastDate)}</div>
    </div>
    <div class="ov-stat-grid">
      <div class="ov-stat-box"><span class="ov-stat-lbl">Commission (0.01)</span><span class="ov-stat-val mono">$${fmtNum(comm, 2)} RT</span></div>
      <div class="ov-stat-box"><span class="ov-stat-lbl">Adverse Slip</span><span class="ov-stat-val mono">$${fmtNum(slipBase, 4)}/oz</span></div>
      <div class="ov-stat-box"><span class="ov-stat-lbl">P95 Stress Slip</span><span class="ov-stat-val mono">+$${fmtNum(slipP95, 2)}/oz</span></div>
      <div class="ov-stat-box"><span class="ov-stat-lbl">Extreme Events</span><span class="ov-stat-val mono">${fmtInt(extremeCount)} (max $${fmtNum(maxSpread, 2)})</span></div>
    </div>
    <div class="ov-stat-box" style="font-size:12px;color:var(--text-secondary);">
      3-Way Chronological Split: <strong>Train (2020–2023)</strong> · <strong>Val (2024–2025)</strong> · <strong>Locked OOS Vault (2026+)</strong> · Baseline Colab Strategies: <strong>${strats}</strong> · Demo Bot #5258778 ปิดถาวร
    </div>
    <div class="ov-btn-row">
      <a href="intelligence.html" class="ov-link-btn">📊 เทียบกับ Colab 7Y &amp; 7-Zone →</a>
      <a href="improvement-audit.html" class="ov-link-btn">🛡️ ดูกฎระบบ V6.1 &amp; Audit →</a>
    </div>`;
}

function renderRecentRuns(runs) {
  const host = document.getElementById('card-recent-runs');
  if (!host) return;
  const xauRuns = (Array.isArray(runs) ? runs : []).filter((r) => String(r.symbol || '').toUpperCase() === 'XAUUSD');

  host.innerHTML = `
    <div class="ov-card-head">
      <h2 class="ov-card-title">📦 cTrader Archived Runs (XAUUSD)</h2>
      <a href="experiment-lab.html" class="ov-link-btn" style="padding:4px 9px;font-size:11px;">เปิดทั้งหมด (${xauRuns.length})</a>
    </div>
    ${!xauRuns.length ? '<div class="ov-loading">ยังไม่มีประวัติ Run</div>' : `
      <div class="ov-table-wrap">
        <table class="ov-table">
          <thead>
            <tr>
              <th>Strategy</th>
              <th>Period (UTC)</th>
              <th>Trades (WR)</th>
              <th>PF</th>
              <th>Net PnL</th>
            </tr>
          </thead>
          <tbody>
            ${xauRuns.slice(0, 8).map((r) => {
              const m = r.metrics || {};
              const net = Number(m.net_pnl_usd ?? 0);
              return `
                <tr>
                  <td class="mono"><strong>${escapeHtml(r.strategy_code || r.bot_name)}</strong></td>
                  <td class="mono">${escapeHtml(String(r.period_start_utc || '').slice(0, 10))} → ${escapeHtml(String(r.period_end_utc || '').slice(0, 10))}</td>
                  <td class="mono">${fmtInt(m.total_trades)} (${fmtNum(m.win_rate_pct, 1)}%)</td>
                  <td class="mono">${fmtNum(m.profit_factor, 2)}</td>
                  <td class="mono ${net >= 0 ? 'pos' : 'neg'}"><strong>${escapeHtml(fmtUsd(net))}</strong></td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`}`;
}

function renderQuickNav() {
  const host = document.getElementById('card-quick-nav');
  if (!host) return;
  const tiles = [
    { href: 'experiment-lab.html', icon: '🧪', title: 'Experiment Lab', sub: 'Report ดั้งเดิม + กราฟจุดเข้าออก' },
    { href: 'intelligence.html', icon: '📊', title: 'Intelligence', sub: 'Heatmap XAUUSD + 7-Zone Matrix' },
    { href: 'improvement-audit.html', icon: '🛡️', title: 'Audit & Archive', sub: 'กฎ V6.1 + Audit Log + ประวัติเก่า' },
    { href: 'database.html', icon: '🗄️', title: 'Database', sub: 'JSON Explorer & Data Catalog' },
  ];
  host.innerHTML = `
    <div class="ov-card-head">
      <h2 class="ov-card-title">⚡ Quick Access (5-Page Hub)</h2>
      <span class="ov-pill">100% XAUUSD Focus</span>
    </div>
    <div class="ov-quick-grid">
      ${tiles.map((t) => `
        <a href="${escapeHtml(t.href)}" class="ov-quick-tile">
          <span class="ov-quick-icon" aria-hidden="true">${t.icon}</span>
          <div>
            <div style="font-weight:700;font-size:13px;">${escapeHtml(t.title)}</div>
            <div style="font-size:11px;color:var(--text-muted);">${escapeHtml(t.sub)}</div>
          </div>
        </a>`).join('')}
    </div>`;
}

async function loadAllData() {
  const entries = Object.entries(DATA_PATHS);
  const settled = await Promise.allSettled(entries.map(([, p]) => fetchJson(p)));
  const data = {};
  const failedSources = [];
  settled.forEach((res, i) => {
    const [k, p] = entries[i];
    if (res.status === 'fulfilled') data[k] = res.value;
    else failedSources.push(p);
  });

  updateShellTelemetry({
    watchdog: data.watchdog || null,
    webAlerts: data.webAlerts || null,
    liveStatus: data.liveStatus || null,
    overviewSummary: data.overviewSummary || null,
    failedSources,
  });

  const snapIso = data.ctraderHistory?.generated_utc || data.colabBacktest?.generated_utc || data.calibratedCosts?.calibrated_at;
  const refreshEl = document.getElementById('overview-last-refresh');
  if (refreshEl) {
    refreshEl.textContent = snapIso ? `Sync: ${formatRelativeTime(snapIso).short} (${snapIso.slice(0, 16).replace('T', ' ')} UTC)` : 'Sync: Active';
  }

  const runs = data.ctraderHistory?.runs || [];
  await renderLatestCtrader(runs);
  renderCloudLakeCard(data.colabBacktest, data.calibratedCosts);
  renderRecentRuns(runs);
  renderQuickNav();
}

document.addEventListener('DOMContentLoaded', async () => {
  mountShell({ activePage: 'index.html', onRetry: loadAllData });
  document.getElementById('overview-manual-refresh')?.addEventListener('click', loadAllData);
  await loadAllData();
});
