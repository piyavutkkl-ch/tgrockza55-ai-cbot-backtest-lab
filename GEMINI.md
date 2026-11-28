# 📜 กฎกลางและข้อตกลงของโปรเจกต์ `cbot-atgvt` (System Rules V6 — Cloud-First Data Lake & Zero-Leakage Quant Governance)

> **บังคับโหลดอัตโนมัติ (Always-On):** AI ทุกตัวและทุกแชทใหม่ **ต้องอ่านกฎในไฟล์นี้ + [`CURRENT_STATE_MAP.md`](CURRENT_STATE_MAP.md) + [`FUTURE_STATE_MAP.md`](FUTURE_STATE_MAP.md) ก่อนแก้ไขโค้ด กลยุทธ์ หรือสถาปัตยกรรมทุกครั้ง**  
> ห้ามเก็บ Context สำคัญไว้แค่ในประวัติแชท — ข้อค้นพบ สถานะล่าสุด และผลตัดสินใจต้องอัปเดตลง Git Repo เสมอ

---

## ⚡ โปรโตคอลก่อนลงมือทำทุกครั้ง (Pre-Edit & Authority Protocol)
1. **ตรวจสอบกฎก่อนแก้ (Conflict Check):**
   - หากสิ่งที่กำลังจะทำ **ไม่ขัดแย้งกับกฎ 5 หมวดด้านล่าง** ➔ ดำเนินการต่อได้ทันที
   - หากพบเหตุผลหรือแนวทางที่ **ขัดแย้งกับกฎหลัก 5 หมวด** ➔ **หยุดการแก้กฎโดยพลการ แล้วสรุปเหตุผลเสนอให้ Human พิจารณาตัดสินใจ (`Human Decide`) ก่อนเสมอ**
2. **สิทธิ์การปรับกลยุทธ์บน Cloud Lab vs กฎหลัก:**
   - **กลยุทธ์/การวิจัยบน Cloud Lab (Google Drive / Colab):** AI **ปรับเปลี่ยนและวิจัยทดลองโมเดลบน Cloud ได้เลยโดยไม่ต้องรออนุมัติล่วงหน้า** แต่ **ต้อง**: (a) บันทึกสมมติฐาน/ผลลัพธ์ลง Change Log และ Colab Notebook, (b) ทดสอบบน Out-of-Sample (Unseen Data) เสมอ, และ (c) เคารพหลัก Zero-Lookahead Bias
   - **บัญชี Demo Pepperstone (`#5258778`):** **ปิดการทำงานของบอท Forward Test แล้วอย่างถาวร (`placeOrders: false`)** ตามคำสั่ง Human Directive (ห้าม AI เปิดคำสั่งเทรดอัตโนมัติ)
   - **กฎหลัก 5 หมวดนี้:** **ห้าม AI แก้เอง** ต้องเสนอให้ Human อนุมัติก่อนทุกครั้ง

---

## 🔒 หมวดที่ 1: ความจริงแท้, ความปลอดภัย & สภาพแวดล้อม (Core Truth & Environment)
1. **100% Real Broker Ticks & Cloud Data Lake (Truth Reset):**
   - การวิจัย ทดสอบ และรายงานผล ต้องอิงจาก **ข้อมูลตลาดจริงระดับ Tick (Real Tick Data) และ Real Spreads 7 ปี (2019–2026)** ที่ดึงมาจาก Pepperstone cTrader และจัดเก็บบน Google Drive (Parquet / Tick Lake) ร่วมกับข้อมูลโครงสร้างจุลภาคที่บันทึกไว้ **ห้ามใช้แท่งเทียนสังเคราะห์และห้ามสมมติ/แต่งตัวเลขบนเว็บ**
2. **Zero Lookahead & Zero Data Leakage:**
   - ห้ามใช้ข้อมูลอนาคตในการตัดสินใจ (`.Last(1)` / `Count - 2` ของแท่งปิดแล้วเท่านั้น) และต้องแยกช่วง Train กับ **Out-of-Sample (Unseen)** ชัดเจน
3. **Permanent Decommission of Forward Bot & Quarantine (`#5258778`):**
   - **ยุติการรันบอทเทรด Forward Test บนบัญชี Pepperstone Demo `#5258778` อย่างถาวร** (ตั้งค่า `placeOrders: false` ใน `live.json`) เพื่อมุ่งเน้น 100% สู่การวิจัยย้อนหลัง (Historical Zero-Lookahead Backtest) และ **ห้ามสลับไปบัญชีเงินจริงโดยเด็ดขาด 100% ไม่มีเงื่อนไข**
