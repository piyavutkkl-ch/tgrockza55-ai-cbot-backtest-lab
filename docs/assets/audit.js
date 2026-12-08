import { mountShell, updateShellTelemetry, escapeHtml, formatRelativeTime } from './shell.js?v=6.3.0';

const DATA_PATHS = {
  rulesMatrix: 'data/rule_classification_matrix.json',
  auditSummary: 'data/audit_summary.json',
  archiveSummary: 'data/archive_system_summary.json',
  colabBacktest: 'data/xau_7y_colab_backtest.json',
  ctraderHistory: 'data/ctrader_backtest_history.json',
  watchdog: 'data/watchdog_status.json',
  webAlerts: 'data/web_alerts.json',
  liveStatus: 'data/live_status.json',
  overviewSummary: 'data/overview_summary.json',
};

const HUMAN_DECISIONS = [
  { id: 'DEC-V5-001', topic: 'ใช้กฎ System Rules (GEMINI.md) แบ่ง 3-Tier ชัดเจน', status: 'APPROVED', note: 'ห้าม AI แก้กฎหลักโดยพลการ' },
  { id: 'DEC-V6-001', topic: 'Cloud-First 7Y Drive Lake & ปิด Demo Bot #5258778 ถาวร', status: 'APPROVED', note: 'placeOrders: false · ยกเลิก Local Recorder 24/7' },
  { id: 'DEC-V6-002', topic: 'Empirical Broker Costs ($0.08/0.01) + 3-Way Locked OOS Vault', status: 'APPROVED', note: 'Adverse Slippage $0.1578/oz + P95 Stress +$0.61/oz' },
  { id: 'DEC-V6-003', topic: 'ลบหน้า Data Center เก่าและเชื่อม cTrader Native Archive', status: 'APPROVED', note: 'แสดง report.html + events.json จริงจาก cTrader' },
  { id: 'DEC-V6-004', topic: 'ลบหน้า Research Lab', status: 'APPROVED', note: 'ย้ายจุดเข้าดู 7-Zone Matrix ไปหน้า Intelligence' },
  { id: 'DEC-V6-005', topic: 'Minimal 5-Page Portal & รวม Audit + Archive เป็นหน้าเดียว', status: 'APPROVED', note: 'ตัดไฟล์กำพร้าออกและโฟกัส XAUUSD Cloud + cTrader 100%' },
  { id: 'DEC-V6-006', topic: 'Human Override (Rule 1.4): ปรับ XAU_DAILY_EDGE_V2 บน ม.ค.–พ.ย. 2026 เพิ่ม % วันบวก', status: 'OVERRIDE', note: 'ปลดล็อก Vault ชั่วคราวโดยยังคง SL ทุกไม้ (ต้องระบุ Overfit Risk)' },
];

const state = {
  data: {},
  activeTab: 'rules', // 'rules' | 'log' | 'archive'
  logFilter: 'ALL',
  logQuery: '',
  archiveMode: 'legacy', // 'legacy' | 'transcript'
  archiveQuery: '',
  archiveLimit: 40,
};

function fmtInt(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—';
}

async function fetchJson(url) {
  const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return res.json();
}

function renderKpiStrip() {
  const host = document.getElementById('aa-kpi-strip');
  if (!host) return;
  const rm = state.data.rulesMatrix || {};
  const lin = state.data.colabBacktest?.data_lineage || {};
  const counts = state.data.archiveSummary?.counts || {};
  const logs = state.data.auditSummary?.audit_log || [];
  const ctRuns = state.data.ctraderHistory?.runs || [];

  const cards = [
    {
      lbl: 'System Rules Version',
      val: rm.matrix_version || 'V6.1',
      sub: 'Tier 1 Hard Constraints Locked',
    },
    {
      lbl: 'Demo #5258778 Status',
      val: 'DECOMMISSIONED',
      sub: 'placeOrders: false · Cloud Only',
    },
    {
      lbl: 'XAUUSD Cloud Lake',
      val: `${fmtInt(lin.cleaned_bars || 2440629)} M1`,
      sub: `${String(lin.first_bar_utc || '2019').slice(0, 4)}–${String(lin.last_bar_utc || '2026').slice(0, 4)} · Spread events: ${fmtInt(lin.extreme_spread_events_preserved || 15923)}`,
    },
    {
      lbl: 'Audit & Archive Records',
      val: `${fmtInt(ctRuns.length)} cTrader · ${fmtInt(logs.length)} Logs`,
      sub: `Legacy Cycles: ${fmtInt(counts.historical_cycles_archived || 0)} · Transcript: ${fmtInt(counts.transcript_messages || 0)}`,
    },
  ];

  host.innerHTML = cards
    .map(
      (c) => `
      <div class="aa-kpi-card">
        <span class="aa-kpi-lbl">${escapeHtml(c.lbl)}</span>
        <strong class="aa-kpi-val mono">${escapeHtml(c.val)}</strong>
        <span class="aa-kpi-sub">${escapeHtml(c.sub)}</span>
      </div>`
    )
    .join('');
}

