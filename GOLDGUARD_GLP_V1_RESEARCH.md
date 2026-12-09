# GoldGuard Liquidity Precision (GLP) V1 — Research Blueprint

**Status: RESEARCH CANDIDATE — NOT APPROVED FOR LIVE CAPITAL**

## Purpose
A selective XAUUSD strategy combining higher-timeframe directional alignment, a meaningful liquidity raid, rejection, lower-timeframe displacement and a confirmed retest. Its defining behaviour is to wait when any required condition or data source is uncertain.

## Frozen entry sequence
1. H1 direction: EMA20/EMA50 alignment and last closed H1 close on the correct side of EMA20. Neutral conditions mean WAIT.
2. M15 liquidity event: price takes a prior 15-bar swing extreme and closes back through it. Sweep depth must be at least 0.20 of M15 ATR(14).
3. M15 rejection quality: wick-to-body ratio must not exceed 5.0. This is a research gate, not proof of predictive value.
4. M5 confirmation: a closed M5 displacement candle breaks the prior three-bar range with body at least 0.50 M5 ATR(14), followed by a closed retest that holds the broken level in the trade direction.
5. Data and event protection: closed candles, verified news status, finite spread and point size are mandatory. Unknown news status, excessive spread, invalid data or missing fields mean WAIT.

## Initial risk controls
- Maximum planned risk: 0.5% per setup; lower risk may be configured.
- Initial research target: 1.5R, with 1R and 2R tested on identical signals. No target is declared optimal until independent holdouts support it.
- Stop is beyond the M15 sweep extreme with a spread buffer.
- Manual demo only. No broker connection, order placement or live execution.

## Validation gates
- Compare against a simple baseline and ablations (remove one filter at a time).
- Use chronological train / validation / untouched holdout windows; never tune thresholds on the final holdout.
- Include spread, commission, slippage, gaps, rejected/missing data and realistic fill assumptions.
- Report trade count, win/loss/breakeven, net expectancy in R, profit factor, maximum drawdown, exposure and per-session/per-regime results.
- Require adequate independent trade count and stability across multiple market regimes. A single profitable month is not sufficient.
- Paper-forward test before any live-capital discussion.

## Explicit limitations
The V1 implementation is a deterministic signal candidate, not a demonstrated profitable system. It does not size lots, model broker-specific contract specifications, detect economic news itself, or execute trades. The upstream news status must be verified; closedCandles must be true only after candle closure. A successful software test proves code behaviour, not trading edge.
