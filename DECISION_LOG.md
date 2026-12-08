# 🧭 DECISION LOG & HUMAN DECISION GATE (`cbot-atgvt` V6.1)

> เอกสารนี้จัดทำและอัปเดตโดย **Audit & Web Agent** 
> ตามกฎกลาง [`GEMINI.md`](GEMINI.md) เพื่อบันทึกการตัดสินใจสถาปัตยกรรม, มติ **Human Decide**, และประวัติการเปลี่ยนผ่านสู่ Cloud-First Quant Lab (`#5258778` Decommissioned)

---

## 1. Human-in-the-Loop Decision Gate (รายการรอ/สรุปให้ Human พิจารณา)

| ID | หัวข้อ / จุดตัดสินใจ | สถานะ | เหตุผล & Trade-Off (ตัวเลขจริง) | คำสั่ง Human / ทางเลือก |
| :--- | :--- | :--- | :--- | :--- |
| **DEC-V5-001** | ใช้กฎกลาง System Rules V5 (`GEMINI.md`) แทน V4 | ✅ APPROVED | ปลดล็อก Demo Sanitizer, ยกเลิกรอ N>=500, เพิ่ม 7-Zone & Zero-SL Forensics | ใช้งานแล้ว (ห้าม AI แก้กฎ 5 หมวดโดยพลการ) |
| **DEC-V5-002** | Phase 3 Autonomous Upgrade บน Demo `#5258778`: `DOM_ABSORPTION v2` ➔ `REGIME_ADAPTIVE_V5 v3` | 🟢 DEPLOYED (AUTO-ROLLBACK ARMED) | ผล Phase 2 OOS ผ่าน `52/91` ช่อง across XAU/BTC/ETH และแก้จุดตาย Spread Spike ช่วง Transition (`475` Forensic cases) | AI ทดสอบเดินหน้าอัตโนมัติบน Demo และจะ **Rollback กลับ V2 ทันที** หาก Expectancy/PF ต่ำกว่า Baseline หลังครบ N>=8 ไม้ (หรือแพ้หนัก >= -12 USD) |
| **DEC-V5-003** | ก้าวเข้าสู่ **Phase 4** (ปรับเว็บ 8 หน้าเป็น 4 ขั้นตอนหลัก & แสดงตาราง 7-Zone Situational Transparency เต็มรูปแบบ) | ✅ COMPLETED | อัปเกรด Shell 7-Zone Header, Overview 4-Stage Loop, Intelligence 7-Zone & Zero-SL Forensics, และ Audit Demo A/B + Truth Guard V5 เรียบร้อย | ใช้งานแล้ว (พร้อมรันเก็บผลเทียบ V3 vs V2 บน Demo `#5258778`) |
| **DEC-V6-001** | Transition สู่ 100% Cloud-First Data Lake (Google Drive 7Y) & Decommission Demo Forward Bot | ✅ APPROVED (HUMAN DIRECTIVE) | 1. ยกเลิก 24/7 Local Recording และ Watchdog ไม่ต้องเปิดคอมแช่ทิ้งไว้<br/>2. ใช้ Real Broker Ticks 7 ปี (2019–2026) 271M ticks บน Google Drive + Colab เป็น Cloud Lake หลัก<br/>3. ยุติ Forward Test Bot บน Demo #5258778 (`placeOrders=false`) มุ่งเน้น Cloud Quant Backtest 100% | อนุมัติโดย Human Directive (28 พ.ย. 2026) ปรับใช้กฎ System Rules V6 ทันที |
| **DEC-V6-002** | อัปเกรด System Rules V6.1: Empirical Broker Cost Realism, 3-Way Locked Vault, Worst-Case M1, Git-Tracked Colab Engine & Web V6 Alignment | ✅ APPROVED (HUMAN DIRECTIVE) | 1. ใช้ค่าคอมมิชชั่นจริงจากบิลเทรด `trades.csv` (325/325 ไม้ = `$0.08/0.01 lot` ด้วยสูตรปัดเศษรายขา `2*ceil(3.50*lots*100)/100`) แทน `$0.07` ที่เคย Hardcode<br/>2. บังคับ Asymmetric Empirical Slippage (`+$0.1578/oz` Baseline, `+$0.61/oz` P95 Stress) + Overnight/Wed 3x Swap<br/>3. บังคับ 3-Way Split (`2020–2023` Train / `2024–2025` Val / `2026+` Locked OOS Vault), Worst-Case M1 tie-break, Extreme Event Preservation, Git-tracked `research/colab/`, และแก้บั๊ก Top Bar เว็บ 8 หน้า | อนุมัติโดย Human ("เริ่มเลย" · 6 ธ.ค. 2026) |
| **DEC-V6-003** | ลบหน้า `data-center.html` (`dc_*.json` / Paper Replay DOM เก่า) และเชื่อม cTrader Native Archive (`reports/`) บนเว็บ 7 หน้า | ✅ APPROVED (HUMAN DIRECTIVE) | ลบหน้า Data Center ที่ยังอ้างอิงชุดข้อมูล L2 DOM เก่า (`2026-11-09` + BTC/ETH/GOLD-PERP) ออกถาวร ปรับ Navigation เป็น 7-Page Hub พร้อมปุ่มเปิด `report.html` ดั้งเดิมจาก cTrader | อนุมัติโดย Human ("ลบ เอาออกเลย" · 7 ธ.ค. 2026) |
| **DEC-V6-004** | ลบหน้า `research-lab.html` และปรับ Navigation เป็น 6-Page Portal | ✅ APPROVED (HUMAN DIRECTIVE) | ลบ `docs/research-lab.html`, `docs/assets/research-lab.*`, `docs/data/research_lab_summary.json`, และ `tools/build_research_lab.py` / `tools/research_lab/` ออกทั้งหมด ปรับ `shell.js` เป็น 6-Page Hub และเชื่อมทางลัดไปยัง `intelligence.html#sectionV5Situational` | อนุมัติโดย Human ("ลบหน้า research lab ออก" · 7 ธ.ค. 2026) |
| **DEC-V6-005** | Minimal 5-Page XAUUSD Portal: รวม Audit + Archive เป็นหน้าเดียว, ปรับ Overview ใหม่, และลบ Orphan Assets | ✅ APPROVED (HUMAN DIRECTIVE) | ลบ `archive-system.html`, `pattern-library-tab.js`, `lightweight-charts.standalone.production.js` ปรับ Overview (`index.html`/`overview.js`) ให้แสดงเฉพาะ Latest cTrader XAUUSD + 7Y Cloud Lake และรวม Audit + Legacy + Transcript เข้าหน้า `improvement-audit.html` แบบ Minimal 3 แท็บ | อนุมัติโดย Human ("ทำ 1 2 3 ได้เลย และรวมหน้า Audit กับ Archive และทำให้ คลีน minimal มากที่สุด" · 7 ธ.ค. 2026) |

