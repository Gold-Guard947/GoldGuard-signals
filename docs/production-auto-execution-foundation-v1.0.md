# GoldGuard Production Auto-Execution Foundation V1.0

## Status and scope

This document defines the staged architecture for a future Exness Standard MT5 integration. The current MT5 gateway is read-only. No real-money order placement is implemented or authorized by this milestone.

## Deployment model

- iPhone: dashboard access, operational visibility, and SMS/Telegram/email notifications.
- Secured Windows VPS: Windows MT5 desktop terminal and the local GoldGuard execution service.
- Exness MT5: broker account, broker-reported account state, symbol metadata, quotes, and (only after a separately approved release) order execution.
- GitHub: source control, automated tests, reviewed releases, and deployment records.

A VPS is not a substitute for security controls. Restrict remote access, enable multi-factor authentication where available, apply operating-system updates, use least privilege, and never expose the MT5 terminal or an unauthenticated control API to the public internet.

## Required implementation stages

1. **Read-only connectivity:** verify terminal connection, exact broker server, pinned numeric account login, account currency/equity, exact XAUUSD symbol metadata, and fresh Bid/Ask quotes.
2. **Independent risk engine:** calculate risk from current equity, enforce the configured 0.5% per-trade ceiling, validate stop distance, broker tick size/value, volume minimum/maximum/step, margin availability, daily loss and drawdown limits. Reject any order whose loss cannot be bounded or whose size cannot be calculated from verified broker data.
3. **Order lifecycle:** durable intent records, unique idempotency keys, explicit state transitions, broker preflight, accepted/rejected/partial-fill handling, SL/TP verification, and restart-safe reconciliation.
4. **Protection and operations:** independent kill switch, stale-feed and disconnect shutdown, duplicate-order prevention, clock monitoring, audit logs, alerting, backup and recovery procedures.
5. **Shadow operation:** run the complete signal/risk/order-decision pipeline without sending orders. Compare every hypothetical decision with broker data and verify limits, failure handling, and reconciliation.
6. **Release review:** independent code review, documented test evidence, operational runbook, explicit risk acceptance, and a separate manual production-release approval.

## Non-negotiable risk rules

- The 0.5% figure is a maximum planned risk, not a promise or guarantee of the realized loss.
- Position size must be derived from live verified account equity and the broker's actual XAUUSD contract/tick specifications; never hard-code a generic gold contract assumption.
- Round volume down to the broker's permitted volume step. If the resulting size is below the broker minimum, reject the trade; never round up to force an order.
- Include spread, commissions, slippage assumptions, stop distance, and currency conversion where applicable.
- Reject non-finite, missing, stale, inconsistent, or unverifiable inputs.
- Enforce daily loss and maximum drawdown limits using a durable source of truth and a clearly defined reset/time-zone policy.
- A stop-loss request does not guarantee the exact exit price during gaps or fast markets.
- A kill switch must block new orders and define safe handling of existing positions; it must not silently assume that closing a position is always safer or possible.

## Secret and account handling

Never place MT5 passwords, investor passwords, API tokens, VPS credentials, or unmasked account identifiers in source code, commits, screenshots, logs, or ChatGPT messages. Use a protected secret store on the Windows host and verify account identity locally. The read-only gateway deliberately accepts no password.

## Current release gate

**Current capability: read-only diagnostics only.** No strategy-to-order bridge or order-send method is present. Passing offline unit tests proves only the tested software behavior against fakes; it does not prove broker connectivity, profitability, live execution safety, or readiness for real funds.
