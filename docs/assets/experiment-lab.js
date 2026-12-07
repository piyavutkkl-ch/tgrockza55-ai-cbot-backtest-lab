/* ============================================================================
   PAGE 4: cTrader Native Backtest Master-Detail Viewer (experiment-lab.js)
   100% cTrader Reports Left List (Search + Sort) + Embedded Report +
   Bottom-Right 2D-Resizable Strategy Analysis & Real-Tick Chart Drawer
   ============================================================================ */

import { mountShell, loadShellTelemetryOnly, escapeHtml } from './shell.js?v=6.3.0';

const state = {
  runs: [],
  activeRunId: null,
  searchQuery: '',
  sortBy: 'uploaded', // 'uploaded' | 'name' | 'net_pnl'
  sortDir: 'desc',    // 'desc' | 'asc'
};

function getFilteredSortedRuns() {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.runs.filter((r) => {
    if (!q) return true;
    const hay = [
      r.strategy_code,
      r.bot_name,
      r.symbol,
      r.timeframe,
      r.note,
      r.run_id,
    ].join(' ').toLowerCase();
    return hay.includes(q);
  });

  const mult = state.sortDir === 'asc' ? 1 : -1;
  return filtered.slice().sort((a, b) => {
    if (state.sortBy === 'name') {
      const na = String(a.strategy_code || a.bot_name || '').toLowerCase();
      const nb = String(b.strategy_code || b.bot_name || '').toLowerCase();
      return na.localeCompare(nb) * mult;
    }
    if (state.sortBy === 'net_pnl') {
      const pa = Number(a.metrics?.net_pnl_usd || 0);
      const pb = Number(b.metrics?.net_pnl_usd || 0);
      return (pa - pb) * mult;
    }
    // Default: uploaded timestamp
    const ta = Date.parse(a.uploaded_at_utc || a.source_mtime_utc || '') || 0;
    const tb = Date.parse(b.uploaded_at_utc || b.source_mtime_utc || '') || 0;
    return (ta - tb) * mult;
  });
}

function renderReportList() {
  const host = document.getElementById('cr-report-list');
  const badge = document.getElementById('cr-count-badge');
  if (!host) return;

  const list = getFilteredSortedRuns();
  if (badge) badge.textContent = `${list.length}/${state.runs.length}`;

  if (!list.length) {
    host.innerHTML = '<div class="cr-list-empty">ไม่พบ Report ที่ตรงกับเงื่อนไข</div>';
    return;
  }

  if (!state.activeRunId || !list.some((r) => r.run_id === state.activeRunId)) {
    state.activeRunId = list[0].run_id;
  }

  host.innerHTML = list.map((r) => {
    const m = r.metrics || {};
    const net = Number(m.net_pnl_usd || 0);
    const netCls = net >= 0 ? 'pos' : 'neg';
    const netSign = net >= 0 ? '+' : '';
    const trades = Number(m.total_trades || 0);
    const wr = Number(m.win_rate_pct || 0).toFixed(1);
    const upDate = String(r.uploaded_at_utc || r.source_mtime_utc || '').slice(0, 16).replace('T', ' ');
    const isActive = r.run_id === state.activeRunId;

    return `
      <button
        type="button"
        class="cr-report-item ${isActive ? 'is-active' : ''}"
        data-run-id="${escapeHtml(r.run_id)}"
        role="option"
        aria-selected="${isActive ? 'true' : 'false'}"
      >
        <div class="cr-item-top">
          <span class="cr-item-name mono">${escapeHtml(r.strategy_code || r.bot_name)}</span>
          <span class="cr-item-pnl mono ${netCls}">${netSign}$${net.toFixed(2)}</span>
        </div>
        <div class="cr-item-meta">
          <span class="mono">${escapeHtml(r.symbol)} · ${escapeHtml(r.timeframe)}</span>
          <span class="mono">${trades} ไม้ (${wr}%)</span>
        </div>
        <div class="cr-item-date mono">${escapeHtml(upDate)} UTC</div>
      </button>
    `;
  }).join('');

  host.querySelectorAll('.cr-report-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-run-id');
      if (id && id !== state.activeRunId) {
        state.activeRunId = id;
        renderReportList();
        renderActiveReport();
      }
    });
  });
}