function renderRulesTab(host) {
  const rm = state.data.rulesMatrix || {};
  const t1 = rm.tier_1_immutable_hard_constraints || {};
  const t2 = rm.tier_2_adaptive_rules || {};
  const t3 = rm.tier_3_open_research_hypotheses || {};

  const t1Entries = Object.entries(t1.rules || {});
  const t2Entries = Object.entries(t2.parameters || {});
  const t3Families = Array.isArray(t3.active_families) ? t3.active_families : [];

  host.innerHTML = `
    <div>
      <h2 class="aa-section-title">V6.1 Rule Classification Matrix (3-Tier Governance)</h2>
      <div class="aa-grid-3">
        <div class="aa-tier-card">
          <div class="aa-tier-head">
            <strong>Tier 1 · Hard Constraints</strong>
            <span class="aa-pill is-locked">AI OVERRIDE: OFF</span>
          </div>
          <ul class="aa-rule-list">
            ${t1Entries
              .map(
                ([k, v]) =>
                  `<li><strong class="mono">${escapeHtml(k)}</strong>: ${escapeHtml(v?.description || v?.rule || '')}</li>`
              )
              .join('')}
          </ul>
        </div>

        <div class="aa-tier-card">
          <div class="aa-tier-head">
            <strong>Tier 2 · Adaptive Parameters</strong>
            <span class="aa-pill is-adapt">3-WAY OOS GATE</span>
          </div>
          <ul class="aa-rule-list">
            ${t2Entries
              .map(
                ([k, v]) =>
                  `<li><strong class="mono">${escapeHtml(k)}</strong>: ${escapeHtml(v?.rule || v?.description || '')}</li>`
              )
              .join('')}
          </ul>
        </div>

        <div class="aa-tier-card">
          <div class="aa-tier-head">
            <strong>Tier 3 · Open Strategy Families</strong>
            <span class="aa-pill is-open">NO PERMANENT BAN</span>
          </div>
          <div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(t3.policy || '')}</div>
          <ul class="aa-rule-list">
            ${t3Families
              .map(
                (f) =>
                  `<li><strong class="mono">${escapeHtml(f.id)} · ${escapeHtml(f.name)}</strong> (${escapeHtml(f.regime)})</li>`
              )
              .join('')}
          </ul>
        </div>
      </div>
    </div>

    <div>
      <h2 class="aa-section-title">Human Decision Gate (DECISION_LOG.md)</h2>
      <div class="aa-table-wrap">
        <table class="aa-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Decision</th>
              <th>Status</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            ${HUMAN_DECISIONS.map(
              (d) => `
              <tr>
                <td class="mono"><strong>${escapeHtml(d.id)}</strong></td>
                <td>${escapeHtml(d.topic)}</td>
                <td><span class="aa-pill is-open">${escapeHtml(d.status)}</span></td>
                <td>${escapeHtml(d.note)}</td>
              </tr>`
            ).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="aa-privacy-box">
      🔒 <strong>Read-Only Architecture &amp; Privacy:</strong> เว็บพอร์ทัล 5 หน้านี้ทำงานแบบ Static Read-Only อ่านข้อมูลจากไฟล์ JSON ใน <code>docs/data/</code> และผล cTrader Archive ใน <code>docs/reports/</code> เท่านั้น ไม่มีการเชื่อมต่อ Auth, API Key หรือรหัสผ่านส่วนตัว และบัญชี Demo #5258778 ถูกปิดคำสั่งเทรดอัตโนมัติอย่างถาวร
    </div>`;
}

