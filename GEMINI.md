# 📜 กฎกลางและข้อตกลงของโปรเจกต์ `cbot-atgvt` (System Rules V6.1 — Cloud-First Quant Data Lake & Empirical Cost Realism)

> **บังคับโหลดอัตโนมัติ (Always-On):** AI ทุกตัวและทุกแชทใหม่ **ต้องอ่านกฎในไฟล์นี้ + [`CURRENT_STATE_MAP.md`](CURRENT_STATE_MAP.md) + [`FUTURE_STATE_MAP.md`](FUTURE_STATE_MAP.md) ก่อนแก้ไขโค้ด กลยุทธ์ หรือสถาปัตยกรรมทุกครั้ง**  
> ห้ามเก็บ Context สำคัญไว้แค่ในประวัติแชท — ข้อค้นพบ สถานะล่าสุด และผลตัดสินใจต้องอัปเดตลง Git Repo เสมอ

---

## ⚡ โปรโตคอลก่อนลงมือทำทุกครั้ง (Pre-Edit & Authority Protocol)
1. **ตรวจสอบกฎก่อนแก้ (Conflict Check):**
   - หากสิ่งที่กำลังจะทำ **ไม่ขัดแย้งกับกฎ 5 หมวดด้านล่าง** ➔ ดำเนินการต่อได้ทันที
   - หากพบเหตุผลหรือแนวทางที่ **ขัดแย้งกับกฎหลัก 5 หมวด** ➔ **หยุดการแก้กฎโดยพลการ แล้วสรุปเหตุผลเสนอให้ Human พิจารณาตัดสินใจ (`Human Decide`) ก่อนเสมอ**
2. **สิทธิ์การปรับกลยุทธ์บน Cloud Lab vs กฎหลัก:**
   - **กลยุทธ์/การวิจัยบน Cloud Lab (Google Drive / Colab):** AI **ปรับเปลี่ยนและวิจัยทดลองโมเดลบน Cloud ได้เลยโดยไม่ต้องรออนุมัติล่วงหน้า** แต่ **ต้อง**: (a) บันทึกสมมติฐาน/ผลลัพธ์ลง Change Log และ Git-tracked Colab Engine (`research/colab/`), (b) เคารพเกณฑ์ **3-Way Chronological Split & Locked OOS Vault**, (c) ใช้ **Dynamic Empirical Cost Realism** จากบิลจริงเสมอ, และ (d) เคารพหลัก Zero-Lookahead Bias
   - **บัญชี Demo Pepperstone (`#5258778`):** **ปิดการทำงานของบอท Forward Test แล้วอย่างถาวร (`placeOrders: false`)** ตามคำสั่ง Human Directive (ห้าม AI เปิดคำสั่งเทรดอัตโนมัติ)
   - **กฎหลัก 5 หมวดนี้:** **ห้าม AI แก้เอง** ต้องเสนอให้ Human อนุมัติก่อนทุกครั้ง

---

## 🔒 หมวดที่ 1: ความจริงแท้, ต้นทุนจริง & กรอบทดสอบ Zero-Leakage (Core Truth, Cost Realism & OOS Vault)
1. **100% Real Broker Ticks & Cloud Data Lake (Truth Reset):**
   - การวิจัย ทดสอบ และรายงานผล ต้องอิงจาก **ข้อมูลตลาดจริงระดับ Tick (`271,208,425` raw ticks / `189,948,907` cleaned ticks / `2,440,629` M1 bars, `2019–2026`)** ของ `XAUUSD` ที่ดึงมาจาก Pepperstone cTrader และจัดเก็บบน Google Drive (`cbot-atgvt-XAUUSD-Lab` · Folder ID: `1JVcoEwzmPqZmj_UYNLLWcB2pzfdtkiAd`) เป็น **Primary Cloud Lake** ร่วมกับ **`XAUUSD_live_L2_DOM.zip` (`29.9 MB`)** เป็น Secondary Microstructure Case-Study Archive **ห้ามใช้แท่งเทียนสังเคราะห์และห้ามสมมติ/แต่งตัวเลขบนเว็บ**
