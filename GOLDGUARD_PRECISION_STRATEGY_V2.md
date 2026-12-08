# GoldGuard Precision V2 — strategy specification

**Status:** research candidate only. Not approved for live trading or customer performance claims.

## Objective
Build a selective XAUUSD strategy that seeks positive net expectancy after realistic execution costs. The system must be willing to return WAIT. No win-rate or profit guarantee is made.

## Candidate setup
1. **H1 regime:** EMA20 above EMA50 and the last fully closed H1 close above EMA20 for longs; inverse for shorts. Neutral or conflicting conditions mean WAIT.
2. **M15 liquidity event:** use the last ten fully closed M15 candles as the reference range. A long setup must trade below that range and close back above its prior low. A short setup must trade above it and close back below its prior high.
3. **Sweep quality:** sweep excursion must be at least 0.20 of the prior 14-bar M15 ATR. The close-back-inside distance divided by the sweep excursion must not exceed 1.50.
4. **M5 displacement:** the latest fully closed M5 candle must close in the intended direction, and its real body must be at least 0.50 of the prior 14-bar M5 ATR. The existing engine additionally requires a close beyond the preceding M5 candle's high (long) or low (short).
5. **Entry and invalidation:** research execution is at the next M5 open, not the signal candle close. Stop is beyond the M15 sweep extreme. If executable entry invalidates the stop geometry or costs make the setup unattractive, skip it.
6. **Reward/risk:** fixed target 2R in the current research engine. Never widen a stop to rescue a trade.
7. **Risk controls:** target risk 0.5% per trade during demo evaluation; one position at a time; daily loss lock and trade-count limits must be implemented and tested before any customer-facing release. No martingale, grid, averaging down, or loss-recovery sizing.
8. **News and sessions:** a verified historical USD high-impact calendar and session filter are required for final validation. If news status is unknown, block signals. Current Dukascopy holdout uses a constant news flag and therefore cannot establish news-filter performance.

## Validation gates
- Compare the unfiltered baseline with the frozen candidate on untouched dates.
- Use synchronized Bid/Ask data and tick-derived M5 spread; stress adverse slippage at 0.00, 0.05 and 0.10 XAUUSD price units per side.
- Add verified broker commission and account-currency conversion before calling returns net.
- Report trade count, wins/losses, expectancy in R, profit factor, max drawdown, consecutive losses, time-in-market, and results by month/session.
- Require wins greater than losses only as a user-requested secondary check; primary acceptance is positive net expectancy and profit factor above 1 after all costs, stable across multiple untouched windows, with sufficient trades and bounded drawdown.
- A provisional pass is not production approval. Require additional out-of-sample periods, walk-forward checks, paper/demo forward testing and operational monitoring.

## Explicit non-goals
No live account connection, auto-execution, guaranteed returns, fabricated market data, or claim that Dukascopy quotes equal an Exness account's fills.