function setLinkVisibility(elId, href) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (href) {
    el.href = href;
    el.hidden = false;
  } else {
    el.href = '#';
    el.hidden = true;
  }
}

function renderActiveReport() {
  const run = state.runs.find((r) => r.run_id === state.activeRunId) || null;
  const iframe = document.getElementById('cr-report-iframe');
  const empty = document.getElementById('cr-empty-state');
  const metaHost = document.getElementById('cr-active-meta');

  if (!run) {
    if (iframe) iframe.src = 'about:blank';
    if (empty) empty.hidden = false;
    if (metaHost) metaHost.innerHTML = '<span class="mono">ไม่พบ Report</span>';
    setLinkVisibility('cr-open-tab', '');
    setLinkVisibility('cr-link-events', '');
    setLinkVisibility('cr-link-cbotset', '');
    setLinkVisibility('cr-link-log', '');
    renderAnalysisPanel(null);
    return;
  }

  const m = run.metrics || {};
  const f = run.files || {};
  const p = run.parameters || {};
  const net = Number(m.net_pnl_usd || 0);
  const netSign = net >= 0 ? '+' : '';
  const netCol = net >= 0 ? 'var(--accent-green-text)' : 'var(--accent-red-text)';
  const pStart = String(run.period_start_utc || '').slice(0, 10);
  const pEnd = String(run.period_end_utc || '').slice(0, 10);

  if (metaHost) {
    metaHost.innerHTML = `
      <strong class="mono" style="font-size:13px;">${escapeHtml(run.strategy_code || run.bot_name)}</strong>
      <span class="cr-meta-chip mono">${escapeHtml(run.symbol)} · ${escapeHtml(run.timeframe)}</span>
      <span class="cr-meta-chip mono">${escapeHtml(pStart)} .. ${escapeHtml(pEnd)}</span>
      <span class="cr-meta-chip mono" style="color:${netCol};font-weight:700;">Net ${netSign}$${net.toFixed(2)} · PF ${Number(m.profit_factor || 0).toFixed(2)}</span>
      <span class="cr-meta-chip mono">P1=${escapeHtml(String(p.P1 ?? '–'))} · P2=${escapeHtml(String(p.P2 ?? '–'))} · Lots=${escapeHtml(String(p.Lots ?? '0.01'))}</span>
    `;
  }

  setLinkVisibility('cr-open-tab', f.report_html || '');
  setLinkVisibility('cr-link-events', f.events_json || '');
  setLinkVisibility('cr-link-cbotset', f.parameters_cbotset || '');
  setLinkVisibility('cr-link-log', f.log_txt || '');

  if (iframe && f.report_html) {
    if (empty) empty.hidden = true;
    iframe.src = f.report_html;
  } else {
    if (iframe) iframe.src = 'about:blank';
    if (empty) empty.hidden = false;
  }

  renderAnalysisPanel(run);
}