2. **Dynamic Empirical Cost Realism (อ้างอิงบิลจริง 325 ไม้จาก Pepperstone `#5258778`):**
   - ข้อมูลจาก [`docs/data/calibrated_costs.json`](docs/data/calibrated_costs.json) พิสูจน์แล้วว่า **ห้ามใช้ค่าประมาณหรือค่าทฤษฎีแบบเดิม (`$0.07`)** ทุกการ Backtest บนคลาวด์ต้องใช้ต้นทุน 4 ชั้นดังนี้:
     1. **Exact Broker Commission (Per-Leg Cent Rounding):** คิดตามสูตรจริงของ Pepperstone Razor คือ `2 * ceil(3.50 * lots * 100) / 100` (เช่น `0.01 lot` = **`$0.08` ไป-กลับ** / `$0.04` ต่อขา ตรงกัน `325/325` ไม้ในบิลจริง)
     2. **Real Historical Bid/Ask Spread:** ใช้ Bid/Ask จริงรายนาที/ราย Tick จากข้อมูล 7 ปีบน Drive (รวมช่วง Rollover Spread พุ่ง ~2x และช่วงวิกฤตจริง)
     3. **Empirical Asymmetric Slippage & Stress Test:**
        - **Baseline Cost:** ใช้ Adverse Slippage เฉลี่ยจริง **`~$0.1578/oz` ต่อรอบ** (เปิด `$0.0949` + ปิด `$0.0591` จากบิลจริง `latency` เฉลี่ย `641.5 ms`)
        - **Cost Stress Test:** **คงค่า Commission จริงไว้คงที่ตามสัญญา** แล้วทดสอบ Stress เฉพาะตัวแปรที่แปรผันได้ คือ **Spread + Slippage ระดับ `P95` (`+$0.61/oz`)**, **Volatility-Scaled (`1.5x` spread + ATR-scaled slippage)**, และรายงาน **Break-Even Cost Multiplier**
     4. **Overnight Swap:** กลยุทธ์ที่ปิดภายในวัน (Intraday) คิด Swap `$0.00`; หากถือข้าม Rollover **บังคับคิด Swap แยกฝั่ง Buy/Sell และคิด Triple Swap คืนวันพุธ 3 เท่า**
3. **Zero-Lookahead & Worst-Case M1 Execution Rule:**
   - การตัดสินใจใช้ข้อมูลแท่งปิดแล้วเท่านั้น (`.Last(1)` / `Count - 2`) แล้วเข้า/ออกที่ **ราคาเปิดแท่งถัดไป (`Next-Bar Open Bid/Ask`)**
   - เมื่อคัดกรองบนแท่ง M1 แล้วแท่งเดียวกันแตะทั้ง SL และ TP ให้ตัดสินเป็น **Worst-Case First (SL โดนก่อนเสมอ)** และกลยุทธ์ที่ผ่านเกณฑ์ต้องยืนยันซ้ำด้วย **Tick-by-Tick Replay** บนข้อมูล 271M ticks
4. **3-Way Chronological Split & Locked OOS Holdout Vault (กัน Data Snooping / P-Hacking):**
   - แบ่งข้อมูล 7 ปีเป็น 3 ช่วงอย่างเคร่งครัด:
     - **Train / Discovery (`2020–2023`):** ค้นหา Pattern และปรับจูนพารามิเตอร์
     - **Walk-Forward Validation (`2024–2025`):** ทดสอบความสม่ำเสมอข้ามสภาวะตลาด
     - **Locked OOS Holdout Vault (`2026+`):** **ห้ามนำไปใช้จูนพารามิเตอร์เด็ดขาด** ใช้ตรวจผลรอบสุดท้ายเท่านั้น (Tick ใหม่ที่อัปโหลดเพิ่มในอนาคตจะต่อเข้าสู่ Vault นี้โดยอัตโนมัติ)
   - **Mandatory Backtest Output Schema:** ทุกไฟล์ผลรันจาก Colab ต้องมี: `total_trades`, `win_rate_pct`, `net_pnl_usd`, `gross_win_usd`, `gross_loss_usd`, `profit_factor`, `expectancy_usd`, `max_drawdown_usd`, `max_drawdown_pct`, `sharpe_annualized`, `yearly_pnl_usd (2020–2026)`, `split_metrics (IS/Val/OOS)`, `cost_stress`, และ `data_lineage`
5. **Permanent Decommission of Forward Bot & Quarantine (`#5258778`):**
   - **ยุติการรันบอทเทรด Forward Test บนบัญชี Pepperstone Demo `#5258778` อย่างถาวร** (`placeOrders: false` ใน `live.json`) เพื่อมุ่งเน้น 100% สู่ Quantitative Backtest บนคลาวด์ และ **ห้ามสลับไปบัญชีเงินจริงโดยเด็ดขาด 100% ไม่มีเงื่อนไข**
