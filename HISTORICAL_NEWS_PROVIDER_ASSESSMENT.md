# GoldGuard Historical News Provider Assessment — 2026-12-09

**Decision:** No external historical news provider is currently connected or independently verified. GLP historical replay must remain fail-closed whenever calendar coverage is missing, incomplete, or unaudited. Synthetic fixtures are software tests only and must never be presented as strategy evidence.

## Requirements for an acceptable XAUUSD research calendar

1. Historical USD macro releases with original scheduled/release timestamps and a documented timezone.
2. A defensible high-impact classification, with a documented mapping for USD events.
3. Historical point-in-time records where possible, so later revisions or changed event metadata do not leak into past decisions.
4. Explicit date-range coverage, pagination completion, stable event identifiers, duplicate checks, and reproducible raw exports.
5. Source provenance, retrieval timestamp, request parameters, raw-file checksum, importer version, and audit report.
6. A licensing plan that permits the intended research and any later redistribution. Do not commit API keys or raw licensed data to the public repository.
7. If any required field, range, page, timestamp, or provenance check is uncertain, return WAIT.

## Provider candidate: Trading Economics

**Best documented candidate so far; not connected or approved yet.**

Its official documentation describes point-in-time calendar retrieval that preserves how events appeared on a historical date, specifically for backtesting without look-ahead from later revisions. The documented PIT endpoint is scoped to one country and one indicator per request, with a date range. The calendar response schema documents `CalendarId`, event date, country, category, event, importance, last update, and other fields. Importance is documented as 1 = low, 2 = medium, 3 = high. Calendar tools describe date inputs as UTC and note a maximum of 1,000 events per request, so pagination/completeness and timezone handling must be explicitly audited.

Official references:
- Point-in-time calendar: https://docs.tradingeconomics.com/economic_calendar/point-in-time/
- Calendar tools, UTC parameters and event fields: https://docs.tradingeconomics.com/mcp/tools/calendar/
- API authentication: https://docs.tradingeconomics.com/get_started/
- Pricing: https://tradingeconomics.com/api/pricing.aspx

The pricing page currently advertises a Standard plan with a $49 trial week and $199 monthly billing. Confirm the actual subscription, API entitlements, request limits, PIT availability and licensing terms directly before paying. A trial or ordinary calendar endpoint must not be assumed to include every required historical PIT feature.

## Current engineering status

- `historical-news-calendar.js` validates an imported event array and declared coverage. It does **not** fetch, authenticate, or independently certify a provider export.
- `eventsCoverageVerified: true` is an importer assertion, not proof that a provider returned every event. Do not treat this flag alone as independent source verification.
- `backtest-engine.js` requires a time-indexed `newsStatusAt(timestamp)` callback for GLP and evaluates it at each decision timestamp. Missing/throwing/unverified status must lead to WAIT.
- The synthetic calendar and synthetic positive-path fixtures validate software behaviour only. They are not real historical calendar data and cannot support performance claims.
- The Dukascopy bridge's constant `newsBlocked` field is not a substitute for the GLP time-indexed historical calendar callback.

## Next gate before provider integration

Do not connect a provider by simply setting `eventsCoverageVerified: true`. First obtain an authorized export/API credential and confirm terms. Build a deterministic importer that records raw response pages, request ranges, pagination completion, event counts, stable IDs, UTC normalization, source metadata and SHA-256 hashes. Independently review the export and its coverage before allowing the replay adapter to return `verified: true`.

Until then: GLP remains historical research only; no live feed, no automated execution, and no claim of live-capital readiness.