function getFilteredLogs() {
  const logs = Array.isArray(state.data.auditSummary?.audit_log) ? state.data.auditSummary.audit_log : [];
  const q = state.logQuery.trim().toLowerCase();
  return logs.filter((item) => {
    const cat = String(item.category || item.level || '').toUpperCase();
    if (state.logFilter !== 'ALL' && cat !== state.logFilter) return false;
    if (!q) return true;
    const hay = `${item.date || ''} ${item.hms || ''} ${item.source || ''} ${item.symbol || ''} ${item.message || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

function exportAuditCsv(rows) {
  const header = ['date', 'hms', 'level', 'category', 'source', 'symbol', 'message'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [header.join(','), ...rows.map((r) => header.map((h) => esc(r[h])).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cbot_audit_log.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

function renderLogTab(host) {
  const rows = getFilteredLogs();
  host.innerHTML = `
    <div class="aa-toolbar">
      <div class="aa-filter-group">
        ${['ALL', 'EXECUTED', 'BLOCKED']
          .map(
            (f) =>
              `<button type="button" class="aa-chip ${state.logFilter === f ? 'active' : ''}" data-log-filter="${f}">${f}</button>`
          )
          .join('')}
      </div>
      <div class="aa-filter-group">
        <input type="search" id="aa-log-search" class="aa-search" placeholder="ค้นหา symbol / event..." value="${escapeHtml(state.logQuery)}" />
        <button type="button" class="aa-btn" id="aa-btn-csv">Export CSV (${rows.length})</button>
      </div>
    </div>

    <div class="aa-table-wrap">
      <table class="aa-table">
        <thead>
          <tr>
            <th>Time (UTC)</th>
            <th>Level</th>
            <th>Source</th>
            <th>Symbol</th>
            <th>Message</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows.length
              ? rows
                  .map(
                    (r) => `
                  <tr>
                    <td class="mono">${escapeHtml(r.date || '')} ${escapeHtml(r.hms || '')}</td>
                    <td class="mono">${escapeHtml(r.level || r.category || '—')}</td>
                    <td class="mono">${escapeHtml(r.source || '—')}</td>
                    <td class="mono">${escapeHtml(r.symbol || '—')}</td>
                    <td>${escapeHtml(r.message || '—')}</td>
                  </tr>`
                  )
                  .join('')
              : '<tr><td colspan="5" class="aa-empty">ไม่พบรายการที่ตรงเงื่อนไข</td></tr>'
          }
        </tbody>
      </table>
    </div>`;

  host.querySelectorAll('[data-log-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.logFilter = btn.dataset.logFilter || 'ALL';
      renderLogTab(host);
    });
  });

  document.getElementById('aa-log-search')?.addEventListener('input', (e) => {
    state.logQuery = e.target.value;
    renderLogTab(host);
  });

  document.getElementById('aa-btn-csv')?.addEventListener('click', () => exportAuditCsv(rows));
}

function renderArchiveTab(host) {
  const ar = state.data.archiveSummary || {};
  const cycles = ar.legacy_runs?.historical_cycles || [];
  const exps = ar.legacy_runs?.experiments || [];
  const msgs = ar.research_transcript?.messages || [];
  const q = state.archiveQuery.trim().toLowerCase();

  let contentHtml = '';
  if (state.archiveMode === 'legacy') {
    const combined = [
      ...exps.map((e) => ({
        id: e.experiment_id || 'EXP',
        time: String(e.created_at_utc || '').slice(0, 16).replace('T', ' '),
        tag: e.strategy_id || 'EXPERIMENT',
        text: e.hypothesis || e.notes || 'Legacy Experiment Record',
      })),
      ...cycles.map((c) => ({
        id: `CYCLE #${c.cycle_number ?? '?'}`,
        time: String(c.completed_at || c.started_at || ''),
        tag: c.learning?.title || 'CYCLE',
        text: c.learning?.discovery || JSON.stringify(c.learning || {}),
      })),
    ].filter((r) => !q || `${r.id} ${r.tag} ${r.text}`.toLowerCase().includes(q));

    const visible = combined.slice(0, state.archiveLimit);
    contentHtml = `
      <div class="aa-table-wrap">
        <table class="aa-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Time</th>
              <th>Strategy / Title</th>
              <th>Note / Discovery</th>
            </tr>
          </thead>
          <tbody>
            ${
              visible.length
                ? visible
                    .map(
                      (r) => `
                    <tr>
                      <td class="mono"><strong>${escapeHtml(r.id)}</strong></td>
                      <td class="mono">${escapeHtml(r.time)}</td>
                      <td class="mono">${escapeHtml(r.tag)}</td>
                      <td>${escapeHtml(String(r.text).slice(0, 220))}</td>
                    </tr>`
                    )
                    .join('')
                : '<tr><td colspan="4" class="aa-empty">ไม่พบข้อมูลประวัติย้อนหลัง</td></tr>'
            }
          </tbody>
        </table>
      </div>
      ${
        combined.length > visible.length
          ? `<div><button type="button" class="aa-btn" id="aa-btn-more">แสดงเพิ่ม (${visible.length} / ${combined.length})</button></div>`
          : ''
      }`;
  } else {
    const filteredMsgs = msgs.filter((m) => !q || `${m.role} ${m.text}`.toLowerCase().includes(q));
    contentHtml = `
      <div class="aa-transcript-list">
        ${
          filteredMsgs.length
            ? filteredMsgs
                .slice(0, state.archiveLimit)
                .map(
                  (m) => `
                <div class="aa-msg-card">
                  <div class="aa-msg-meta mono">
                    <span>Turn #${fmtInt(m.turn || m.id)} · ${escapeHtml(String(m.role || '').toUpperCase())}</span>
                    <span>${escapeHtml(m.time || '')}</span>
                  </div>
                  <div class="aa-msg-text">${escapeHtml(m.text || '')}</div>
                </div>`
                )
                .join('')
            : '<div class="aa-empty">ไม่พบข้อความ Transcript</div>'
        }
      </div>`;
  }

  host.innerHTML = `
    <div class="aa-toolbar">
      <div class="aa-filter-group">
        <button type="button" class="aa-chip ${state.archiveMode === 'legacy' ? 'active' : ''}" data-ar-mode="legacy">Legacy Runs &amp; Cycles (${cycles.length + exps.length})</button>
        <button type="button" class="aa-chip ${state.archiveMode === 'transcript' ? 'active' : ''}" data-ar-mode="transcript">AI Research Transcript (${msgs.length})</button>
      </div>
      <input type="search" id="aa-ar-search" class="aa-search" placeholder="ค้นหาประวัติหรือ Transcript..." value="${escapeHtml(state.archiveQuery)}" />
    </div>
    ${contentHtml}`;

  host.querySelectorAll('[data-ar-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.archiveMode = btn.dataset.arMode || 'legacy';
      state.archiveLimit = 40;
      renderArchiveTab(host);
    });
  });

  document.getElementById('aa-ar-search')?.addEventListener('input', (e) => {
    state.archiveQuery = e.target.value;
    renderArchiveTab(host);
  });

  document.getElementById('aa-btn-more')?.addEventListener('click', () => {
    state.archiveLimit += 60;
    renderArchiveTab(host);
  });
}

