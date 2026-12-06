using System;
using cAlgo.API;

namespace cAlgo.Robots
{
    /// <summary>
    /// Simple Zero-Lookahead strategy: if the previous closed bar finished bearish (Close &lt; Open),
    /// open a Sell at the next bar's open and close it when that bar finishes (after HoldBars).
    /// </summary>
    public class PrevBarDownSell : StrategyBase
    {
        public override string Code => "PREV_DOWN_SELL";
        public override int Version => 1;
        public override string Name => "Previous Bar Down -> Sell Next Bar";
        public override string Theory => "Momentum continuation test: bearish closed bar triggers 1-bar Sell at next bar open, closed at bar end.";

        public override string[] ParamNames => new[] { "MinBodyPrice", "HoldBars" };
        public override string[] EntryRules => new[] { "Closed bar [1]: Close < Open (body >= {MinBodyPrice}) -> Sell at next bar open" };
        public override string[] ExitRules => new[] { "Close position at the end of {HoldBars} bar(s) (or SL/TP if configured)" };

        public override bool ExitOnOppositeSignal => false;
        public override int MaxPositions => 1;
        public override string CurrentRegime => "MOMENTUM_BAR_CONTINUATION";

        private double _minBody;
        private int _holdBars;

        protected override void OnInit()
        {
            _minBody = P != null && P.Length > 0 && P[0] > 0 ? P[0] : 0.0;
            _holdBars = P != null && P.Length > 1 && P[1] >= 1 ? (int)Math.Round(P[1]) : 1;
        }

        public override TradeType? Signal()
        {
            if (Bot.Bars.Count < 3) return null;

            double prevOpen = Bot.Bars.OpenPrices.Last(1);
            double prevClose = Bot.Bars.ClosePrices.Last(1);

            if (prevClose < prevOpen && (prevOpen - prevClose) >= _minBody)
                return TradeType.Sell;

            return null;
        }

        public override bool ShouldExit(Position position)
        {
            int idx = Math.Max(0, _holdBars - 1);
            if (Bot.Bars.Count <= idx) return false;
            return Bot.Bars.OpenTimes.Last(idx) > position.EntryTime;
        }
    }
}