function renderAnalysisPanel(run) {
  const body = document.getElementById('cr-analysis-body');
  if (!body) return;

  if (!run) {
    body.innerHTML = '<div style="color:var(--text-muted);font-size:12.5px;">เลือกรายการ Report เพื่อดูคำอธิบายกลยุทธ์และกราฟจริง</div>';
    return;
  }

  const an = run.analysis || {};
  const entryList = (Array.isArray(an.entry_rules) ? an.entry_rules : []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  const exitList = (Array.isArray(an.exit_rules) ? an.exit_rules : []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  const winList = (Array.isArray(an.winning_periods) ? an.winning_periods : []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  const lossList = (Array.isArray(an.losing_periods) ? an.losing_periods : []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  const charts = Array.isArray(an.charts) ? an.charts : [];

  const chartsHtml = charts.length
    ? charts.map((c) => `
      <div class="cr-chart-card">
        <div class="cr-chart-card-head">
          <span>${escapeHtml(c.title || 'Trade Chart')}</span>
          <span class="mono" style="font-size:10px;color:var(--accent-blue-text);">คลิกเพื่อซูม 🔍</span>
        </div>
        <button
          type="button"
          class="cr-chart-img-btn"
          data-zoom-src="${escapeHtml(c.image)}"
          data-zoom-title="${escapeHtml(c.title || '')}"
          data-zoom-cap="${escapeHtml(c.caption || '')}"
        >
          <img class="cr-chart-img" src="${escapeHtml(c.image)}" alt="${escapeHtml(c.title || 'Chart')}" loading="lazy" />
        </button>
        <div class="cr-chart-cap mono">${escapeHtml(c.caption || '')}</div>
      </div>
    `).join('')
    : '<div class="cr-box"><span style="font-size:12px;color:var(--text-muted);">ยังไม่มีภาพกราฟประกอบสำหรับ Report นี้ (รัน <code>sync_ctrader_backtest.py</code> เพื่อสร้างภาพจาก Tick จริงอัตโนมัติ)</span></div>';

  body.innerHTML = `
    <div class="cr-summary-banner">
      <strong>📌 สรุปผลทดสอบจริง:</strong> ${escapeHtml(an.summary || `${run.strategy_code} (${run.symbol} ${run.timeframe})`)}
    </div>

    <div class="cr-analysis-grid">
      <div class="cr-box">
        <h3 class="cr-box-title">🟢 เงื่อนไขเข้า &amp; ออกของกลยุทธ์</h3>
        <ul class="cr-box-list">
          ${entryList || '<li>ไม่ได้ระบุเงื่อนไขเข้า</li>'}
          ${exitList || '<li>ไม่ได้ระบุเงื่อนไขออก</li>'}
        </ul>
      </div>

      <div class="cr-box win">
        <h3 class="cr-box-title">📈 ช่วงที่ทำกำไรได้ (Winning Trades)</h3>
        <ul class="cr-box-list">${winList || '<li>ไม่มีข้อมูล</li>'}</ul>
      </div>

      <div class="cr-box loss">
        <h3 class="cr-box-title">📉 ช่วงที่แพ้ขาดทุน (Losing / SL Hit)</h3>
        <ul class="cr-box-list">${lossList || '<li>ไม่มีข้อมูล</li>'}</ul>
      </div>
    </div>

    ${an.takeaway ? `<div class="cr-box"><strong>💡 ข้อค้นพบ &amp; แนวทางปรับปรุงรอบถัดไป:</strong> <span style="font-size:12px;color:var(--text-secondary);">${escapeHtml(an.takeaway)}</span></div>` : ''}

    <div>
      <h3 class="cr-box-title" style="margin-bottom:8px;">🖼️ ตัวอย่างกราฟประกอบจากข้อมูล Tick จริง (Pepperstone .zticks + จุดเข้า/ออกจริง)</h3>
      <div class="cr-charts-grid">${chartsHtml}</div>
    </div>
  `;

  body.querySelectorAll('.cr-chart-img-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      openLightbox(
        btn.getAttribute('data-zoom-src') || '',
        btn.getAttribute('data-zoom-title') || '',
        btn.getAttribute('data-zoom-cap') || '',
      );
    });
  });
}

function openLightbox(src, title, caption) {
  const lb = document.getElementById('cr-lightbox');
  const img = document.getElementById('cr-lightbox-img');
  const tEl = document.getElementById('cr-lightbox-title');
  const cEl = document.getElementById('cr-lightbox-caption');
  if (!lb || !img || !src) return;
  img.src = src;
  if (tEl) tEl.textContent = title || 'ภาพกราฟจริง';
  if (cEl) cEl.textContent = caption || '';
  lb.hidden = false;
}

