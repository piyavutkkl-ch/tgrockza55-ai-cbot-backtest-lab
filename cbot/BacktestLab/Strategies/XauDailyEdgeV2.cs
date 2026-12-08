// XAU_DAILY_EDGE_V2: High-Consistency ASIA Volatility Breakout + EMA200 Macro Filter + Daily Profit Target Lock
// Built under DEC-V6-006 (Human Override): optimizes % Green Days & Monthly Consistency on Jan-Nov 2026 real ticks
// while enforcing mandatory ATR Stop Loss on every single trade (no Martingale, no Zero-SL).

using System;
using System.Globalization;
using cAlgo.API;
using cAlgo.API.Indicators;

namespace cAlgo.Robots
{
    public class XauDailyEdgeV2 : StrategyBase
    {
        public override string Code => "XAU_DAILY_EDGE_V2";
        public override int Version => 1;
        public override string Name => "XAUUSD ASIA High-Consistency Breakout + Daily Profit Lock (V2)";
        public override string Theory =>
            "ต่อยอดจากผลพิสูจน์ 11 เดือนของ V1 ที่พบว่า Edge หลักอยู่ที่ช่วง ASIA (+$870.13) ขณะที่ LONDON/NY ขาดทุนหนัก: " +
            "คัดกรองเฉพาะชั่วโมง ASIA (00:00–07:00 UTC) + เทรนด์หลัก EMA(200) + Daily Profit Target Lock (${DailyProfitLock}/วัน) " +
            "และ Breakeven 1.5R เพื่อเพิ่มสัดส่วนวันที่ปิดบวกและรักษาผลกำไรสม่ำเสมอรายเดือน (DEC-V6-006)";

        public override string[] ParamNames => new[] { "Lookback", "SlAtrMult", "RewardRisk", "DailyProfitLock" };
        public override string[] EntryRules => new[]
        {
            "1. Session & Macro Window: เทรดเฉพาะช่วง ASIA (00:00–07:00 UTC) วันจันทร์–ศุกร์ และปิดสถานะก่อนเวลา 07:00 UTC",
            "2. Daily Profit Lock: หยุดเปิดออเดอร์ใหม่ของวันทันทีเมื่อกำไรสุทธิสะสมวันนี้ >= ${DailyProfitLock}",
            "3. Volatility Expansion + Macro Alignment: Range[1] >= 1.2x ATR(14), Body/Range >= 0.45, ทะลุ Donchian {Lookback} แท่ง และเรียงทิศ EMA(20)/EMA(50) + EMA(200)",
            "4. Spread & Cooldown: Spread <= $0.35 และเว้นระยะ Cooldown อย่างน้อย 15 แท่ง M1"
        };
        public override string[] ExitRules => new[]
        {
            "ATR Adaptive SL/TP: StopDistance = {SlAtrMult}x ATR(14) · Take Profit = {RewardRisk}R",
            "Breakeven 1.5R: เลื่อน SL มาที่ราคาเข้าเมื่อกำไรถึง +1.5R (ปล่อยให้เทรนด์วิ่งต่อก่อนกันทุน)",
            "ASIA Session Flat: ปิดทุกออเดอร์ที่ 07:00 UTC"
        };

        public override bool ExitOnOppositeSignal => false;
        public override int MaxPositions => 1;
        public override double RewardRisk => _rr;
        public override double BreakevenAtR => 1.5;
        public override string CurrentRegime => "ASIA";
        public override string SignalTag => "DAILY_EDGE_V2|ASIA";

        private int _lookback = 20;
        private double _slAtrMult = 2.5;
        private double _rr = 2.5;
        private double _dailyProfitLock = 8.0;
        private const int CooldownBars = 15;

        private AverageTrueRange _atr;
        private ExponentialMovingAverage _ema20;
        private ExponentialMovingAverage _ema50;
        private ExponentialMovingAverage _ema200;

        private int _barsSinceSignal = 999;
        private double _lastStopDist = 3.0;

        protected override void OnInit()
        {
            Defaults(20, 2.5, 2.5, 8.0);
            _lookback = P[0] >= 5 ? (int)Math.Round(P[0]) : 20;
            _slAtrMult = P[1] > 0 ? P[1] : 2.5;
            _rr = P[2] > 0 ? P[2] : 2.5;
            _dailyProfitLock = P[3] > 0 ? P[3] : 8.0;

            _atr = Bot.Indicators.AverageTrueRange(14, MovingAverageType.Simple);
            _ema20 = Bot.Indicators.ExponentialMovingAverage(Bot.Bars.ClosePrices, 20);
            _ema50 = Bot.Indicators.ExponentialMovingAverage(Bot.Bars.ClosePrices, 50);
            _ema200 = Bot.Indicators.ExponentialMovingAverage(Bot.Bars.ClosePrices, 200);
        }

        public override double? StopDistance(TradeType side)
        {
            return _lastStopDist > 0 ? _lastStopDist : (double?)null;
        }

        private double TodayRealizedNetProfit(DateTime utcToday)
        {
            double sum = 0.0;
            for (int k = Bot.History.Count - 1; k >= 0; k--)
            {
                var ht = Bot.History[k];
                DateTime closeDay = ht.ClosingTime.Date;
                if (closeDay < utcToday) break;
                if (closeDay == utcToday && ht.SymbolName == Bot.SymbolName)
                    sum += ht.NetProfit;
            }
            return sum;
        }

        public override TradeType? Signal()
        {
            _barsSinceSignal++;

            if (!HasBars(Math.Max(210, _lookback + 10))) return null;

            DateTime tUtc = BarTime;
            if (tUtc.DayOfWeek == DayOfWeek.Saturday || tUtc.DayOfWeek == DayOfWeek.Sunday) return null;

            int hm = tUtc.Hour * 60 + tUtc.Minute;
            if (hm >= 420) return null; // ASIA only (00:00 - 07:00 UTC)

            if (Bot.Symbol.Spread > 0.35) return null;
            if (_barsSinceSignal < CooldownBars) return null;

            double todayNet = TodayRealizedNetProfit(Bot.Server.Time.Date);
            if (_dailyProfitLock > 0 && todayNet >= _dailyProfitLock) return null;

            double atr = _atr.Result.Last(1);
            double e20 = _ema20.Result.Last(1);
            double e50 = _ema50.Result.Last(1);
            double e200 = _ema200.Result.Last(1);
            if (double.IsNaN(atr) || atr <= 0.1 || double.IsNaN(e20) || double.IsNaN(e50) || double.IsNaN(e200))
                return null;

            double o1 = O(1);
            double c1 = C(1);
            double r1 = Range(1);
            double b1 = Body(1);

            if (r1 <= 0 || r1 < 1.2 * atr) return null;
            if ((b1 / r1) < 0.45) return null;

            double prevHigh = HighestHigh(2, _lookback);
            double prevLow = LowestLow(2, _lookback);

            _lastStopDist = Math.Max(0.8, _slAtrMult * atr);

            if (c1 > prevHigh && c1 > o1 && e20 > e50 && c1 > e200)
            {
                _barsSinceSignal = 0;
                return TradeType.Buy;
            }

            if (c1 < prevLow && c1 < o1 && e20 < e50 && c1 < e200)
            {
                _barsSinceSignal = 0;
                return TradeType.Sell;
            }

            return null;
        }

        public override bool ShouldExit(Position position)
        {
            if (Bot.Bars.Count < 2) return false;
            DateTime tUtc = Bot.Server.Time;
            int hm = tUtc.Hour * 60 + tUtc.Minute;
            return hm >= 420; // Flat at 07:00 UTC
        }
    }
}
