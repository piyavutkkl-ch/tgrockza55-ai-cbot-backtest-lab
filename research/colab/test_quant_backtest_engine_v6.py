import unittest
from datetime import datetime, timedelta, timezone

import numpy as np

from research.colab.quant_backtest_engine_v6 import (
    CostConfig,
    classify_three_way_split,
    evaluate_strategy_v6,
    pepperstone_razor_commission_usd,
    prepare_zero_lookahead_features,
    run_backtest_m1_v6,
    sanitize_and_preserve_extremes,
)


class TestQuantBacktestEngineV6(unittest.TestCase):
    def test_pepperstone_commission_per_leg_rounding(self) -> None:
        self.assertEqual(pepperstone_razor_commission_usd(0.01), 0.08)
        self.assertEqual(pepperstone_razor_commission_usd(0.02), 0.14)
        self.assertEqual(pepperstone_razor_commission_usd(0.03), 0.22)
        self.assertEqual(pepperstone_razor_commission_usd(0.10), 0.70)
        self.assertEqual(pepperstone_razor_commission_usd(1.00), 7.00)

    def test_three_way_split_boundaries(self) -> None:
        self.assertEqual(classify_three_way_split(2020), "TRAIN_2020_2023")
        self.assertEqual(classify_three_way_split(2023), "TRAIN_2020_2023")
        self.assertEqual(classify_three_way_split(2024), "VAL_2024_2025")
        self.assertEqual(classify_three_way_split(2025), "VAL_2024_2025")
        self.assertEqual(classify_three_way_split(2026), "LOCKED_OOS_VAULT_2026_PLUS")

    def test_sanitize_preserves_extreme_spread_events(self) -> None:
        rows = [
            {"ts": "2020-03-16T12:00:00Z", "open": 1500.0, "high": 1510.0, "low": 1490.0, "close": 1505.0, "spread_mean": 5.5, "spread_max": 38.38, "tick_vol": 120},
            {"ts": "2020-03-16T12:01:00Z", "open": 1505.0, "high": 1506.0, "low": 1504.0, "close": 1505.0, "spread_mean": 0.15, "spread_max": 0.20, "tick_vol": 0},
            {"ts": "2020-03-16T12:02:00Z", "open": np.nan, "high": 1506.0, "low": 1504.0, "close": 1505.0, "spread_mean": 0.15, "spread_max": 0.20, "tick_vol": 15},
        ]
        cleaned, lineage = sanitize_and_preserve_extremes(rows)
        self.assertEqual(lineage["raw_bars"], 3)
        self.assertEqual(lineage["quarantined_ghost_or_nan_bars"], 2)
        self.assertEqual(lineage["cleaned_bars"], 1)
        self.assertEqual(lineage["extreme_spread_events_preserved"], 1)
        self.assertEqual(lineage["max_spread_usd_preserved"], 38.38)
        self.assertEqual(float(cleaned["spread_max"][0]), 38.38)

    def test_worst_case_sl_first_and_exact_commission(self) -> None:
        rows = [
            {"ts": "2024-05-01T10:00:00Z", "open": 2300.0, "high": 2302.0, "low": 2298.0, "close": 2300.0, "spread_mean": 0.10, "prev_atr14": 1.0, "zone": "LONDON"},
            # Bar 1: BUY enters at 2300.0 + 0.10 = 2300.10. sl_dist=1.8 (SL=2298.30), tp_dist=3.0 (TP=2303.10)
            # Both low (2290.0 <= 2298.30) and high (2310.0 >= 2303.10) hit inside bar 1 -> MUST resolve SL first!
            {"ts": "2024-05-01T10:01:00Z", "open": 2300.0, "high": 2310.0, "low": 2290.0, "close": 2305.0, "spread_mean": 0.10, "prev_atr14": 1.0, "zone": "LONDON"},
            {"ts": "2024-05-01T10:02:00Z", "open": 2305.0, "high": 2306.0, "low": 2304.0, "close": 2305.5, "spread_mean": 0.10, "prev_atr14": 1.0, "zone": "LONDON"},
        ]
        signals = np.array([0, 1, 0], dtype=int)
        cfg = CostConfig(name="TEST", adverse_slippage_usd_per_oz=0.1578, spread_multiplier=1.0, apply_swap=False)
        trades = run_backtest_m1_v6(rows, signals, sl_atr=1.8, tp_atr=3.0, max_hold_bars=1, lots=0.01, cost_config=cfg)
        self.assertEqual(len(trades), 1)
        row = trades[0]
        self.assertEqual(row["exit_reason"], "SL")
        self.assertEqual(row["commission_usd"], 0.08)
        self.assertEqual(row["split"], "VAL_2024_2025")
        # Loss = -1.80 - 0.1578 (slippage) - 0.08 (commission) = -2.0378
        self.assertAlmostEqual(float(row["pnl_usd"]), -2.0378, places=4)

    def test_evaluate_strategy_emits_mandatory_fields_and_wednesday_swap(self) -> None:
        # Build 60 bars spanning Wednesday 2026-01-07 21:20..22:19 UTC -> exercises Locked Vault & Wed 3x swap
        start_dt = datetime(2026, 1, 7, 21, 20, tzinfo=timezone.utc)
        ts_list = [(start_dt + timedelta(minutes=k)).isoformat() for k in range(60)]
        prices = 2600.0 + np.linspace(0.0, 2.0, 60)
        data = {
            "ts": ts_list,
            "open": prices,
            "high": prices + 0.3,
            "low": prices - 0.3,
            "close": prices + 0.1,
            "spread_mean": np.full(60, 0.12),
            "spread_max": np.full(60, 0.18),
            "tick_vol": np.full(60, 50),
        }
        feat = prepare_zero_lookahead_features(data)
        signals = np.zeros(len(feat["ts"]), dtype=int)
        # Enter at 21:55 UTC and hold 20 bars across 22:00 UTC Wednesday rollover
        target_idx = next(idx for idx, s in enumerate(feat["ts"]) if "21:55:00" in str(s))
        signals[target_idx] = 1
        summary, trades = evaluate_strategy_v6(feat, signals, "UnitTestStrat", sl_atr=10.0, tp_atr=20.0, max_hold_bars=20)
        self.assertEqual(summary["total_trades"], 1)
        self.assertEqual(summary["commission_round_trip_usd"], 0.08)
        self.assertIn("LOCKED_OOS_VAULT_2026_PLUS", summary["split_metrics"])
        self.assertEqual(summary["split_metrics"]["LOCKED_OOS_VAULT_2026_PLUS"]["total_trades"], 1)
        self.assertIn("STRESS_P95", summary["cost_stress"])
        self.assertIn("STRESS_VOL_SCALED", summary["cost_stress"])
        # Wednesday 3x long swap = -0.30 * 3 = -0.90
        self.assertAlmostEqual(float(trades[0]["swap_usd"]), -0.90, places=4)


if __name__ == "__main__":
    unittest.main()
