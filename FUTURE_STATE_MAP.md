# 🚀 FUTURE STATE MAP (`cbot-atgvt` — เป้าหมายสถาปัตยกรรม V6.1 Cloud-First Quant Ecosystem)

> เอกสารนี้คือ **"พิมพ์เขียวเป้าหมายในอนาคต"** เพื่อให้ AI ทุกตัวเห็นภาพเดียวกันว่ากำลังพัฒนาระบบไปทางไหน (อ้างอิงกฎจาก [`GEMINI.md`](GEMINI.md))

---

## 🎯 เป้าหมายสูงสุด (North Star)
สร้างระบบ **Cloud-First 7-Year Quantitative Backtest & Regime-Aware Research Ecosystem สำหรับ `XAUUSD`** บน Google Drive + Google Colab (ปิดบอท Forward Test บน Demo `#5258778` และยกเลิก 24/7 Local Recorder แล้วอย่างถาวร) ที่สามารถ:
1. ใช้ **ข้อมูลจริงระดับ Tick 7 ปี (`2019–2026`, `271,208,425` raw ticks / `189,948,907` cleaned ticks / `2,440,629` M1 bars)** บน Google Drive (`cbot-atgvt-XAUUSD-Lab`) พร้อม `XAUUSD_live_L2_DOM.zip` (`29.9 MB`) สำหรับกรณีศึกษาโครงสร้างจุลภาค
2. จำลองต้นทุนจริงระดับสถาบัน (**Empirical Broker Cost Realism** จากบิลจริง `325` ไม้: คอมมิชชั่นปัดเศษรายขา `$0.08/0.01 lot`, สเปรด Bid/Ask จริง, Asymmetric Slippage + Cost Stress `P95`, และ Overnight/Wednesday 3x Swap)
3. ทดสอบแบบ Zero-Lookahead + **Worst-Case M1 Tie-Break + Tick-by-Tick Replay Confirmation**
4. ป้องกัน P-Hacking ด้วย **3-Way Chronological Split & Locked OOS Holdout Vault** (`2020–2023` Train ➔ `2024–2025` Walk-Forward Validation ➔ `2026+` Locked Vault)
5. จับคู่กลยุทธ์เข้ากับสถานการณ์และ Session 7 โซน (`ASIA`, `LONDON`, `NY`, `OVERNIGHT` และช่วงรอยต่อ) พร้อมนำเสนอผลทั้งหมดบน **8-Page Read-Only Portal**

---

## 🏗️ 4 เสาหลักของระบบเป้าหมาย (V6.1 Cloud Quant Pipeline)

### 1. Cloud Data Lake & Lineage Engine (Google Drive + Batch Sync)
* **Primary Storage:** `cbot-atgvt-XAUUSD-Lab` บน Google Drive (Folder ID: `1JVcoEwzmPqZmj_UYNLLWcB2pzfdtkiAd`)
* **Sanitization vs Extreme Market Preservation:** คัดเฉพาะแถวเสีย/`NaN`/`ticks=0` ลง Quarantine พร้อมคงเหตุการณ์สเปรดพุ่งแรงจริงของตลาดไว้ทดสอบ (เช่น `max_spread_usd = 38.38` ปี 2020) และบันทึก Data Lineage ทุกชุดข้อมูล
* **Batch Periodic Ingestion:** เมื่อมีข้อมูลตลาดใหม่ (เช่น สิ้นเดือน) ค่อยดึง Tick จาก cTrader Cache แล้วอัปโหลดขึ้น Drive เพื่อต่อขยายช่วง `2026+` Locked Vault

### 2. Git-Tracked Colab Quant Backtest Engine (`research/colab/`)
* **Single Source of Truth:** โค้ด Engine (`quant_backtest_engine_v6.py`) และ Notebook (`XAUUSD_7Y_Quant_Backtest_Lab.ipynb`) ถูกควบคุมเวอร์ชันใน Git Repo ก่อนซิงก์ขึ้น Google Drive
* **Institutional Metrics & Stress Reporting:** ทุกรันต้องส่งออก `Net PnL`, `Profit Factor`, `Expectancy/Trade`, `Max Drawdown (USD & %)`, `Sharpe`, `Yearly Breakdown`, `IS vs Val vs OOS`, `Cost Stress (P95 / Vol-Scaled / Break-Even Multiplier)`

### 3. Session-Partitioned Regime & Forensic Memory (7 Zones · No Permanent Ban)
* แยกวิเคราะห์ 7 โซน (`ASIA`, `ASIA_TO_LONDON`, `LONDON`, `LONDON_TO_NY`, `NY`, `NY_TO_CLOSE`, `OVERNIGHT`)
* บันทึกทั้งกลยุทธ์ที่ชนะและจุดแตกหัก (`FORENSIC_ZERO_SL`) ลงใน Regime-Matched Memory เพื่อสลับใช้ตามสถานการณ์ตลาดจริง

### 4. Multi-Agent Pipeline, Web 8-Page Portal & Human Decision Gate
* **4 Cloud Agents:** `Cloud Data Ingestion Agent` ➔ `Research & Pattern Agent` ➔ `Colab Quant Backtest Agent` ➔ `Audit & Web Agent`
* **8-Page Portal (`docs/`):** แสดงสถานะ `CLOUD LAKE: ACTIVE` ซิงก์ผลวิจัยจาก Colab/Drive ขึ้น GitHub Pages (`piyavutkkl-ch/tgrockza55-ai-cbot-backtest-lab`) พร้อมบันทึกมติสำคัญผ่าน [`DECISION_LOG.md`](DECISION_LOG.md)

---

## 🗄️ สถานะระบบที่ปลดประจำการแล้ว (Decommissioned Archive)
* **Demo `#5258778` Forward Test Bot:** ปิดถาวร (`placeOrders: false`) ตามมติ `DEC-V6-001` (28 พ.ย. 2026) — คงโค้ด C# และประวัติ 475 ไม้ไว้เป็น Historical Reference เท่านั้น
* **24/7 Local Live Recorder (`live_recorder_daemon.py` & Task Scheduler):** ยกเลิกถาวร ไม่ต้องเปิดคอมบันทึกสด 24 ชม. อีกต่อไป
