# GoldGuard Production Auto-Execution Foundation V1.0

**Target:** Fully automatic real-money execution on Exness Standard MT5.
**Current state:** DESIGN / IMPLEMENTATION GATE ONLY. No broker connection, credentials, order submission, or live trading is active.
**Default execution state:** DISABLED (fail closed).

## 1. Non-negotiable operating boundary

GoldGuard is being engineered for production execution, but a production target is not proof of readiness. The live execution switch must remain disabled until every release gate in this document has objective evidence, independent review, and an explicit production-release approval.

The browser dashboard and GitHub Pages are read-only presentation surfaces. They must never connect to MT5, store broker credentials, calculate authoritative order size, or submit orders.

No real order may be sent by this repository's current signal engine. The existing `signal-engine.js` is a research prototype: it uses simplified EMA/liquidity-sweep/confirmation logic, does not validate live bid/ask quotes, does not account for broker symbol specifications, and currently labels its output `MANUAL DEMO ONLY`. It must not be relabelled as production-ready.

## 2. Target deployment topology

```text
Exness MT5 terminal (dedicated Windows VPS)
             |
      Local MT5 Gateway
      (Python service using official MetaTrader 5 terminal integration)
             |
   Authenticated private API
             |
   GoldGuard Execution Service
     |       |        |       |
  Signal  Risk Gate  Order   Audit/
  Engine  & Limits   Manager Reconciliation
     |       |        |       |
 Market   Account &  MT5     Durable DB
 Data     Symbol     Bridge  + Outbox
          Specs
             |
     Notifications (SMS / Telegram / Email)
             |
      Read-only Web Dashboard
```

The MT5 terminal and gateway must run on a secured, always-on Windows host/VPS in the same controlled environment. GitHub Pages must not host the gateway or secrets. The service must use a private authenticated channel, TLS, strict network allowlists, service identity, and short-lived credentials where supported.

The MetaTrader 5 Python integration is a terminal bridge, not a cloud broker API. The terminal must be installed, logged into the intended Exness account, connected, and independently checked before trading. The system must verify account login identity, broker/server, account currency, account trade permissions, terminal connection, symbol availability and trading session at runtime. Never infer the account type from a display label.

## 3. Execution lifecycle

1. Acquire timestamped live Bid/Ask quotes and source metadata.
2. Validate feed freshness, symbol mapping, session state, spread, price precision and quote sanity.
3. Build closed-candle H1/M15/M5 inputs; never use an unfinished candle as a confirmed signal.
4. Run strategy and news/calendar gates. Missing, stale or uncertain news status means WAIT.
5. Produce a signed, immutable signal intent with unique id, expiry, strategy/data versions and exact quote snapshot.
6. Risk service independently reads current account equity, free margin, symbol tick size/value, contract size, volume min/max/step, stops level, freeze level, and account currency.
7. Calculate volume from cash risk and actual stop distance using broker symbol metadata. Round volume down to the valid step. Reject if minimum volume exceeds risk cap, metadata is missing, or projected loss including costs exceeds the cap.
8. Apply portfolio, daily-loss, drawdown, exposure, spread, slippage, cooldown and duplicate-intent controls.
9. Run broker-side preflight/order-check where supported. Reconcile returned margin, order constraints and execution mode.
10. Submit one idempotently tracked order request. A timeout is an ambiguous state: reconcile orders, deals and positions before any retry. Never blindly resubmit.
11. Verify the resulting broker order/deal/position, actual fill price, actual volume, SL/TP presence and deviation from requested values.
12. If protective SL/TP cannot be confirmed, invoke the emergency policy: attempt a safe protective modification/close according to tested broker behavior, raise a critical alert, and latch the global kill switch if protection remains uncertain.
13. Monitor position lifecycle, broker stop execution, partial fills, rejections, disconnects and manual intervention.
14. Persist immutable request/response snapshots with secrets and personal data redacted. Reconcile internal state against MT5 positions/orders/deals after restart and periodically.