function setupAnalysisDrawer() {
  const collapsed = document.getElementById('cr-analysis-collapsed');
  const panel = document.getElementById('cr-analysis-panel');
  const stage = document.getElementById('cr-stage');
  const shield = document.getElementById('cr-drag-shield');

  const btnExpand = document.getElementById('cr-btn-expand');
  const btnCollapse = document.getElementById('cr-btn-collapse');
  const btnFullW = document.getElementById('cr-btn-full-width');
  const btnFullStage = document.getElementById('cr-btn-full-stage');
  const btnReset = document.getElementById('cr-btn-reset-size');

  const handleTop = document.getElementById('cr-handle-top');
  const handleLeft = document.getElementById('cr-handle-left');
  const handleCorner = document.getElementById('cr-handle-corner');

  const setExpanded = (open) => {
    if (!panel || !collapsed) return;
    panel.hidden = !open;
    collapsed.hidden = open;
  };

  btnExpand?.addEventListener('click', () => setExpanded(true));
  btnCollapse?.addEventListener('click', () => setExpanded(false));

  btnFullW?.addEventListener('click', () => {
    if (!panel || !stage) return;
    panel.style.width = `${stage.clientWidth}px`; // Flush to left sidebar edge
  });

  btnFullStage?.addEventListener('click', () => {
    if (!panel || !stage) return;
    panel.style.width = `${stage.clientWidth}px`;
    panel.style.height = `${stage.clientHeight}px`;
  });

  btnReset?.addEventListener('click', () => {
    if (!panel) return;
    panel.style.width = '58%';
    panel.style.height = '54%';
  });

  function startDrag(mode, ev) {
    if (!panel || !stage) return;
    ev.preventDefault();
    const startX = ev.clientX;
    const startY = ev.clientY;
    const rect = panel.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const startW = rect.width;
    const startH = rect.height;

    if (shield) {
      shield.style.cursor = mode === 'top' ? 'ns-resize' : mode === 'left' ? 'ew-resize' : 'nwse-resize';
      shield.hidden = false;
    }

    const onMove = (mEv) => {
      if (mode === 'left' || mode === 'corner') {
        const dx = startX - mEv.clientX; // Moving mouse left expands width flush toward left panel
        const nextW = Math.max(340, Math.min(stageRect.width, startW + dx));
        panel.style.width = `${Math.round(nextW)}px`;
      }
      if (mode === 'top' || mode === 'corner') {
        const dy = startY - mEv.clientY; // Moving mouse up expands height
        const nextH = Math.max(200, Math.min(stageRect.height, startH + dy));
        panel.style.height = `${Math.round(nextH)}px`;
      }
    };

    const onUp = () => {
      if (shield) shield.hidden = true;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  handleTop?.addEventListener('pointerdown', (e) => startDrag('top', e));
  handleLeft?.addEventListener('pointerdown', (e) => startDrag('left', e));
  handleCorner?.addEventListener('pointerdown', (e) => startDrag('corner', e));

  const lb = document.getElementById('cr-lightbox');
  const lbClose = document.getElementById('cr-lightbox-close');
  lbClose?.addEventListener('click', () => { if (lb) lb.hidden = true; });
  lb?.addEventListener('click', (e) => { if (e.target === lb) lb.hidden = true; });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lb && !lb.hidden) lb.hidden = true;
  });
}

function bindControls() {
  const searchEl = document.getElementById('cr-search');
  const sortByEl = document.getElementById('cr-sort-by');
  const sortDirEl = document.getElementById('cr-sort-dir');

  searchEl?.addEventListener('input', () => {
    state.searchQuery = searchEl.value || '';
    renderReportList();
    renderActiveReport();
  });

  sortByEl?.addEventListener('change', () => {
    state.sortBy = sortByEl.value || 'uploaded';
    renderReportList();
    renderActiveReport();
  });

  sortDirEl?.addEventListener('click', () => {
    state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
    sortDirEl.setAttribute('data-dir', state.sortDir);
    sortDirEl.textContent = state.sortDir === 'desc' ? '↓ มาก➔น้อย' : '↑ น้อย➔มาก';
    renderReportList();
    renderActiveReport();
  });

  setupAnalysisDrawer();
}

async function loadHistory() {
  try {
    const res = await fetch(`data/ctrader_backtest_history.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    state.runs = Array.isArray(payload?.runs) ? payload.runs : [];
  } catch (err) {
    state.runs = [];
    const listEl = document.getElementById('cr-report-list');
    if (listEl) listEl.innerHTML = `<div class="cr-list-empty">โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(err.message)}</div>`;
  }
  renderReportList();
  renderActiveReport();
}

async function initPage() {
  mountShell({
    activePage: 'experiment-lab.html',
    onRetry: () => Promise.all([loadShellTelemetryOnly(), loadHistory()]),
  });
  bindControls();
  await Promise.all([loadShellTelemetryOnly(), loadHistory()]);
}

document.addEventListener('DOMContentLoaded', initPage);