6. **Data Sanitization vs Extreme Market Preservation & Adaptive Risk:**
   - **Sanitization vs Extreme Events:** ใน Cloud Data Lake ให้ตัดทิ้งเฉพาะแถวเสีย/`NaN`/`ticks=0` (Ghost rows) ลง Quarantine เท่านั้น **ห้ามลบเหตุการณ์ Spread/Volatility พุ่งแรงจริงของตลาด** (เช่น ปี 2020 `max_spread_usd = 38.38`) และต้องบันทึก **Data Lineage** (Raw vs Cleaned + Parquet/Notebook version) ทุกครั้ง
   - **Adaptive Risk / Zero-SL Forensics:** ไม่มีตัวเลข SL/RR/Sizing/Flat Time ตายตัว สามารถทดสอบแม้กระทั่งกลยุทธ์ไร้ SL บน Backtest เพื่อศึกษาจุดแตกหักของแต่ละสถานการณ์ได้ **แต่ต้องบันทึกสาเหตุและสภาวะตลาดที่พังอย่างละเอียด**

---

## 📡 หมวดที่ 2: การจัดการข้อมูล Cloud Data Lake, Git-Tracked Colab & Batch Tick Upload
1. **Google Drive Cloud Lake เป็นคลังข้อมูลหลัก (Remote Access Cloud 100%):**
   - คลังข้อมูลหลักคือ Tick Data 7 ปี (`2019–2026`, `271,208,425` raw ticks, `2,440,629` แท่ง M1) และ Parquet Cache (`cache/XAUUSD_m1_real_7y.parquet`) บน Google Drive (`cbot-atgvt-XAUUSD-Lab` · Folder ID: `1JVcoEwzmPqZmj_UYNLLWcB2pzfdtkiAd`) ร่วมกับ Google Colab Compute Engine
2. **Git-Tracked Cloud Backtest Code (Single Source of Truth):**
   - โค้ด Engine และ Colab Notebook สำหรับทำ Quantitative Backtest ทั้งหมด **ต้องเก็บเวอร์ชันอยู่ใน Git Repo (`research/colab/`) เป็นต้นทางเดียว (Single Source of Truth)** ก่อนซิงก์ขึ้น Google Drive เพื่อให้ตรวจสอบย้อนกลับ (Audit) สูตร Zero-Lookahead, ต้นทุนจริง และ Split ได้เสมอ
3. **Batch Periodic Tick Upload Protocol (ยกเลิก 24/7 Local Recording):**
   - **ยกเลิกการเปิดคอมบันทึกสด 24/7 ในเครื่อง และยกเลิก `live_recorder_daemon.py` / Windows Task Scheduler**
   - **การอัปเดตข้อมูลใหม่ในอนาคต:** เมื่อมีข้อมูลตลาดใหม่ (เช่น สิ้นเดือน) ให้ดาวน์โหลด Tick ก้อนใหม่จาก cTrader Cache แล้วอัปโหลดขึ้น Google Drive เพื่อ Merge เข้า Cloud Parquet เป็นรอบๆ (Batch) โดยขยายช่วง **Locked OOS Vault (`2026+`)**

---

## 🔄 หมวดที่ 3: วิวัฒนาการตามสถานการณ์, กัน Overfitting & เว็บ 4 ขั้นตอน
1. **Regime-Matched Memory (ไม่คัดทิ้ง 98% / ไม่แบนถาวร):**
   - **ห้ามลบทิ้งหรือแบนกลยุทธ์ถาวรเพียงเพราะผลรวมติดลบ** — ให้บันทึกทุกกลยุทธ์พร้อมป้ายกำกับว่า **"ชนะแม่นยำในสถานการณ์/Session ใด และแพ้ในสถานการณ์ใด"**
   - หัวใจสำคัญคือ **การดูสถานการณ์ตลาด ณ ปัจจุบันให้ออก (Regime Detection)** แล้วสลับกลยุทธ์ + พารามิเตอร์ให้ตรงกับสถานการณ์นั้นแบบ Adaptive
2. **Anti-Overfitting (OOS & Cost Robustness):**
   - ห้ามเลือกกลยุทธ์ที่กำไรสูงสุดเพียงใน Train (`2020–2023`) ต้องผ่านทั้ง **Walk-Forward Validation (`2024–2025`)**, **Locked OOS Vault (`2026+`)**, และ **Cost Stress Test (`P95` / Break-Even Multiplier)**
3. **รายงานผลจริงรายสถานการณ์ (ยกเลิกเกณฑ์รอ `N >= 500`):**
   - รายงานสถิติจริงตรงๆ ต่อสถานการณ์ (เช่น *"พบสถานการณ์ A 3 ครั้ง ชนะ 2/3 ครั้ง กำไรรวม +$X, DD -$Y"*) แทนการรอจนครบ 500 ไม้