## 4. Risk controls — initial hard limits

These are proposed conservative engineering defaults, not a promise of loss limitation and not yet broker-validated:

- Per-trade planned risk ceiling: 0.5% of current account equity, inclusive of estimated spread, commission, swap allowance and slippage buffer.
- One open XAUUSD position at a time until portfolio behavior is separately validated.
- No averaging down, martingale, grid, recovery sizing or automatic lot escalation.
- No new entries when daily realized plus floating loss reaches a configurable 1.0% equity stop; latch until a human resets after review.
- No new entries after a 3.0% peak-to-trough account equity drawdown; latch and require investigation.
- Maximum spread, slippage, quote age, order deviation, margin usage and trade frequency must be explicit, instrumented and tested; missing thresholds block release.
- Position sizing always rounds down. If the smallest permitted volume breaches the risk ceiling, reject the trade.
- Stop-loss must be accepted and confirmed by the broker. A client-side-only stop is not an acceptable production substitute.
- No trading during configured high-impact event windows; calendar unavailable, stale, or timezone-ambiguous means WAIT.
- Daily loss and drawdown latches must survive service restart and database recovery.
- Global kill switch and per-symbol kill switch must block new orders immediately. A separate, reviewed emergency procedure governs existing open positions.

Changing any risk limit requires versioned configuration, regression tests, audit record and explicit approval. Do not increase limits automatically after losses.

## 5. Idempotency and recovery

- Every signal intent, order request and broker transaction has a stable unique identifier.
- Persist intent and state transition before external side effects.
- Use a transactional outbox for notifications and durable execution command journal for orders.
- Never equate an API timeout with a rejected order. Reconcile broker state before retry.
- On restart, enter RECOVERY / NO-NEW-ORDERS; fetch positions, orders, deals and account state; reconcile every unresolved request; then require health checks before resuming.
- Detect manual trades and external account changes. Default policy is to pause new GoldGuard entries and alert rather than silently manage unknown positions.
- Use monotonic state transitions, bounded retries, leases/fencing for workers, and append-only audit events.
- Record broker server time and UTC receipt time separately until timezone semantics are independently established.

## 6. Security and operational controls

- Broker credentials are entered only into the secured MT5 terminal / secret manager on the private execution host. Never commit them to Git, expose them in browser code, send them through chat, or store them in GitHub Actions artifacts.
- Use a dedicated trading account with only the required funds; do not use the user's everyday savings or funds needed for living expenses.
- Restrict VPS login, firewall, API access and outbound network routes. Patch OS and terminal; use encrypted backups and monitored disk capacity.
- Separate read-only dashboard, signal service, risk service, execution service and notification workers.
- Require MFA for human administration, least privilege for service identities, secret rotation and audited emergency access.
- Notifications never authorize an order. A delivery failure must not change execution state.
- Dashboard must display account identity (masked), connection state, mode, last quote age, last reconciliation, kill-switch state, open positions, actual fills and errors without exposing credentials.
- Provide a prominent remote kill switch with authenticated operator action and a physical/host-side fallback.
- Define POPIA-compliant purpose, consent, retention, deletion and incident procedures before collecting phone/email/Telegram destinations.

## 7. Required release gates

### Gate A — strategy evidence (BLOCKED)
- Replace research-only signal prototype with a formally specified, versioned strategy.
- Remove look-ahead bias; use only completed bars and point-in-time economic calendar data.
- Verify out-of-sample and walk-forward methodology, adequate trade sample, expectancy, profit factor, max drawdown, tail losses, stability by session/regime and sensitivity to costs.
- Report gross and net results only when spread, commission, swap, slippage and currency conversions are supported by verified data.
- Independently review source code and reproduce results from raw immutable inputs.

