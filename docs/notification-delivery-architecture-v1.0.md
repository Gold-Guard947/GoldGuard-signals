# GoldGuard Signals — Notification Delivery Architecture V1.0

**Status: architecture and local contract only. No provider is connected and no messages are sent.**

## Operating boundary
- Historical / preview mode remains separate from DEMO and LIVE.
- LIVE mode is disabled and rejected by the notification contract.
- A notification is a copy of a validated event, not proof that a signal remains valid.
- No broker login, order placement, account credentials or automatic trade execution.
- Missing or unverified prices are never invented.
- Provider outages must not stop signal analysis or dashboard updates.

## Architecture

```text
Validated Signal Event
        |
        v
Eligibility Gate -> Immutable Event -> Durable Outbox
        |                              |
        v                              v
Preferences + Consent Resolver -> Channel Workers
                                  |      |      |
                                 SMS  Telegram Email
                                  |      |      |
                                  +------+------+
                                         |
                               Receipts + Audit Log
                                         |
                               Dashboard Notification History
```

The signal engine never calls a messaging provider directly. Independent workers deliver outbox events. The first implementation is a pure local contract with fake adapters only.

## Canonical event
Each immutable event contains: unique eventId, eventType, signalId, symbol, direction, mode, createdAt, expiresAt, entry, stopLoss, takeProfit, riskPercent, rewardRiskRatio, sourceVersion and validationState.

Reject missing identifiers, invalid timestamps, unknown modes, invalid prices, invalid risk values, non-positive reward/risk, or expired events. Event IDs are idempotency keys.

## Consent and preferences
- SMS destination must be verified in E.164 format with explicit opt-in.
- Telegram requires a verified bot-chat binding and explicit opt-in.
- Email address must be verified with explicit opt-in.
- Each channel is independently enabled/disabled; revocation overrides all prior consent.
- Record consent timestamp, source, policy version and revocation timestamp.
- SMS must support provider-compliant STOP/HELP handling.
- Never ask for recipient details in the public dashboard until secure account and consent handling exist.

## Delivery reliability
- Durable outbox; unique constraint on (eventId, channel, recipientId).
- Per-channel states: PENDING, SENT, DELIVERED, FAILED, SUPPRESSED, EXPIRED.
- Bounded exponential retry with jitter for transient errors only.
- No retry for invalid destinations, revoked consent or permanent provider failures.
- Recheck consent and expiry immediately before dispatch.
- Authenticate provider callbacks and reconcile provider message IDs.
- Delivery receipts do not prove the recipient read or acted on a message.

## Message contents
Every eligible signal alert includes GoldGuard identity, explicit DEMO label, symbol, direction, validated entry/SL/TP, configured risk and R:R, created/expiry times with timezone, signal ID, dashboard link and “manual review required; no trade is placed automatically”. Never send stale, cancelled, superseded or expired alerts. WAIT is not a trade alert.

## Security and privacy
- Provider credentials stay server-side in secret storage; never in Git, browser code, GitHub Pages or mobile storage.
- Encrypt recipient data in transit and at rest; redact it from logs.
- Least privilege, credential rotation, rate limits, spend limits and global/per-channel kill switches.
- Define retention/deletion policy and complete a South African POPIA review before processing real recipient data.

## Provider-neutral adapters
Keep provider code behind SMS, Telegram and email interfaces. No provider selected in this version. Compare South African coverage, sender-ID rules, pricing, webhook security, data-processing terms and opt-out support before selection.

## Release phases
A. Local schema, validation, templates, idempotency and fake-adapter tests.
B. Verified account binding, preferences, consent, revocation and audit.
C. Provider sandbox with secret storage, signed callbacks, retries and suppression.
D. Opt-in DEMO pilot with expiry/cancellation checks and end-to-end reconciliation.
E. Production review only after data-provider, strategy, security and privacy gates; LIVE stays disabled until explicit approval.

**Current status:** architecture only. No SMS, Telegram or email connection exists; no messages are being sent.