| **DEC-V6-006** | ปลดล็อกกฎ Rule 1.4 ชั่วคราว (Human Override): ปรับกลยุทธ์ `XAU_DAILY_EDGE_V2` บน ม.ค.–พ.ย. 2026 เพื่อเพิ่ม % วันบวกสูงสุด (ยังคง SL ทุกไม้) | ⚠️ HUMAN OVERRIDE | Human อนุมัติปลดล็อก Locked OOS Vault (`2026+`) ชั่วคราวเพื่อพัฒนา `XAU_DAILY_EDGE_V2` บน Tick จริง ม.ค.–พ.ย. 2026 โดยยังคงบังคับ SL คุมความเสี่ยงทุกไม้ (ไม่ใช้ Martingale/Zero-SL) และระบุคำเตือน Overfit Risk ชัดเจน | อนุมัติโดย Human (เลือก Human Override · 8 ธ.ค. 2026) |

---

## 2. Parallel Demo A/B Comparison (`#5258778` Live Forward)

* **Updated (UTC):** `2026-11-28T12:10:00.000000+00:00`
* **Active C# Strategy on Demo `#5258778`:** `DECOMMISSIONED` (Version `0`) · **Last Action:** `DECOMMISSION_DEMO_BOT`
* **Demo Status:** `PERMANENTLY_DECOMMISSIONED_BY_HUMAN_DIRECTIVE` (`placeOrders: false`)
* **A/B Verdict:** `DECOMMISSIONED` — Forward testing suspended in favor of 100% Cloud-First 7-Year Backtest Lab.
* **Cumulative Demo Account (`truth_guard.json`):** Balance `$22.15 USD` · Closed `N=475` · Net `-77.85 USD` · PF `0.89`

| Model Variant | Status on Demo `#5258778` | Closed Trades | Win Rate | Profit Factor | Expectancy / Trade | Net PnL (USD) | Max DD (USD) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Baseline: `DOM_ABSORPTION v2`** | Rollback Snapshot Saved | 121 | 39.7% | 1.03 | +0.0302 | +3.65 | 31.66 |
| **Challenger: `REGIME_ADAPTIVE_V5 v3`** | Active Forward Candidate | 259 | 45.9% | 0.88 | -0.1854 | -48.02 | 132.07 |

---

## 3. Demo Deployment & Rollback History Log

| Timestamp (UTC) | Action | From ➔ To | Rationale / Hypothesis |
| :--- | :--- | :--- | :--- |
| `2026-11-16T16:38:36` | `DEPLOY_V3_ON_DEMO` | `DOM_ABSORPTION v2` ➔ `REGIME_ADAPTIVE_V5 v3` | Phase 2 OOS Matrix proved 7-zone Regime/ATR/Zone-End adaptation reduces rollover & transition losses vs static DOM_ABSORPTION V2. |
| `2026-11-16T18:50:30` | `AUTO_ROLLBACK_TO_V2` | `REGIME_ADAPTIVE_V5 v3` ➔ `DOM_ABSORPTION v2` | REGIME_ADAPTIVE_V5 underperformed DOM_ABSORPTION over 10 Demo trades (Exp -0.605 vs +0.043, PF 0.53 vs 1.04) -> Auto-Rollback to V2. |
| `2026-11-28T12:10:00` | `DECOMMISSION_DEMO_BOT` | `DOM_ABSORPTION v2` ➔ `DECOMMISSIONED` | Human Directive: Shut down Demo forward bot permanently (`placeOrders=false`); transition 100% to Cloud-First 7-Year Research. |
