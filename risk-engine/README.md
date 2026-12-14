# GoldGuard Independent Risk Engine V1.0

## Scope

Pure, offline position-sizing and pre-trade risk calculation. This module does not connect to MT5, persist daily state, create orders, modify positions, or send anything to a broker.

## Required trusted inputs

- Current account equity and free margin from a fresh, identity-verified MT5 account snapshot.
- Account currency.
- Day-start equity and high-watermark equity from a durable, audited state store with documented broker-day reset/time-zone policy.
- Existing open risk, calculated from verified open positions and protective stops.
- Exact broker symbol, tick size, loss-side tick value per lot in account currency, volume min/max/step, point and minimum stop distance.
- Per-lot margin estimate from broker-side `order_calc_margin` for the proposed order.
- Round-turn commission per lot and slippage reserve, both in account currency.

If any input is missing, stale, inconsistent, or not in the account currency, upstream integration must reject the proposal. Never infer Exness XAUUSD contract details from a generic example.

## Rules

- Per-trade planned loss is capped at 0.5% of current equity.
- Daily loss and maximum drawdown limits are explicit policy inputs (current defaults are conservative placeholders of 1% and 3%; they require formal review and are not broker guarantees).
- Existing open risk consumes the available per-trade risk budget.
- Estimated stop loss includes tick-value loss, round-turn commission and configured slippage reserve.
- Volume is rounded down to the broker's volume step. If below minimum, reject; never round up.
- Broker stop-distance and free-margin constraints are checked.
- Decimal arithmetic is used for sizing.

## Important limitations

The risk engine is a calculation library only. It does not yet obtain the trusted state above, persist loss counters, verify order fill prices, account for every possible conversion/fee/slippage event, or enforce controls at an execution boundary. A calculated decision is not an order authorization. No live trading is enabled.
