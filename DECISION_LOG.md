# 🧭 DECISION LOG & HUMAN DECISION GATE (`cbot-atgvt` V5)

> เอกสารนี้จัดทำและอัปเดตอัตโนมัติโดย **Agent 4 (`Audit, Demo Deploy & Reporter Agent`)** 
> ตามกฎกลาง [`GEMINI.md`](GEMINI.md) เพื่อบันทึกประวัติการปรับกลยุทธ์บน Demo (`#5258778`), เกณฑ์ A/B Rollback อัตโนมัติ, และประเด็นที่รอ **Human Decide**

---

## 1. Human-in-the-Loop Decision Gate (รายการรอ/สรุปให้ Human พิจารณา)

| ID | หัวข้อ / จุดตัดสินใจ | สถานะ | เหตุผล & Trade-Off (ตัวเลขจริง) | คำสั่ง Human / ทางเลือก |
| :--- | :--- | :--- | :--- | :--- |
| **DEC-V5-001** | ใช้กฎกลาง System Rules V5 (`GEMINI.md`) แทน V4 | ✅ APPROVED | ปลดล็อก Demo Sanitizer, ยกเลิกรอ N>=500, เพิ่ม 7-Zone & Zero-SL Forensics | ใช้งานแล้ว (ห้าม AI แก้กฎ 5 หมวดโดยพลการ) |
| **DEC-V5-002** | Phase 3 Autonomous Upgrade บน Demo `#5258778`: `DOM_ABSORPTION v2` ➔ `REGIME_ADAPTIVE_V5 v3` | 🟢 DEPLOYED (AUTO-ROLLBACK ARMED) | ผล Phase 2 OOS ผ่าน `52/91` ช่อง across XAU/BTC/ETH และแก้จุดตาย Spread Spike ช่วง Transition (`475` Forensic cases) | AI ทดสอบเดินหน้าอัตโนมัติบน Demo และจะ **Rollback กลับ V2 ทันที** หาก Expectancy/PF ต่ำกว่า Baseline หลังครบ N>=8 ไม้ (หรือแพ้หนัก >= -12 USD) |
| **DEC-V5-003** | ก้าวเข้าสู่ **Phase 4** (ปรับเว็บ 8 หน้าเป็น 4 ขั้นตอนหลัก & แสดงตาราง 7-Zone Situational Transparency เต็มรูปแบบ) | ✅ COMPLETED | อัปเกรด Shell 7-Zone Header, Overview 4-Stage Loop, Intelligence 7-Zone & Zero-SL Forensics, และ Audit Demo A/B + Truth Guard V5 เรียบร้อย | ใช้งานแล้ว (พร้อมรันเก็บผลเทียบ V3 vs V2 บน Demo `#5258778`) |
| **DEC-V6-001** | Transition สู่ 100% Cloud-First Data Lake (Google Drive 7Y) & Decommission Demo Forward Bot | ✅ APPROVED (HUMAN DIRECTIVE) | 1. ยกเลิก 24/7 Local Recording และ Watchdog ไม่ต้องเปิดคอมแช่ทิ้งไว้<br/>2. ใช้ Real Broker Ticks 7 ปี (2019–2026) 271M ticks บน Google Drive + Colab เป็น Cloud Lake หลัก<br/>3. ยุติ Forward Test Bot บน Demo #5258778 (`placeOrders=false`) มุ่งเน้น Cloud Quant Backtest 100% | อนุมัติโดย Human Directive (28 พ.ย. 2026) ปรับใช้กฎ System Rules V6 ทันที |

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
