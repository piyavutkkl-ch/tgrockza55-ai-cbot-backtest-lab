using System;
using System.Globalization;
using System.IO;
using cAlgo.API;

namespace cAlgo.Robots
{
    /// <summary>
    /// Standalone cTrader cBot: PrevBarDownSellBot
    /// Rule:
    ///   - If the previous closed bar is bearish (Close[1] &lt; Open[1]), open Sell at the new bar open.
    ///   - Close the Sell position at the end of the holding bar (default HoldBars = 1).
    ///   - Zero-lookahead: uses only closed bar [1] and executes on OnBar().
    /// </summary>
    [Robot(AccessRights = AccessRights.FullAccess, TimeZone = TimeZones.UTC)]
    public class PrevBarDownSellBot : Robot
    {
        [Parameter("Lots", DefaultValue = 0.01, MinValue = 0.01, Step = 0.01, Group = "Trading")]
        public double Lots { get; set; }

        [Parameter("Min Bearish Body (price, 0 = any)", DefaultValue = 0.0, MinValue = 0.0, Group = "Strategy")]
        public double MinBodyPrice { get; set; }

        [Parameter("Hold Bars (1 = close at end of next bar)", DefaultValue = 1, MinValue = 1, Group = "Strategy")]
        public int HoldBars { get; set; }

        [Parameter("Stop Loss (pips, 0 = none)", DefaultValue = 0.0, MinValue = 0.0, Group = "Risk")]
        public double StopLossPips { get; set; }

        [Parameter("Take Profit (pips, 0 = none)", DefaultValue = 0.0, MinValue = 0.0, Group = "Risk")]
        public double TakeProfitPips { get; set; }

        [Parameter("Save Local JSON Report", DefaultValue = true, Group = "Report")]
        public bool SaveLocalReport { get; set; }

        private const string BotLabel = "PrevBarDownSellBot_v1";
        private double _startBalance;

        protected override void OnStart()
        {
            _startBalance = Account.Balance;
            Print("Started {0} | Symbol={1} TF={2} Lots={3} MinBody={4} HoldBars={5} IsLive={6}",
                BotLabel,
                SymbolName,
                TimeFrame,
                Lots.ToString("F2", CultureInfo.InvariantCulture),
                MinBodyPrice.ToString("F4", CultureInfo.InvariantCulture),
                HoldBars,
                Account.IsLive);
        }

        protected override void OnBar()
        {
            if (Account.IsLive) return; // Safety: never place orders on a live account

            // 1. Close any open position that has completed HoldBars
            int holdIdx = Math.Max(0, HoldBars - 1);
            foreach (var pos in Positions.FindAll(BotLabel, SymbolName))
            {
                if (Bars.Count > holdIdx && Bars.OpenTimes.Last(holdIdx) > pos.EntryTime)
                    ClosePosition(pos);
            }

            // 2. Keep max 1 open position at a time
            if (Positions.FindAll(BotLabel, SymbolName).Length > 0)
                return;

            if (Bars.Count < 3)
                return;

            // 3. Zero-Lookahead signal strictly on previous closed bar [1]
            double prevOpen = Bars.OpenPrices.Last(1);
            double prevClose = Bars.ClosePrices.Last(1);

            if (prevClose < prevOpen && (prevOpen - prevClose) >= MinBodyPrice)
            {
                double volume = Symbol.NormalizeVolumeInUnits(Symbol.QuantityToVolumeInUnits(Lots));
                double? sl = StopLossPips > 0 ? StopLossPips : (double?)null;
                double? tp = TakeProfitPips > 0 ? TakeProfitPips : (double?)null;

                ExecuteMarketOrder(TradeType.Sell, SymbolName, volume, BotLabel, sl, tp);
            }
        }

        protected override void OnStop()
        {
            if (!SaveLocalReport || RunningMode == RunningMode.RealTime)
                return;

            try
            {
                string docs = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                string outDir = Path.Combine(docs, "BacktestLab", "local");
                Directory.CreateDirectory(outDir);

                int total = 0, wins = 0;
                double netPnl = 0.0, grossWin = 0.0, grossLoss = 0.0, totalComm = 0.0, totalSwap = 0.0;

                foreach (var t in History)
                {
                    if (t.Label != BotLabel || t.SymbolName != SymbolName) continue;
                    total++;
                    netPnl += t.NetProfit;
                    totalComm += t.Commissions;
                    totalSwap += t.Swap;
                    if (t.NetProfit > 0) { wins++; grossWin += t.NetProfit; }
                    else if (t.NetProfit < 0) { grossLoss += Math.Abs(t.NetProfit); }
                }

                double wr = total > 0 ? (100.0 * wins / total) : 0.0;
                double pf = grossLoss > 0 ? (grossWin / grossLoss) : (grossWin > 0 ? 99.99 : 0.0);

                string json = string.Format(
                    CultureInfo.InvariantCulture,
                    "{{\n  \"bot\": \"{0}\",\n  \"symbol\": \"{1}\",\n  \"timeframe\": \"{2}\",\n  \"generated_utc\": \"{3}\",\n  \"initial_balance\": {4:F2},\n  \"final_balance\": {5:F2},\n  \"total_trades\": {6},\n  \"win_rate_pct\": {7:F2},\n  \"net_pnl_usd\": {8:F2},\n  \"profit_factor\": {9:F3},\n  \"total_commission_usd\": {10:F2},\n  \"total_swap_usd\": {11:F2}\n}}\n",
                    BotLabel,
                    SymbolName,
                    TimeFrame,
                    DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture),
                    _startBalance,
                    Account.Balance,
                    total,
                    wr,
                    netPnl,
                    pf,
                    totalComm,
                    totalSwap
                );

                string fileName = string.Format(CultureInfo.InvariantCulture, "{0}-{1}-{2}.json", BotLabel, SymbolName, TimeFrame);
                string fullPath = Path.Combine(outDir, fileName);
                File.WriteAllText(fullPath, json);
                Print("Saved backtest report to: {0}", fullPath);
            }
            catch (Exception ex)
            {
                Print("Failed to save local report: {0}", ex.Message);
            }
        }
    }
}