### Gate B — market data and calendar (BLOCKED)
- Verify live and historical provider identity, timestamp timezone/DST, candle open/close convention, Bid/Ask basis, symbol mapping, point/tick semantics, spread units and missing-data behavior.
- Cross-check live quotes and overlapping historical samples against the intended Exness MT5 account.
- Implement fail-closed stale-feed, outlier, gap, duplicate and disagreement checks.
- Verify economic calendar provider, event timestamps/timezones, impact classifications and outage behavior.

### Gate C — broker/account specification (BLOCKED)
- Confirm the user's actual Exness entity, MT5 server, account login, Standard account type, account currency, leverage, permissions and XAUUSD symbol name/suffix from the connected terminal.
- Read and validate live symbol contract/tick/volume/stops/freeze specifications from MT5; do not hardcode assumptions.
- Verify order filling modes, hedging/netting behavior, execution mode, trading sessions, stop handling, partial fills, commission, swap and margin calculations.
- Confirm account is dedicated and funded only with an amount the user can afford to lose.

### Gate D — execution service and safety (NOT IMPLEMENTED)
- Build authenticated MT5 gateway, risk service, order state machine, persistent journal, reconciliation, kill switches and monitoring.
- Test disconnects, stale quotes, spread spikes, rejected/partial orders, slippage, requotes, ambiguous timeouts, duplicate messages, restart recovery, clock drift, database outage and broker maintenance.
- Prove broker-side SL/TP placement and emergency behavior in controlled tests.
- Independent code/security review; secrets scan; penetration and access-control review.

### Gate E — shadow mode (NOT STARTED)
- Run live market analysis without sending orders.
- Compare every hypothetical order and risk calculation against actual MT5 quotes/specifications.
- Observe across different market sessions and volatile events; reconcile all generated intents.
- No real orders in this phase.

### Gate F — controlled production release (LOCKED)
- Require written evidence that Gates A–E passed, a risk review, operational runbook, tested kill switch, backup/recovery plan, and explicit final release approval.
- Start with a separately agreed small capital allocation and the same or lower risk caps; no automatic scaling.
- Enable only XAUUSD initially. All other symbols disabled.
- Any failed health check, unresolved broker state, data uncertainty, or risk-limit breach disables new orders automatically.

## 8. Current repository facts and immediate next work

- Current default branch is `main`; latest verified commit at plan creation: `50c584c7a147aa13af58fc95bc73d2a646f8fc76`.
- Automated software test suite recently reported 207/207 passing across 13 suites. This validates code tests only, not market data, profitability, broker execution or production readiness.
- `signal-engine.js` is explicitly a research prototype and outputs `MANUAL DEMO ONLY`.
- `backtest-engine.js` is historical simulation only.
- `notification-event.js` rejects LIVE mode.
- Market-data provider validation remains blocked; timezone, candle timestamp convention, price basis and Exness equivalence are unresolved.
- The persistent notification outbox architecture is not a broker execution engine.
- No MT5 gateway, production execution service, provider integration, live account connection or order placement is currently implemented.

Immediate implementation order:
1. Define typed contracts and state machines for quote snapshots, signal intents, risk decisions, order requests, broker acknowledgements, fills and reconciliation.
2. Build deterministic unit/integration tests with a fake MT5 adapter; fake adapter must be impossible to confuse with production.
3. Build read-only MT5 account/symbol/quote health adapter first; it must not expose an order-send function.
4. Complete data and strategy gates before introducing a separately permissioned order-send capability.
5. Add execution capability only after independent safety review; keep it disabled by default in all environments.

## 9. Explicit status vocabulary

- `RESEARCH`: historical code and analysis only.
- `SHADOW`: live feed, no orders.
- `ARMED`: all gates passed, authenticated operator has enabled the service, but no order is currently being sent.
- `LIVE`: real broker orders may be sent under approved controls.
- `HALTED`: no new orders; recovery and operator review required.

A dashboard label is not proof of actual broker state. Display mode only from the execution service's signed, reconciled state. Until a verified production release, the only truthful state is `RESEARCH` or `SHADOW`; `LIVE` must be unavailable.
