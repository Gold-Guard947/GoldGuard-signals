# Market-data provider validation gate

Status: **BLOCKED — provider semantics not yet verified**

This document records what the current GoldGuard implementation actually does and what must be established before historical performance results can be trusted. It does not certify either provider.

## Current repository baseline

- Default branch: `main`
- Latest verified main commit: `ea8412f4876fb788e38e447de9676b324397acff`
- Latest automated report: 200 passed, 0 failed, 13 suites passed (Actions run #76, 2026-12-03).
- These are software tests. They are not evidence of market-data accuracy, strategy profitability, or live trading readiness.

## Current AlgoSpecial adapter behavior

The current `market-data.js` implementation:

- Requests XAUUSD H1, M15 and M5 from `https://www.algospecial.com/api/ohlc.php`.
- Accepts date ranges up to 31 calendar days.
- Applies a conservative 2,000-row response cap.
- Parses provider timestamp strings as calendar components and converts them to UTC milliseconds for ordering checks.
- Validates positive OHLC values and OHLC relationships.
- Preserves absent spread and tick-volume fields as `null`; it does not replace them with zero.
- Returns a historical-only result and does not execute trades.
- Suppresses a BUY/SELL preview and returns WAIT when any M5 spread is missing.

**Important limitation:** parsing a timestamp as UTC for ordering does not prove that the provider timestamp is UTC. The provider describes timestamps as broker-server time. The exact timezone, historical UTC offsets and daylight-saving rules have not been established. Do not interpret the current timestamp parser as a verified timezone conversion.

## Provider facts still required

### AlgoSpecial — required before performance backtesting

1. Exact timezone / UTC offset used by XAUUSD timestamps.
2. Historical daylight-saving schedule and dates when offsets changed.
3. Whether each timestamp labels candle open or candle close.
4. OHLC price basis: Bid, Ask, midpoint, or another basis.
5. Spread unit and scale (points, fractional points, or price units), plus symbol point size.
6. Meaning of zero, null and omitted spread values.
7. Feed / broker identity and whether it represents Exness Standard execution conditions.
8. Confirmed endpoint row limits and maximum date range for each timeframe.
9. Whether the public quality report covers the entire available dataset or only a sample.

### FDN — potential supplementary source only

Do not treat FDN as an XAUUSD intraday replacement until it supplies a real XAUUSD M1/M5/M15/H1 sample and documents timestamp, price basis, spread and feed semantics.

Its supplied coverage summary may still justify separate evaluation for economic-calendar data and major forex pairs. Validate each endpoint independently.

## Required verification procedure

1. Preserve raw provider responses unchanged with request parameters and retrieval timestamps.
2. Record provider symbol, timeframe, date range, endpoint and documented schema.
3. Validate timestamp format, timezone conversion and candle boundary alignment independently for M5, M15 and H1.
4. Check strict chronology, duplicate timestamps, missing intervals, OHLC relationships and price precision.
5. Preserve missing spreads as missing. Never substitute zero or silently forward-fill.
6. Establish spread units and convert only after point size and price basis are confirmed.
7. Compare overlapping dates against an independent broker export where available; label differences rather than forcing a match.
8. Keep structural data-quality results separate from strategy performance metrics.
9. Run the complete existing regression suite after any implementation change.

## Release gates

- **Gate A — Schema:** documented fields and endpoint limits confirmed.
- **Gate B — Time:** timezone, DST history and candle open/close convention independently verified.
- **Gate C — Price/cost:** OHLC basis, spread units and missing-value policy verified.
- **Gate D — Cross-check:** overlapping samples compared against an independent source.
- **Gate E — Regression:** all automated tests pass on the proposed commit.

Until Gates A–E are complete, provider data may be inspected and structurally validated, but must not be used to claim verified historical strategy performance or to enable live signals.

## Safety boundary

GoldGuard remains historical / preview mode. No live account connection, automated order execution, or production signal activation is authorized by this validation document.

## Historical Data Verification Engine V1.0

The repository now includes `historical-data-verification-v1.0.js` and its regression suite. It checks M5, M15 and H1 provider wall-clock labels for parse validity, interval boundaries, duplicates, chronological order, irregular deltas and missing intervals. The suite is included in the main-branch workflow and test report.

**Scope limitation:** this is structural wall-clock validation only. It does not establish the provider timezone, UTC offset, historical DST rules, candle open/close convention, OHLC price basis, spread units or feed identity. Its timestamp arithmetic must not be treated as UTC conversion. It does not authorize performance backtesting or live trading.

## AlgoSpecial public documentation review — 2026-12-03

The public pages were retrieved during this review:

- The [XAUUSD API guide](https://www.algospecial.com/data-api/xauusd/) documents XAUUSD from M1 through MN1, describes `Timestamp` as broker-server time, says prices are returned at the source feed's three-decimal precision, and describes `Spread` as broker points where available. It states a 50,000-row / 366-day request limit for the XAUUSD endpoint. [Source](https://www.algospecial.com/data-api/xauusd/)
- The [general API overview](https://www.algospecial.com/data-api/) describes the anonymous preview as limited to 2,000 rows and 31 days. [Source](https://www.algospecial.com/data-api/)
- The [CSV/JSON guide](https://www.algospecial.com/data-api/csv-json/) repeats broker-server timestamps, integer TickVolume and Spread fields, legacy zero values, and the 50,000-row / 366-day cap. [Source](https://www.algospecial.com/data-api/csv-json/)
- The [XAUUSD M30 dataset blog example](https://www.algospecial.com/blogs/xauusd-historical-dataset-free-download.php) labels its sample timestamp as bar close and describes Spread 240 as 2.4 in retail terms. This is a specific M30 example, not sufficient evidence that every API timeframe uses close-labelled bars or the same spread scale. [Source](https://www.algospecial.com/blogs/xauusd-historical-dataset-free-download.php)

**Documentation conflicts and unresolved details**

1. The general API overview says 2,000 rows / 31 days, while the dedicated XAUUSD and CSV/JSON guides say 50,000 rows / 366 days. The adapter retains the conservative 2,000-row / 31-day cap until the provider confirms which limit applies to our exact endpoint and access tier.
2. All retrieved guides call timestamps broker-server time, but none of these pages states the exact IANA timezone, UTC offset, or historical DST schedule. We cannot convert to UTC or map London/New York sessions reliably yet.
3. A blog sample labels M30 timestamps as bar-close time, but the API guide does not define the candle timestamp convention for all requested timeframes. Provider confirmation is still required.
4. The documentation says Spread is in broker points, but does not establish the precise XAUUSD point-size conversion and execution-feed semantics for our API response. The M30 blog's 240 → 2.4 example is not enough to apply a universal conversion to M5/M15/H1.
5. No retrieved page identifies the underlying broker/feed or proves equivalence to Exness Standard.

The public quality report is a structural quality measure, not proof of broker equivalence or strategy profitability. Preserve missing/legacy zero spread as unverified rather than converting it into a trusted cost. Gates B and C remain blocked; no performance backtest or live signal authorization is granted.
