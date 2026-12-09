# GLP + Dukascopy Replay Status — 2026-12-09

## Decision

**GLP has not yet been performance-tested on the real Dukascopy dataset with a verified historical economic-news calendar.** The new integration test is deliberately fail-closed: it sends real Dukascopy XAUUSD candles and tick-derived M5 spreads through the GLP backtest engine while no reviewed news calendar is connected. The expected result is zero trades and WAIT decisions.

## Existing real Dukascopy evidence

The latest extended provider artifact on branch `provider-proof-dukascopy` was generated for 2026-10-19 inclusive to 2026-10-31 exclusive (UTC), using dukascopy-node 1.52.0.

- H1 Bid/Ask: 228 aligned candles.
- M15 Bid/Ask: 912 aligned candles.
- M5 Bid/Ask: 2,736 aligned candles.
- Synchronized tick quotes: 3,419,184.
- M5 candles with tick-derived spread: 100% (2,736/2,736).
- Tick spread median: 0.527 price units; p95: 0.610; p99: 0.938; maximum: 5.818.
- No broker point size was inferred. Dukascopy quote spreads are not assumed to equal Exness execution spreads.

The existing generic Backtest Engine V1.3 report on that data recorded 14 trades, 6 wins and 8 losses. **This is not a GLP result.** It explicitly had no historical news filter, zero slippage and zero commission placeholders. It must not be represented as net or broker-verified performance.

## New GLP integration

- `dukascopy-historical-bridge.js` now exposes `buildGlpReplayInput`, which preserves Dukascopy candles, explicit execution-cost settings, a timestamped news callback, and source metadata.
- If no historical news calendar is supplied, the callback returns `verified:false` and `coverage:"incomplete"` for every timestamp. The GLP engine must therefore WAIT.
- The new `test-dukascopy-glp-replay-fail-closed.js` checks real downloaded candle/tick files, full M5 spread coverage, timestamped news lookups, zero trades without news evidence, and execution readiness remaining false.
- `.github/workflows/dukascopy-glp-fail-closed.yml` downloads the October 19–31 historical data and runs that test, then uploads a fail-closed report and source data.

## CI status

The GLP unit/safety workflow run #33 passed all seven test commands plus the new replay script syntax check. This is a software/contract test only; it did not execute the new full historical-data download workflow.

## Required next gate

Run the manual workflow `GoldGuard GLP Real Dukascopy Fail-Closed Replay` from GitHub Actions on branch `glp-v1-research`. Inspect the generated artifact and confirm that all GLP decision timestamps are queried and no trade can pass while calendar coverage is missing.

Only after a genuine, authorized, independently reviewed historical economic-calendar export is available should a separate news-aware GLP holdout replay be run. The importer’s internal hashes and pagination checks are integrity checks, not independent proof of provider authenticity or completeness.

No parameters are being tuned against the October data. No strategy is approved for live capital. Manual MT5/demo research only.


## Real-data fail-closed workflow run #2 — completed 2026-12-09

Run: https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48341380122

**Result: PASS — fail-closed plumbing only.** The first attempt failed because its test tried to mutate an intentionally frozen replay input. The harness was corrected to instrument a shallow wrapper instead; the separate GLP unit workflow #34 passed, and the full real-data workflow #2 then completed successfully.

Downloaded data for 2026-10-19 inclusive through 2026-10-31 exclusive (UTC):
- H1 candles: 228
- M15 candles: 912
- M5 candles: 2,736
- Synchronized Dukascopy ticks: 3,419,184
- M5 tick-spread coverage: 100%

GLP replay:
- Timestamped news lookups: 2,137
- WAIT signals: 2,137
- Trades: 0
- Invalid signals: 0
- Execution readiness: false
- News status: UNAVAILABLE — FAIL CLOSED

The zero-trade result is expected because no independently reviewed historical news calendar is connected. This proves that real Dukascopy data can pass through the replay pipeline while missing news evidence blocks every decision. It is **not** evidence of profitable or losing GLP performance.

Artifact: `goldguard-glp-dukascopy-fail-closed-2026-10-19` (ID 16304381195), containing raw candle/tick files and `glp-fail-closed-replay-report.json`. The artifact is retained by GitHub until 2026-12-23.

The cost profile still uses placeholder slippage/commission settings and Dukascopy quotes are not Exness execution prices. A separate real-news, cost-verified, untouched holdout is still required before strategy performance can be assessed.


## Trading Economics PIT adapter scaffold — 2026-12-09

Official Trading Economics documentation confirms:
- The point-in-time endpoint retrieves calendar events as originally published and is intended for backtesting without later revisions leaking into the dataset.
- PIT requests are scoped by country, indicator and date range.
- Calendar schema documents `Date` as UTC, `CalendarId` as the event ID, `DateSpan` 0 as known date/time and 1 as estimated, and `Importance` 3 as high.
- Calendar tools document up to 1,000 events per request.

References:
- https://docs.tradingeconomics.com/economic_calendar/point-in-time/
- https://docs.tradingeconomics.com/economic_calendar/schema/
- https://docs.tradingeconomics.com/mcp/tools/calendar/

A local `trading-economics-pit-adapter.js` normalizer has been added. It makes no network requests and stores no credentials. It requires an explicit caller acknowledgement of the provider's documented UTC schema, rejects estimated DateSpan events, validates CalendarId/country/importance, and emits high-importance United States events. This is a testable adapter scaffold, **not a connected provider integration**. The account's PIT entitlement, query inventory, historical depth, request limits and permitted research/redistribution use remain unverified.

The adapter's tests are included in GLP CI. A previous CI run failed because its assertion still expected the earlier wording of the timezone guard; that assertion was corrected. Check the newest workflow run before treating the adapter test suite as passing.
