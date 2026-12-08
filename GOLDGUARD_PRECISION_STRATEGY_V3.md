# GoldGuard Precision V3 and reward-risk research plan

**Status:** research-only; not production approved and not a promise of a 90% win rate.

## Strategy hypothesis
- H1 EMA20/EMA50 directional regime using fully closed candles.
- M15 liquidity sweep of the previous ten closed candles.
- M15 sweep excursion at least 0.20 of prior 14-bar ATR.
- Close-back-inside rejection ratio no greater than 5.00.
- Existing M5 structure confirmation, next-M5-open execution, sweep-extreme stop.
- No entries when verified news data is unavailable; current November replay uses a constant news flag and therefore does not validate news protection.

## Why the target multiple must be tested
A 90% hit rate does not guarantee profitability. At a 0.25R average win and 1R loss, nine wins and one loss yield only +1.25R before costs; at 2R average wins the same sequence yields +17R, but a 90% hit rate with a 2R target is a much harder statistical requirement. GoldGuard must measure the full distribution, not optimize win rate alone.

## Locked research experiment
On identical November untouched windows, replay the same signal stream at fixed 0.50R, 0.75R, 1.00R, 1.50R and 2.00R targets. Stress 0.00, 0.05 and 0.10 XAUUSD price-unit adverse slippage per side. Report trades, wins, losses, win rate, profit factor, net R and drawdown. Do not automatically select the highest win-rate profile.

## Release requirements
Positive expectancy and profit factor above 1 after verified broker spread, slippage, commission and currency conversion; sufficient independent trades across multiple unseen regimes; walk-forward validation; verified historical USD high-impact news filter; demo forward test; drawdown and daily-loss controls; no martingale, grid, averaging down or loss-recovery sizing.

No production signal engine or live execution changes are authorized by these experiments.
