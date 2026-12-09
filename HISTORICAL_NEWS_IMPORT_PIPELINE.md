# GoldGuard Historical News Import Pipeline V1.0

**Status:** audit tooling implemented; no genuine provider dataset connected.
**Branch:** `glp-v1-research`
**Mode:** historical research only.

## What the tooling does

`historical-news-import-audit.js` audits locally obtained raw JSON pages against a manifest. It checks:

- HTTPS source URL and UTC retrieval/coverage timestamps.
- Exactly one explicit half-open request range, matching the declared coverage start/end.
- Contiguous page indexes and a raw JSON page for each manifest entry.
- SHA-256 equality between each raw page and its manifest digest.
- Event count per page.
- Cursor continuity, no premature final page, and a final page that declares no further results.
- Stable, unique provider event IDs; UTC event timestamps inside the declared coverage; normalized currency, impact and event name fields.

The output includes an audit ID and limitations. Events are sorted chronologically.

## Calendar adapter contract

`historical-news-calendar.js` V1.2 no longer accepts `eventsCoverageVerified: true` as sufficient. It requires an `auditReport` returned by the import audit and checks that the report's provider, dataset ID, URL, retrieval timestamp and coverage match the calendar provenance. It uses the audited report's events rather than a separate caller-provided event array.

The adapter then returns time-indexed status for USD HIGH events and fails closed when a full configured blackout window cannot fit inside the declared coverage.

## Important security and evidence limits

This is an integrity/consistency audit, **not cryptographic provider authentication**. SHA-256 proves that the raw page bytes match the digest in the supplied manifest; it does not prove who supplied the page or that the provider returned every matching event. A caller able to fabricate both the manifest and report can fabricate an internally consistent dataset. The audit cannot independently prove provider-side completeness, source licensing, correct event-impact classification, or point-in-time semantics.

Before any real replay is allowed to treat a dataset as independently reviewed, retain the original provider response/export, exact request parameters, all pages/cursors, provider documentation and entitlement evidence. Have the source, pagination and date-range semantics independently reviewed. Keep licensed raw data and API credentials out of this public repository.

## Current status

All automated tests use synthetic fixtures. They prove the audit and adapter's software behaviour only. There is currently no authenticated Trading Economics/EODHD connection, no genuine historical news export, and no evidence that calendar coverage is complete for the Dukascopy holdout periods.

Until a genuine source export is obtained and reviewed, do not mark the calendar as production-verified, do not report news-filtered strategy performance, and keep any missing/unverified news timestamp on WAIT.