4. **Adaptive Risk, SL, Daily Flat & Session Flexibility:**
   - **ไม่มีตัวเลขตายตัว** สำหรับระยะ SL, RR, % ความเสี่ยงต่อไม้, เพดานขาดทุน/วัน หรือเวลา Daily Flat — ให้ AI ค้นหาค่าเหมาะสมแยกตาม **กลยุทธ์, สถานการณ์, และตารางตลาดจริงของแต่ละสินทรัพย์** (เช่น XAUUSD ปิดตลาดก่อนเบรกหนาว `21:59 UTC` / ร้อน `20:59 UTC` และสเปรดพุ่ง ~2 เท่าช่วง `21:00 UTC` จึงไม่ปิดที่ `23:50 UTC`)
   - **ตอนวิจัยย้อนหลัง (Backtest):** เปิดอิสระให้ทดสอบแม้กระทั่งกลยุทธ์ที่ **ไม่มี SL หรือปล่อยพอร์ตจำลองแตก** เพื่อศึกษาจุดแตกหักของแต่ละสถานการณ์ **แต่ต้องบันทึกสาเหตุอย่างละเอียดว่าพังเพราะสถานการณ์ใด และควรแก้ด้วยกลยุทธ์ไหน**
5. **Data Sanitization ใน Cloud Data Lake:**
   - ในการประมวลผลข้อมูล หากเจอข้อมูลเสีย/`NaN`/ช่วงขาดหาย **ให้ตัดเฉพาะจุดที่เสียทิ้งและบันทึกกักกัน (Quarantine) ไว้ แล้วเอาเฉพาะข้อมูลที่สมบูรณ์ครบถ้วนมารันโมเดล**

---

## 📡 หมวดที่ 2: การจัดการข้อมูล Cloud Data Lake & Batch Tick Upload (Smart Cloud Ingestion)
1. **Google Drive Cloud Lake เป็นคลังข้อมูลหลัก (Remote Access Cloud 100%):**
   - คลังข้อมูลหลักสำหรับวิจัยย้อนหลังคือ Tick Data 7 ปี (`2019–2026`, `271,208,425` Ticks, `2,440,629` แท่ง M1) และ Parquet บน Google Drive (`cbot-atgvt-XAUUSD-Lab` · Folder ID: `1JVcoEwzmPqZmj_UYNLLWcB2pzfdtkiAd`) ร่วมกับ Google Colab Compute Engine
2. **Batch Periodic Tick Upload Protocol (ยกเลิก 24/7 Local Recording):**
   - **ยกเลิกการเปิดคอมบันทึกสด 24/7 ในเครื่อง และยกเลิก `live_recorder_daemon.py` / Windows Task Scheduler**
   - **กระบวนการอัปเดตข้อมูลใหม่ในอนาคต:** เมื่อมีข้อมูลตลาดใหม่ (เช่น ทุกสิ้นเดือนหรือตามต้องการ) ให้ดาวน์โหลด Tick จาก cTrader Cache หรือ API แล้วแพ็กอัปโหลดขึ้น Google Drive เพื่อ Merge เข้า Cloud Parquet เป็นรอบๆ (Batch) โดยไม่ต้องเปิดคอมแช่ทิ้งไว้

---

## 🔄 หมวดที่ 3: วิวัฒนาการตามสถานการณ์, กัน Overfitting & เว็บ 4 ขั้นตอน
1. **Regime-Matched Memory (ไม่คัดทิ้ง 98% / ไม่แบนถาวร):**
   - **ห้ามลบทิ้งหรือแบนกลยุทธ์ถาวรเพียงเพราะผลรวมติดลบ** — ให้บันทึกทุกกลยุทธ์พร้อมป้ายกำกับว่า **"ชนะแม่นยำในสถานการณ์/Session ใด และแพ้ในสถานการณ์ใด"**
   - หัวใจสำคัญคือ **การดูสถานการณ์ตลาด ณ ปัจจุบันให้ออก (Regime Detection)** แล้วสลับกลยุทธ์ + พารามิเตอร์ให้ตรงกับสถานการณ์นั้นแบบ Adaptive
2. **Anti-Overfitting (OOS Robustness):**
   - ห้ามเลือกกลยุทธ์ที่แค่วัดผล In-Sample กำไรสูงสุด ต้องผ่านการทดสอบความทนทานบน **Out-of-Sample (Unseen Data)** ของสถานการณ์นั้นบนประวัติการณ์ 7 ปีด้วย
