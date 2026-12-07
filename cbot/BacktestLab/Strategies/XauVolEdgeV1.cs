// XAU_VOL_EDGE_V1: Volatility Expansion Breakout with 7-Zone & 3Y No-Trade Guard (XAUUSD M1)
// Designed from empirical research findings:
//   - STR-004 Volatility Expansion Breakout (top OOS family in regime_strategy_matrix.json)
//   - 3Y Heatmap No-Trade Zone Exclusions (ASIA_THURSDAY, LONDON_WEDNESDAY, NY_FRIDAY)
//   - NY_TO_CLOSE / OVERNIGHT Rollover Spread Avoidance (>= 20:30 UTC flat)
// Zero-Lookahead: evaluates closed bar [1] only and enters at next bar open.

using System;
using System.Globalization;
using cAlgo.API;
using cAlgo.API.Indicators;

namespace cAlgo.Robots
{
    public class XauVolEdgeV1 : StrategyBase
    {
        public override string Code => "XAU_VOL_EDGE_V1";
        public override int Version => 1;
        public override string Name => "XAUUSD Volatility Expansion Breakout + 7-Zone Edge Guard";
        public override string Theory =>
            "ผสาน STR-004 Volatility Expansion Breakout (แชมป์ OOS จาก 7-Zone Matrix) เข้ากับตัวกรองช่วงเวลา: " +
            "หลีกเลี่ยงช่อง No-Trade ของ XAUUSD 3Y Baseline (ASIA_THURSDAY, LONDON_WEDNESDAY, NY_FRIDAY), " +
            "ตัดโซน Rollover/Overnight หลัง 20:30 UTC และกัน Spread Spike > $0.35 พร้อมวาง SL ตาม ATR(14) + Breakeven 1.2R";

        public override string[] ParamNames => new[] { "Lookback", "SlAtrMult", "RewardRisk", "CooldownBars" };
        public override string[] EntryRules => new[]
        {
            "1. Session & Day Guard: อนุญาตเฉพาะชั่วโมง 00:00–20:30 UTC (หลีกเลี่ยง Rollover 20:30+ UTC), ตัด ASIA_THURSDAY, LONDON_WEDNESDAY และ NY_FRIDAY",
            "2. Spread & Cooldown Guard: Spread ปัจจุบัน <= $0.35 และเว้นระยะ Cooldown อย่างน้อย {CooldownBars} แท่ง M1",
            "3. Volatility Expansion (แท่งปิด [1]): Range[1] >= 1.2 x ATR(14) และสัดส่วนเนื้อแท่ง Body[1]/Range[1] >= 0.45",
            "4. Breakout + Trend Alignment: Close[1] ทะลุ HighestHigh/LowestLow ย้อนหลัง {Lookback} แท่ง และเรียงตัวตาม EMA(20)/EMA(50)"
        };
        public override string[] ExitRules => new[]
        {
            "ATR Adaptive SL: StopDistance = {SlAtrMult} x ATR(14) · Take Profit = {RewardRisk}R",
            "Breakeven Protection: เลื่อน SL กันทุนอัตโนมัติเมื่อกำไรถึง +1.2R",
            "Session Cutoff: ปิดสถานะทั้งหมดก่อนช่วง Rollover (20:30 UTC)"
        };

        public override bool ExitOnOppositeSignal => false;
        public override int MaxPositions => 1;
        public override double RewardRisk => _rr;
        public override double BreakevenAtR => 1.2;
        public override string CurrentRegime => _activeZone;
        public override string SignalTag => string.Format(CultureInfo.InvariantCulture, "VOL_EDGE|{0}", _activeZone);

        private int _lookback = 20;
        private double _slAtrMult = 2.5;
        private double _rr = 2.5;
        private int _cooldownBars = 15;

        private AverageTrueRange _atr;
        private ExponentialMovingAverage _emaFast;
        private ExponentialMovingAverage _emaSlow;

        private int _barsSinceSignal = 999;
        private double _lastStopDist = 3.0;
        private string _activeZone = "ASIA";