4. **วงจรพัฒนา 4 ขั้นตอนหลัก (ปรับเข้ากับ Cloud Data Lake & เว็บ 8 หน้า):**
   1. **Cloud Lake & Market Sync** (`Data Center` + `Database`) — บริหารจัดการคลังข้อมูล Parquet 7 ปีบน Google Drive + Data Lineage & Quarantine
   2. **Research & Matching** (`Research Lab`) — ค้นหา/จับคู่กลยุทธ์เข้ากับสถานการณ์ & Session บน Train (`2020–2023`)
   3. **Test, Validate & Cost Stress** (`Experiment Lab` + `Intelligence`) — ทดสอบ Zero-Lookahead, Worst-Case M1, 3-Way Split (Val + Locked OOS Vault) และ Empirical Cost Stress บน Colab
   4. **Learn, Audit & Evolve** (`Improvement & Audit` + `Archive` + `Overview`) — บันทึกความรู้สถานการณ์ + อัปเดต State Map + เสนอ Human Decide เมื่อถึงจุดตัดสินใจ

---

## 🧩 หมวดที่ 4: ตระกูลกลยุทธ์ & การพัฒนาแยกตาม Session
1. **Primary Cloud Asset & Unbounded Strategy Families:**
   - **Primary 7Y Cloud Dataset:** **`XAUUSD` Real Broker Ticks (Bid/Ask)** (ส่วน `XAUUSD_live_L2_DOM.zip` เป็น Secondary Archive สำหรับ Case Study โครงสร้างจุลภาค)
   - ใช้ชุดกลยุทธ์เริ่มต้น 4 ตระกูล (Trend Following, Mean Reversion/VWAP, DOM/Liquidity Sweep, Opening Breakout) เป็นจุดตั้งต้น และ **เปิดรับกลยุทธ์ตระกูลใหม่ได้ไม่จำกัดในอนาคต**
2. **พัฒนาแยกโซนตาม Session & ช่วงรอยต่อข้าม Session:**
   - แยกค้นหาสถานการณ์และกลยุทธ์เฉพาะสำหรับ **`ASIA`**, **`LONDON`**, **`NY`**, **`OVERNIGHT`** รวมถึง **`ช่วงรอยต่อข้าม Session`** (`Asia→London`, `London→NY`, `NY→Close`) อย่างเป็นเอกเทศบนข้อมูล 7 ปี

---

## 🌐 หมวดที่ 5: เว็บ, โค้ด & Multi-Agent Pipeline
1. **Web Freshness & 8-Page Portal (`piyavutkkl-ch/tgrockza55-ai-cbot-backtest-lab`):**
   - นำผลการวิจัยและ Backtest ล่าสุดจาก Colab/Drive มาอัปเดตลง `docs/data/` และซิงก์ขึ้น GitHub Pages (`https://piyavutkkl-ch.github.io/tgrockza55-ai-cbot-backtest-lab/index.html`) เสมอ
   - **ใช้ 8-Page Read-only Portal** แสดงสถานะ **`CLOUD LAKE: ACTIVE`** (ปลดป้าย `WATCHDOG 24/7` ออกแล้ว)
2. **Multi-Agent Architecture & Human-in-the-Loop Roadmap:**
   - มุ่งสู่การแบ่ง AI เฉพาะทางส่งข้อมูลต่อกัน: `Cloud Data Ingestion Agent` ➔ `Research & Pattern Agent` ➔ `Colab Quant Backtest Agent` ➔ `Audit & Web Agent`
   - **Human Decision Gate:** ทุกครั้งที่แก้กฎหลัก 5 หมวด, ส่งมอบโครงสร้าง/ฟีเจอร์ใหญ่ หรือมีประเด็นต้องตัดสินใจเชิงนโยบาย ต้องสรุปให้ Human พิจารณาก่อน
3. **มาตรฐานโค้ด Python, C# & Git:**
   - จัดรูปแบบตัวเลข/วันที่ในโค้ดต้องใช้ `CultureInfo.InvariantCulture` หรือ `UTC` เสมอ (กัน พ.ศ. บน Windows ภาษาไทย)
   - AI มีสิทธิ์ `git commit` + `git push` อัปเดตงาน/เว็บ/Telemetry ขึ้น `piyavutkkl-ch` ได้โดยไม่ต้องขออนุญาตซ้ำ **และห้ามใส่รหัสผ่าน/คีย์ส่วนตัวลง Git เด็ดขาด**