3. **รายงานผลจริงรายสถานการณ์ (ยกเลิกเกณฑ์รอ `N >= 500`):**
   - รายงานสถิติจริงตรงๆ ต่อสถานการณ์ (เช่น *"พบสถานการณ์ A 3 ครั้ง ชนะ 2/3 ครั้ง กำไรรวม +$X, DD -$Y"*) แทนการรอจนครบ 500 ไม้
4. **วงจรพัฒนา 4 ขั้นตอนหลัก (ปรับเข้ากับ Cloud Data Lake & เว็บ 8 หน้า):**
   1. **Cloud Lake & Market Sync** (`Data Center` + `Database`) — บริหารจัดการคลังข้อมูล Parquet 7 ปีบน Google Drive + ตัดแถวเสีย
   2. **Research & Matching** (`Research Lab`) — ค้นหา/จับคู่กลยุทธ์เข้ากับสถานการณ์ & Session บนข้อมูล 7 ปี
   3. **Test, Validate & Anti-Overfit** (`Experiment Lab` + `Intelligence`) — ทดสอบ Zero-Lookahead OOS บน Colab Cloud Engine
   4. **Learn, Audit & Evolve** (`Improvement & Audit` + `Archive` + `Overview`) — บันทึกความรู้สถานการณ์ + อัปเดต State Map + เสนอ Human Decide เมื่อถึงจุดตัดสินใจ

---

## 🧩 หมวดที่ 4: ตระกูลกลยุทธ์ & การพัฒนาแยกตาม Session
1. **ไม่จำกัดอยู่แค่ "4 เสาหลัก":**
   - ใช้ชุดกลยุทธ์เริ่มต้น 4 ตระกูล (Trend Following, Mean Reversion/VWAP, DOM/Liquidity Sweep, Opening Breakout) เป็นจุดตั้งต้น และ **เปิดรับกลยุทธ์ตระกูลใหม่ได้ไม่จำกัดในอนาคต**
2. **พัฒนาแยกโซนตาม Session & ช่วงรอยต่อข้าม Session:**
   - แยกค้นหาสถานการณ์และกลยุทธ์เฉพาะสำหรับ **`ASIA`**, **`LONDON`**, **`NY`**, **`OVERNIGHT`** รวมถึง **`ช่วงรอยต่อข้าม Session`** (`Asia→London`, `London→NY`, `NY→Close`) อย่างเป็นเอกเทศบนข้อมูล 7 ปี

---

## 🌐 หมวดที่ 5: เว็บ, โค้ด cBot, Multi-Agent Pipeline & Git Workflow
1. **Web Freshness & 8-Page Portal (`piyavutkkl-ch/tgrockza55-ai-cbot-backtest-lab`):**
   - นำผลการวิจัยและ Backtest ล่าสุดจาก Colab/Drive มาอัปเดตลง `docs/data/` และซิงก์ขึ้น GitHub Pages (`https://piyavutkkl-ch.github.io/tgrockza55-ai-cbot-backtest-lab/index.html`) เสมอ
   - **ใช้ 8-Page Read-only Portal** นำเสนอผลการวิจัยแบบ Interactive
2. **Multi-Agent Architecture & Human-in-the-Loop Roadmap:**
   - มุ่งสู่การแบ่ง AI เฉพาะทางส่งข้อมูลต่อกัน: `Cloud Data Ingestion Agent` ➔ `Research & Pattern Agent` ➔ `Colab Quant Backtest Agent` ➔ `Audit & Web Agent`
   - **Human Decision Gate:** ทุกครั้งที่แก้กฎหลัก 5 หมวด, ส่งมอบโครงสร้าง/ฟีเจอร์ใหญ่ หรือมีประเด็นต้องตัดสินใจเชิงนโยบาย ต้องสรุปให้ Human พิจารณาก่อน
3. **มาตรฐานโค้ด C# cBot, Python & Git:**
   - จัดรูปแบบตัวเลข/วันที่ในโค้ดต้องใช้ `CultureInfo.InvariantCulture` หรือ `UTC` เสมอ (กัน พ.ศ. บน Windows ภาษาไทย)
   - AI มีสิทธิ์ `git commit` + `git push` อัปเดตงาน/เว็บ/Telemetry ขึ้น `piyavutkkl-ch` ได้โดยไม่ต้องขออนุญาตซ้ำ **และห้ามใส่รหัสผ่าน/คีย์ส่วนตัวลง Git เด็ดขาด**