        protected override void OnInit()
        {
            Defaults(20, 2.5, 2.5, 15);
            _lookback = P[0] >= 5 ? (int)Math.Round(P[0]) : 20;
            _slAtrMult = P[1] > 0 ? P[1] : 2.5;
            _rr = P[2] > 0 ? P[2] : 2.5;
            _cooldownBars = P[3] >= 1 ? (int)Math.Round(P[3]) : 15;

            _atr = Bot.Indicators.AverageTrueRange(14, MovingAverageType.Simple);
            _emaFast = Bot.Indicators.ExponentialMovingAverage(Bot.Bars.ClosePrices, 20);
            _emaSlow = Bot.Indicators.ExponentialMovingAverage(Bot.Bars.ClosePrices, 50);
        }

        public override double? StopDistance(TradeType side)
        {
            return _lastStopDist > 0 ? _lastStopDist : (double?)null;
        }

        private static string ClassifyZone7(DateTime tUtc)
        {
            int hm = tUtc.Hour * 60 + tUtc.Minute;
            if (hm < 7 * 60) return "ASIA";
            if (hm < 8 * 60) return "ASIA_TO_LONDON";
            if (hm < 12 * 60 + 30) return "LONDON";
            if (hm < 14 * 60) return "LONDON_TO_NY";
            if (hm < 20 * 60 + 30) return "NY";
            if (hm < 22 * 60) return "NY_TO_CLOSE";
            return "OVERNIGHT";
        }

        private static bool IsBlockedDaySession(DateTime tUtc)
        {
            int hm = tUtc.Hour * 60 + tUtc.Minute;
            // Rollover & thin liquidity block (20:30 - 00:00 UTC)
            if (hm >= 20 * 60 + 30) return true;

            DayOfWeek dow = tUtc.DayOfWeek;
            if (dow == DayOfWeek.Saturday || dow == DayOfWeek.Sunday) return true;

            // 3Y Heatmap No-Trade Zones (ASIA: 00-08, LONDON: 08-16, NY: 16-24 UTC)
            if (dow == DayOfWeek.Thursday && tUtc.Hour < 8) return true;                    // ASIA_THURSDAY
            if (dow == DayOfWeek.Wednesday && tUtc.Hour >= 8 && tUtc.Hour < 16) return true; // LONDON_WEDNESDAY
            if (dow == DayOfWeek.Friday && tUtc.Hour >= 16) return true;                    // NY_FRIDAY

            return false;
        }

        public override TradeType? Signal()
        {
            _barsSinceSignal++;

            int minBars = Math.Max(60, _lookback + 10);
            if (!HasBars(minBars)) return null;

            DateTime tUtc = BarTime;
            _activeZone = ClassifyZone7(tUtc);

            if (IsBlockedDaySession(tUtc)) return null;
            if (Bot.Symbol.Spread > 0.35) return null;
            if (_barsSinceSignal < _cooldownBars) return null;

            double atr = _atr.Result.Last(1);
            double emaFast = _emaFast.Result.Last(1);
            double emaSlow = _emaSlow.Result.Last(1);
            if (double.IsNaN(atr) || atr <= 0.1 || double.IsNaN(emaFast) || double.IsNaN(emaSlow))
                return null;

            double o1 = O(1);
            double c1 = C(1);
            double range1 = Range(1);
            double body1 = Body(1);

            if (range1 <= 0 || range1 < 1.2 * atr) return null;
            if ((body1 / range1) < 0.45) return null;

            double prevHigh = HighestHigh(2, _lookback);
            double prevLow = LowestLow(2, _lookback);

            _lastStopDist = Math.Max(0.5, _slAtrMult * atr);

            if (c1 > prevHigh && c1 > o1 && emaFast > emaSlow && c1 > emaFast)
            {
                _barsSinceSignal = 0;
                return TradeType.Buy;
            }

            if (c1 < prevLow && c1 < o1 && emaFast < emaSlow && c1 < emaFast)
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
            return hm >= 20 * 60 + 30;
        }
    }
}
