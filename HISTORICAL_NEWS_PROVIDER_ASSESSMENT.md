# GoldGuard Historical News Provider Assessment — 2026-12-09

**Decision:** No external historical news provider is currently connected or independently verified. GLP historical replay must remain fail-closed whenever calendar coverage is missing, incomplete, or unaudited. Synthetic fixtures are software tests only and must never be presented as strategy evidence.

## Requirements for an acceptable XAUUSD research calendar

1. Historical USD macro releases with original scheduled/release timestamps in UTC.
2. A defensible high-impact classification, with a documented mapping for USD events.
3. Historical point-in-time records where possible, so later revisions or changed event metadata do not leak into past decisions.
4. Explicit date-range coverage, pagination completion, stable event identifiers, duplicate checks, and reproducible raw exports.
5. Source provenance, retrieval timestamp, request parameters, raw-file checksum, importer version, and audit report.
6. A licensing plan that permits the intended research and any later redistribution. Do not commit API keys or raw licensed data to the public repository.
7. If any required field, range, page, timestamp, or provenance check is uncertain, return WAIT.

## Provider candidates reviewed

### Trading Economics — strongest documented fit, paid access required

Its documentation describes historical point-in-time calendar records, UTC date-range parameters, event importance values (1 low, 2 medium, 3 high), and event metadata. Point-in-time retrieval is particularly relevant to avoiding look-ahead and revision leakage in historical backtests. Published pricing lists a paid Standard plan (currently advertised with a $49 trial week and $199 monthly billing); verify current terms and redistribution rights before subscribing.

Official references:
- https://docs.tradingeconomics.com/mcp/tools/calendar/
- https://docs.tradingeconomics.com/economic_calendar/point-in-time/
- https://tradingeconomics.com/api/pricing.aspx

### EODHD — historical events documented, but paid plan and classification gap

Its Economic Events API documentation says data starts in December 2019 and supports date-range queries. The documentation states that Economic Events is included in Fundamentals and All-In-One plans and that demo/free-plan keys return HTTP 403. The documented response includes country, event type and a date-time string, but does not document a direct high-impact importance field. A separate, reviewed classification policy would therefore be required; that mapping must not be guessed.

Official reference:
- https://eodhd.com/financial-apis/economic-events-data-api

## Current engineering status

- `historical-news-calendar.js` validates an imported event array and declared coverage. It does **not** fetch, authenticate, or independently certify a provider export.
- `eventsCoverageVerified: true` is an importer assertion, not proof that a provider returned every event. Do not treat this flag alone as independent source verification.
- `backtest-engine.js` requires a time-indexed `newsStatusAt(timestamp)` callback for GLP and evaluates it at each decision timestamp. Missing/throwing/unverified status must lead to WAIT.
- The synthetic calendar and synthetic positive-path fixtures validate software behaviour only. They are not real historical calendar data and cannot support performance claims.
- The Dukascopy bridge's constant `newsBlocked` field is not a substitute for the GLP time-indexed historical calendar callback.

## Next gate before provider integration

Do not connect a provider by simply setting `eventsCoverageVerified: true`. First obtain an authorized export/API credential and confirm terms. Build a deterministic importer that records raw response pages, request ranges, pagination completion, event counts, stable IDs, UTC normalization, source metadata and SHA-256 hashes. Independently review the export and its coverage before allowing the replay adapter to return `verified: true`.

Until then: GLP remains historical research only; no live feed, no automated execution, and no claim of live-capital readiness.
