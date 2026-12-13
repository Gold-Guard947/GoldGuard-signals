# GoldGuard Signals — Persistent Notification Outbox V1.0

**Status: design specification only. Not deployed, not connected to a database, and does not send messages.**

## Why this phase exists

The V1.0 `NotificationOutbox` in `notification-event.js` is an in-memory reference implementation. Its Map is lost when the process restarts and it cannot coordinate multiple workers. It is useful for deterministic contract tests, but it is not a durable delivery queue.

This specification defines the persistence boundary before selecting a database, hosting platform, or messaging provider. GitHub Pages remains a static dashboard and must never hold provider credentials or recipient secrets.

## Required records

### 1. Immutable notification event

Store one canonical event per `eventId`:
- `event_id` (unique, immutable identifier)
- `event_type`, `signal_id`, `symbol`, `direction`, `mode`
- validated entry, stop loss, take profit, risk and reward/risk values when applicable
- `created_at`, `expires_at`, `source_version`, `validation_state`
- a schema version and integrity hash

Only a server-side eligibility gate may create an event. Persist the exact validated event snapshot; do not rebuild its prices later from a changing dashboard. Event payloads must be allowlisted and must never contain recipient destinations, account identifiers, message bodies, credentials or unrelated personal information.

### 2. Channel preference and consent

Keep one record per account and channel:
- opaque `recipient_id`; channel; enabled flag
- destination encrypted at application level, plus encryption-key version (never plaintext in logs)
- destination verification timestamp
- explicit opt-in timestamp, consent source and policy version
- revocation timestamp and audit metadata

SMS, Telegram and email consent are independent. Revocation must override all previous opt-ins. A preference must be rechecked immediately before dispatch. Telegram requires a verified bot/chat binding. SMS destinations must be E.164. Email destinations must be verified.

### 3. Durable delivery outbox

One row per event, channel and recipient:
- immutable event and recipient references
- unique idempotency key: `(event_id, channel, recipient_id)`
- state: `PENDING`, `DISPATCHING`, `RETRY_WAIT`, `SENT`, `DELIVERED`, `FAILED`, `SUPPRESSED`, `EXPIRED`
- attempt count, maximum attempts, next-attempt time and expiry
- worker lease owner, lease expiry, monotonically increasing lease version and opaque fencing token
- provider message identifier (unique within its provider/channel), normalized error code and timestamps

Do not put phone numbers, email addresses, Telegram chat IDs, credentials, message bodies, or full provider error payloads in the outbox row.

### 4. Append-only audit trail

Record event creation, consent changes, suppression, claim, retry scheduling, provider acceptance, authenticated delivery receipt, expiry and administrative kill-switch actions. Audit entries use opaque identifiers and strictly allowlisted, redacted metadata; they must not contain message bodies, destination values, credentials or arbitrary provider payloads.

Append-only means audit entries cannot be silently edited during their approved retention period. It does **not** mean personal data is retained forever or that privacy rights are overridden. Before real recipient data is collected, define and approve a retention schedule, deletion/erasure workflow, access/export process, legal-hold process and documented exceptions with South African privacy/legal review. Enforce retention through a controlled, audited expiry process (for example, time-partitioned audit storage with expiry of eligible partitions); do not simply disable the append-only protection ad hoc.

Keep direct identity and destination data outside the audit trail. Use random opaque recipient references and keep any account-to-recipient mapping separately access-controlled. When a valid deletion request applies, remove the identity mapping and encrypted destination, and cryptographically erase recipient-specific keys where appropriate. Treat pseudonymous identifiers as potentially personal data while they remain linkable. Do not claim that pseudonymisation alone satisfies POPIA erasure obligations. Event snapshots must be assessed separately: retain only the minimum non-recipient data for a justified period, and provide a controlled expiry mechanism where required.

## Transaction and worker rules

1. In one database transaction, persist the immutable eligible event and its eligible recipient/channel outbox rows. Enforce the unique idempotency constraint in the database, not only in application memory.
2. Workers claim rows atomically using row locking or an equivalent compare-and-set lease. Never allow two active workers to own the same live lease.
3. Every claim increments the lease version and issues a new fencing token. A worker with an old token cannot change the row after a lease expires or is reclaimed.
4. Before dispatch, re-read the event and consent; suppress if consent is disabled/revoked, the event is cancelled/superseded, or expiry has passed.
5. Commit the claim before making the external provider call. Do not hold a database transaction open over a network request.
6. A provider timeout can be ambiguous: the provider may have accepted the message even when the response was lost. Use provider idempotency support where available; otherwise reconcile by provider message ID/status before retrying. Do not promise exactly-once delivery when the provider cannot guarantee it.
7. Mark `SENT` only after an explicit provider acceptance with a provider message ID. Mark `DELIVERED` only after an authenticated, matching provider receipt. A receipt does not prove the person read or acted on the alert.
8. Retry only normalized transient failures with bounded exponential backoff, jitter, a maximum attempt count and an event-expiry ceiling. Permanent failures, revoked consent and invalid destinations are not retried.
9. On cancellation or expiry, suppress pending/retry jobs immediately. Recheck immediately before sending; no system can retract a message already accepted by a provider.
10. Provider outages must not block signal analysis or dashboard rendering. Queue health and delivery state are separate from signal validity.

## Security and privacy gates

- Database and workers must run server-side; no recipient data or provider secrets in browser JavaScript, GitHub Pages, source control or mobile storage.
- Use managed secret storage and key management; encrypt destination data at application level and in transit.
- Separate service roles: dashboard read-only, notification API, worker, migration and audit-reader.
- Apply least privilege, rate limits, per-channel spend caps, global/per-channel kill switches and credential rotation.
- Authenticate and replay-protect provider webhooks; verify signatures against the raw request body.
- Approve retention periods and deletion/erasure controls before collecting real recipient data. Complete a South African POPIA assessment, provider data-processing review and breach-response plan before launch.
- Do not collect a phone number, email address or Telegram identifier until secure account binding and consent flows are implemented.

## Acceptance tests required before a provider sandbox

- Database uniqueness prevents duplicate jobs under concurrent enqueue attempts.
- Worker lease expiry and fencing prevent stale workers from overwriting newer claims.
- Consent revocation between enqueue and dispatch suppresses the job.
- Event cancellation/expiry between enqueue and dispatch suppresses the job.
- Crash before provider call leaves a safely reclaimable job.
- Ambiguous provider timeout follows a documented reconciliation path and does not blindly duplicate alerts.
- Permanent failures do not retry; transient failures respect backoff, jitter, attempt limits and expiry.
- Forged, replayed or mismatched webhooks cannot mark a job delivered.
- Secrets and destination values are absent from logs, browser bundles and audit metadata.
- Retention expiry, valid deletion requests, recipient-key destruction and legal holds are tested and audited.
- Kill switches stop dispatch without disabling the dashboard or historical tests.

## Release gates

A. **Current:** local event validation and in-memory reference tests only.
B. Select and threat-model the server/database architecture; implement schema, migrations, durable transaction and worker leasing, including retention-safe audit storage.
C. Implement verified account binding, channel preferences, consent, revocation, audit and retention/deletion controls.
D. Select SMS/Telegram/email providers only after comparing South African coverage, sender rules, costs, webhook security, opt-out support and data-processing terms.
E. Run provider sandboxes and end-to-end failure/reconciliation tests.
F. Conduct an opt-in DEMO pilot. Keep LIVE notifications and all trade execution disabled unless separately reviewed and explicitly approved.

**Current truth:** no durable database, backend worker, provider integration, or message delivery is active. This document is a design gate, not a claim that delivery is implemented.
