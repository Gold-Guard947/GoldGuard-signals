# GoldGuard Liquidity Precision (GLP) V1 — Research Blueprint

**Status: RESEARCH CANDIDATE — NOT APPROVED FOR LIVE CAPITAL**

## Frozen entry sequence
1. H1 direction: EMA20/EMA50 alignment and last closed H1 close on the correct side of EMA20.
2. M15 liquidity event: takes the prior 15-bar swing extreme and closes back through it; sweep depth at least 0.20 M15 ATR(14).
3. M15 rejection quality: wick-to-body ratio no greater than 5.0.
4. M5 confirmation: closed displacement breaks the prior three-bar range with body at least 0.50 M5 ATR(14), followed by a closed retest holding the broken level.
5. Data gates: caller must confirm closed candles; historical news object must state verified=true, coverage="complete", blocked boolean, and a non-empty source; observed raw spread price and explicit maxSpreadPrice are mandatory. Missing/partial information returns WAIT.

## Risk controls
- Maximum planned risk: 0.5%; lower may be configured.
- Initial research target: 1.5R; compare 1R, 1.5R and 2R on identical signals before selecting a target.
- Stop beyond M15 sweep extreme with observed spread-price buffer.
- Manual demo research only; no broker connection or order placement.

## Integration contract
The Dukascopy bridge emits raw Ask-Bid spread in price units. GLP V1.0.1 consumes `spreadPrice` and a separately configured `maxSpreadPrice`; it does not infer broker points. News data is not currently connected to the historical replay, so a plain `newsBlocked:false` flag is insufficient and GLP must remain WAIT until complete historical event coverage is supplied.

## Validation gates
Use chronological training, validation and untouched holdout periods; compare baseline and filter ablations; include spread, commission, slippage, gaps and realistic fills; report sample size, net expectancy in R, profit factor, max drawdown and regime/session breakdown. Software tests prove code behaviour only, not trading profitability. Demo forward testing is required before any live-capital discussion.
