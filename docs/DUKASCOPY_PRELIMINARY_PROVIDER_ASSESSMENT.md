# GoldGuard — Dukascopy XAUUSD preliminary provider assessment

**Assessment date:** 2026-12-07  
**Branch:** `provider-proof-dukascopy`  
**Status:** Preliminary candidate only — NOT approved for production  
**Production branch:** `main` (unchanged)

## Evidence collected

Automated GitHub Actions workflows downloaded separate XAUUSD Bid and Ask OHLC CSV files for M5, M15 and H1, then checked that files were non-empty, required OHLC fields existed, prices were positive, timestamps were strictly increasing, and OHLC relationships were valid.

A five-day candle sample (2026-10-26 inclusive through 2026-10-31 exclusive) contained:

| Timeframe | Bid candles | Ask candles | Bid/Ask timestamp alignment |
|---|---:|---:|---|
| M5 | 1,356 | 1,356 | Full |
| M15 | 452 | 452 | Full |
| H1 | 113 | 113 | Full |

These are observed downloaded row counts, not a claim that every possible market interval should contain a candle. Market closures and provider session rules must be accounted for before gap classification.

## Synchronized tick spread samples

The tick downloader returned Ask and Bid on each tick record. The validator checked positive finite prices, strictly increasing timestamps and absence of crossed quotes (Ask below Bid).

### 2026-10-29 comparison

| Metric | Normal window (10:00–10:20 UTC) | Late-session window (22:00–22:15 UTC observed ticks) |
|---|---:|---:|
| Tick records | 4,946 | 1,658 |
| Minimum spread | $0.190 | $0.261 |
| Median spread | $0.521 | $0.717 |
| Mean spread | $0.514 | $0.736 |
| 95th percentile | $0.570 | $0.968 |
| 99th percentile | $0.580 | $1.457 |
| Maximum | $0.590 | $3.440 |
| Crossed quotes | 0 | 0 |

The selected late-session window was requested from 21:55 UTC, but the first returned tick was at 22:00:00.495 UTC. Do not assume the downloader returned quotes during the entire requested interval.

### Four-date short-window comparison

Four 10-minute normal-session windows and four 20-minute late-session windows were downloaded for 2026-10-26 through 2026-10-29.

| Sample group | Tick records | Tick-weighted mean of per-window means | Highest observed window maximum |
|---|---:|---:|---:|
| Normal windows | 7,932 | $0.523 | $0.762 |
| Late-session windows | 3,277 | $0.992 | $3.440 |

These are short, selected windows. The four late-session samples are not necessarily identical market events or a statistically representative rollover distribution. They must not be generalized to all trading days.

## Preliminary interpretation

1. Dukascopy is technically promising for historical XAUUSD research: the tested M5/M15/H1 Bid and Ask candle files downloaded and passed the structural checks.
2. The synchronized tick samples show material time-of-day spread variation. A fixed spread assumption would misrepresent the observed feed.
3. The late-session samples show wider and more variable spreads than the selected normal-session samples.
4. Zero crossed quotes in these samples is a useful integrity observation, not proof of complete feed quality.
5. Dukascopy quotes are not Exness Standard quotes and do not establish broker equivalence, actual account execution costs, slippage, liquidity, commercial licensing rights, or strategy profitability.

## Decision

**Keep Dukascopy as a conditional historical-data candidate. Do not connect it to the production dashboard or execution-cost defaults yet. Do not merge this branch into `main`.**

## Required next gates

- Review the provider's current terms and obtain written confirmation of permitted storage, redistribution, commercial use and automated application use.
- Verify exact timestamp/timezone conventions, candle boundaries, instrument specification, price precision and session calendar from authoritative provider documentation.
- Expand tick-spread sampling across more dates, weekdays, market sessions and scheduled closures; retain raw observations and report sample coverage.
- Validate candle Bid/Ask semantics and define a defensible spread series without subtracting unrelated OHLC extrema.
- Compare against authorized Exness Standard demo quotes collected by the project owner, if available. Until then, label the feed as Dukascopy historical research data only.
- Design a separate provider adapter and regression tests on this branch. Do not alter existing production market-data modules until the gates above pass.
- Re-run all existing GoldGuard tests and data-validator suites before any proposed merge.

## Reproducibility

Relevant GitHub Actions workflows on `provider-proof-dukascopy`:

- `dukascopy-provider-proof.yml` — one-day six-file OHLC download and structural validation.
- `dukascopy-multiday-proof.yml` — five-day six-file OHLC download and Bid/Ask timestamp alignment.
- `dukascopy-tick-spread-proof.yml` — synchronized normal-session and late-session tick spread sample.
- `dukascopy-multisession-spread-study.yml` — four-date short-window comparison.

All four workflows completed successfully on the tested branch commit at the time of this assessment. Workflow success means the scripted download and checks passed; it does not certify production suitability.
