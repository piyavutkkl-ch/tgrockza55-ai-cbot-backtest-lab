# 🗺️ CURRENT STATE MAP (`cbot-atgvt` — อัปเดต 28 พ.ย. 2026: V6 Cloud-First)

> เอกสารนี้คือ **"ภาพความจริง ณ ปัจจุบัน"** ที่บันทึกอยู่ใน Git Repo เพื่อใช้เป็นจุดตั้งต้นเดียวกันของ AI ทุกตัวและ Human (อ้างอิงกฎจาก [`GEMINI.md`](GEMINI.md))

---

## 1. สภาพแวดล้อมและบัญชีปฏิบัติการ (Execution & Automation)
* **GitHub Repository หลัก:** `https://github.com/piyavutkkl-ch/tgrockza55-ai-cbot-backtest-lab` (`origin/main` · `gh` active account = `piyavutkkl-ch`)
* **หน้าเว็บแดชบอร์ด (Live 8-Page Read-Only Portal):** `https://piyavutkkl-ch.github.io/tgrockza55-ai-cbot-backtest-lab/index.html`
  * ใช้ธีมมาตรฐานของ 8-Page Shell + `lightweight-charts` แสดงผลการวิจัยแบบ Read-only
* **บัญชีเทรด Demo (`#5258778`):** **DECOMMISSIONED ถาวร (`placeOrders: false`)** ตามคำสั่ง Human Directive (28 พ.ย. 2026) ยุติการ Forward Test บนบอทสด เพื่อทุ่มเท 100% ให้กับ Cloud Backtest Lab
* **สถาปัตยกรรมคลาวด์ (100% Remote Access Cloud):**
  * **Google Drive Data Lake (`cbot-atgvt-XAUUSD-Lab`):** เก็บ 7-Year Real Broker Ticks (`271,208,425` Ticks, `1.6 GB`), L2 DOM Archive (`29.9 MB`), และ Parquet Cache (`2,440,629` M1 bars)
  * **Compute Engine:** Google Colab (`XAUUSD_7Y_Quant_Backtest_Lab.ipynb`) รัน Zero-Lookahead Backtest และ OOS Validation
* **Background Automation:**
  * **ยกเลิก 24/7 Local Live Recorder แล้ว 100%:** ยุติ `live_recorder_daemon.py` และ Windows Task Scheduler (ไม่ต้องเปิดคอมแช่ทิ้งไว้)
  * **Batch Periodic Upload:** หากมีข้อมูลใหม่ในอนาคต ดาวน์โหลด Tick จาก cTrader หรือ API แล้วอัปโหลดขึ้น Drive เป็นรอบๆ

---

## 2. คลังข้อมูลที่มีอยู่จริง (Data Asset Inventory — V6 Cloud Lake)

| ประเภทข้อมูล | ที่จัดเก็บ | ปริมาณข้อมูลปัจจุบัน (28 พ.ย. 2026) | แหล่ง & สถานะ |
| :--- | :--- | :--- | :--- |
| **7-Year Real Broker Ticks (XAUUSD 2019–2026)** | Google Drive (`cbot-atgvt-XAUUSD-Lab` · ID: `1BUbx2UV6q8VvPVuys6poKwrFNnxoIpbm`) | **271,208,425 Ticks** (2,526 วัน, 1.6 GB) | **100% Real Pepperstone cTrader Ticks** (ดาวน์โหลดและตรวจสอบความครบถ้วน 99.6% ตลอด 7 ปีแล้ว) |
| **7-Year M1 Parquet Cloud Cache** | Google Drive (`cache/XAUUSD_m1_real_7y.parquet` · ID: `1xSo8d8uwA02P4O3h-Akswa38eOyGkEtX`) | **2,440,629 แท่ง M1** (พร้อม Real Spreads เฉลี่ย 0.174 USD/oz) | แปลงจาก Tick แท้ 271M แถวบน Colab พร้อมรัน Zero-Lookahead Backtest |
| **Live L2 DOM 25 ชั้น (Historical Archive)** | Google Drive (`XAUUSD_live_L2_DOM.zip` · ID: `10NfTrjm_24elGsoJqUyC_Vq3xW6WV3EC`) | 29.9 MB (Snapshot L2 DOM, Order Flow CVD & Spreads) | สำรองขึ้นคลาวด์สำหรับศึกษาโครงสร้างจุลภาคย้อนหลัง (ปิดตัวอัดสดในเครื่องแล้ว) |
| **Local Canonical Tick Cache** | `%APPDATA%\Spotware\Cache\...\XAUUSD\t1` | 2,526 files (1.6 GB) เชื่อม Directory Junction สู่ `pepperstone` | แคชต้นทางในเครื่อง (เหลือเฉพาะ XAUUSD ลบเหรียญอื่นเกลี้ยงแล้ว) |

### ตารางเปิด-ปิดตลาดจริงจาก cTrader (`get_symbol_sessions`)
* **XAUUSD (EST UTC-5 / EDT UTC-4):** หน้าหนาวเปิด `23:01 UTC` – ปิด `21:59 UTC` (พักเบรก Rollover 1 ชม. ช่วง `22:00–23:00 UTC` และสเปรดจริงพุ่ง ~2x จาก `0.093` ➔ `0.173` หลัง `21:00 UTC`); หน้าร้อนเร็วขึ้น 1 ชม. (`22:01`–`20:59 UTC`)

---

