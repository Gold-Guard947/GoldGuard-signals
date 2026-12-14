# GoldGuard MT5 Read-Only Gateway V1.0

## Purpose

This is the first technical step toward the Exness Standard MT5 production architecture: a **read-only** gateway that verifies the connected terminal/account and reads broker-reported account values, XAUUSD symbol specifications, and live Bid/Ask quotes.

**No order placement, modification, or close capability exists in this package.** It contains no HTTP server, credential handling, strategy, position sizing, or live-execution switch. Do not add these capabilities as a shortcut.

## Platform and setup

The official MetaTrader5 Python package communicates with a locally installed MetaTrader 5 terminal on Windows. Use a secured Windows VPS/host where the operator has installed the terminal and logged in through its normal UI.

1. Install a supported 64-bit Python version and the official MetaTrader 5 desktop terminal.
2. Log in to the intended Exness MT5 account using the terminal UI.
3. Confirm the exact account server and XAUUSD symbol name in the terminal. Do not assume a server name or suffix.
4. Create an isolated Python virtual environment.
5. Install dependencies: `python -m pip install -r requirements.txt`.
6. Run offline tests: `python -m unittest -v`.
7. Only after review, use the gateway from a supervised read-only diagnostic script with the exact server and login configured outside source control.

## Minimal read-only diagnostic

```python
from mt5_gateway import GatewayConfig, MT5ReadOnlyGateway, OfficialMetaTrader5Adapter

gateway = MT5ReadOnlyGateway(
    OfficialMetaTrader5Adapter(),
    GatewayConfig(
        expected_server="REPLACE_WITH_EXACT_TERMINAL_SERVER",
        expected_login=None,  # Pin the verified numeric login before operational use.
        max_quote_age_seconds=5.0,
    ),
)
try:
    gateway.connect()
    print(gateway.read_market_state("XAUUSD"))
finally:
    gateway.disconnect()
```

This example performs read-only health and data retrieval. It is not a trading bot. Replace the server placeholder with the exact value shown in MT5; never guess.

## Fail-closed behavior

- Initialization failure, terminal disconnect, disabled terminal trading permission, unexpected server/login, missing account/symbol/tick, invalid Bid/Ask, stale tick, future tick timestamp, or invalid symbol metadata raises an error.
- Configure an exact server match and pin the numeric account login before operational use.
- Tick time is interpreted as Unix epoch seconds. Broker-server timezone/DST and timestamp semantics still require separate verification.
- Successful reads do not prove the feed is suitable for trading or that the account is production-ready.
- This package does not start a network listener. Never expose MT5 directly to the public internet.

## Offline tests

Run from this directory: `python -m unittest -v`. Tests use a fake adapter and do not connect to a broker. They cover read-only health and rejection of common invalid states.

## Still required before production orders

Secure service/API design, identity and secret management, data-source validation, point-in-time news controls, risk engine, durable order state machine, idempotency, broker preflight, SL/TP verification, reconciliation, kill switches, monitoring, recovery, independent review, shadow operation, and explicit release approval. See `docs/production-auto-execution-foundation-v1.0.md`.
