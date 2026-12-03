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

## Previously recorded AlgoSpecial documentation findings — recheck pending

The repository's prior documentation review recorded the following claims from these provider pages. A fresh page retrieval was not available during this update, so treat these as previously recorded findings pending direct provider confirmation:

- The [XAUUSD API guide](https://www.algospecial.com/data-api/xauusd/) identifies `Timestamp` as broker-server time, says XAUUSD prices are stored to three decimal places, and describes `Spread` as broker points where available.
- The [CSV/JSON field guide](https://www.algospecial.com/data-api/csv-json/) also says timestamps are broker-server time, with numeric integer `TickVolume` and `Spread` fields; it notes legacy feeds can return zero where those fields were not present.
- The [general API overview](https://www.algospecial.com/data-api/) currently describes the anonymous preview as limited to 2,000 rows and 31 days.
- The dedicated [XAUUSD guide](https://www.algospecial.com/data-api/xauusd/) and [CSV/JSON guide](https://www.algospecial.com/data-api/csv-json/) currently describe a 50,000-row and 366-day maximum.

**Documentation conflict (previously recorded):** the general API overview and dedicated XAUUSD/CSV guides disagree about request limits. The current retrieval attempt could not independently reopen those pages. GoldGuard therefore retains the stricter 2,000-row / 31-day cap until the provider confirms the applicable limit for the exact endpoint/account tier in writing.

**Still not established by the public pages:** exact broker-server timezone and UTC offset, historical DST schedule, whether timestamps label candle open or close, underlying broker/feed identity, whether the XAUUSD feed matches Exness Standard, and the precise point-size conversion needed to turn spread points into price units. “Broker points” is not sufficient by itself to calculate monetary execution cost without the relevant symbol specification.

The previously recorded public quality score is a structural quality measure, not proof of broker equivalence or strategy profitability. Recheck the provider pages and obtain written confirmation before relying on any of these claims. The timezone and price/cost release gates remain blocked.