## 3. สถานะผลงานพอร์ต Demo & โค้ดกลยุทธ์ปัจจุบัน (DECOMMISSIONED)
* **สถานะบอทบน Demo (`#5258778`):** **DECOMMISSIONED อย่างถาวร** (บันทึก `placeOrders: false` ใน `live.json` และ `demo_deployment_state.json` ตามคำสั่ง Human Directive 28 พ.ย. 2026)
* **ประวัติสถิติเดิมสะสม (`docs/data/truth_guard.json` บันทึกความจริงในอดีต):**
  * จำนวนไม้ปิดจริงในอดีต: `N = 475` ไม้ (Net -\$77.85 USD, Profit Factor 0.89)
  * ประวัติการทดลอง: `DOM_ABSORPTION v2` (121 ไม้ Net +\$3.65) vs `REGIME_ADAPTIVE_V5 v3` (259 ไม้ Net -\$48.02)
* **ทิศทางปัจจุบัน:** ไม่มีการรันเปิดออเดอร์บน Demo แล้ว มุ่งเน้น 100% สู่การทำ Backtest 7 ปีบน Google Colab & Parquet Cloud Lake

---

## 4. โครงสร้างระบบเว็บและสคริปต์ (8-Page Portal & Codebase)
* **เว็บ 8 หน้า (`docs/`):**
  1. `index.html` (Overview) 2. `data-center.html` (Data Center) 3. `research-lab.html` (193 Papers + Quant Engines + Foundry + **Tab 5: Trading Condition Library V5 R2**) 4. `experiment-lab.html` (Backtest Comparator) 5. `intelligence.html` (Regime Matrix & Heatmap) 6. `improvement-audit.html` (Audit & Evolution Log) 7. `archive-system.html` (Transcript, Legacy Snapshot, Feedback Studio, Governance) 8. `database.html` (Unified Catalog)
* **Pattern Discovery Engine V5 Round 2 (`research/pattern_discovery/`):** สกัดจาก Tier 1 Live Microstructure + Tier 2 cTrader MTF (`m5/m15/h1/h4`) รวม `1,630` เงื่อนไข (`XAUUSD 565 · BTCUSD 646 · ETHUSD 419`) ผ่าน `VALIDATED_OOS` รวม **`165`** รูปแบบ (`XAU 66 · BTC 93 · ETH 6`) ซิงก์ลง [`trading_condition_library.json`](docs/data/trading_condition_library.json), [`pattern_discovery_state.json`](docs/data/pattern_discovery_state.json), [`TRADING_CONDITION_LIBRARY_REPORT.md`](TRADING_CONDITION_LIBRARY_REPORT.md) และหน้าเว็บ Page 3 `#patterns` แล้ว
* **ชุดตรวจสอบสุขภาพ:** `tools/verify_8page_ui.py` (ผ่าน 100%), `research/pattern_discovery/test_pattern_discovery.py` (8/8 ผ่าน), และ `research/run_institutional_v4_test_suite.py` (รวม Phase 1, Phase 2 & Phase 3 Unit Tests ผ่าน; เหลือ Bug Windows file lock ใน `tearDown` ของ `test_attribution_matrix_feedback.py`)

---

## 5. แผนที่วิวัฒนาการระบบ V5 (Phase 1–4 Completed)
1. **✅ [Phase 1 เสร็จแล้ว]** เชื่อม [`ctrader_mcp_client.py`](research/ctrader_mcp_client.py) + [`hybrid_data_merger.py`](research/hybrid_data_merger.py) พร้อม V5 Data Sanitizer (ตัดแถวผี `ticks=0` / `NaN` อัตโนมัติ และแก้ไข `build_data_center.py` + `live_status_sync.py` แล้ว)
2. **✅ [Phase 2 เสร็จแล้ว]** [`session_regime_forensics.py`](research/session_regime_forensics.py) + [`regime_strategy_matrix.json`](docs/data/regime_strategy_matrix.json) แยกวิเคราะห์ 7 โซน (`ASIA`, `ASIA_TO_LONDON`, `LONDON`, `LONDON_TO_NY`, `NY`, `NY_TO_CLOSE`, `OVERNIGHT`) + ตรวจ OOS (60/40) แบบไม่ล็อกเลขตายตัว + รัน Blowup Forensics (`FORENSIC_ZERO_SL`) บันทึกจุดแตกหักแทนการแบนถาวร
3. **✅ [Phase 3 เสร็จแล้ว]** [`v5_multi_agent_pipeline.py`](research/v5_multi_agent_pipeline.py) + [`demo_deployment_manager.py`](research/demo_deployment_manager.py) + [`DECISION_LOG.md`](DECISION_LOG.md) ขับเคลื่อน 4 Agents ส่งงานต่อกัน พร้อม Deploy `REGIME_ADAPTIVE_V5 v3` บน Demo `#5258778` และ Auto-Rollback Guard กลับ V2 อัตโนมัติ
4. **✅ [Phase 4 เสร็จแล้ว]** เว็บ 8 หน้าโหมด **4 ขั้นตอนหลัก V5** ([`index.html`](docs/index.html) / [`shell.js`](docs/assets/shell.js)), ตาราง **7-Zone Situational Matrix, Zero-SL Blowup Forensics & Non-Banning Memory** บน [`intelligence.html`](docs/intelligence.html), และ **Demo A/B Rollback + Truth Guard V5** บน [`improvement-audit.html`](docs/improvement-audit.html) ซิงก์ครบ 100%