function renderActiveTab() {
  const host = document.getElementById('aa-panel-body');
  if (!host) return;
  if (state.activeTab === 'rules') renderRulesTab(host);
  else if (state.activeTab === 'log') renderLogTab(host);
  else renderArchiveTab(host);
}

function bindEvents() {
  document.getElementById('aa-btn-refresh')?.addEventListener('click', loadAllData);
  document.getElementById('aa-tabs')?.querySelectorAll('.aa-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab || 'rules';
      document.getElementById('aa-tabs').querySelectorAll('.aa-tab').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderActiveTab();
    });
  });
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
  state.data = data;

  updateShellTelemetry({
    watchdog: data.watchdog || null,
    webAlerts: data.webAlerts || null,
    liveStatus: data.liveStatus || null,
    overviewSummary: data.overviewSummary || null,
    failedSources,
  });

  const snapIso = data.rulesMatrix?.updated_at_utc || data.auditSummary?.generated_at_utc || data.archiveSummary?.generated_at_utc;
  const noteEl = document.getElementById('aa-sync-note');
  if (noteEl) {
    noteEl.textContent = snapIso ? `Sync: ${formatRelativeTime(snapIso).short} (${snapIso.slice(0, 16).replace('T', ' ')} UTC)` : 'Sync: Active';
  }

  renderKpiStrip();
  renderActiveTab();
}

document.addEventListener('DOMContentLoaded', async () => {
  mountShell({ activePage: 'improvement-audit.html', onRetry: loadAllData });
  bindEvents();
  await loadAllData();
});
