# GoldGuard Execution Accounting Audit — 2026-12-10

Branch: `strategy-family-dev-comparison`  
Scope: review of `execution-cost.js`, `backtest-engine.js`, and the strategy-family replay harness.  
Status: research-only audit; no production logic changed.

## Confirmed implementation facts

1. The replay configuration fixes `lots: 0.01` for every trade.
2. The engine applies a nominal `RISK_PERCENT = 0.5` and `REWARD_RISK_RATIO = 2` to the R-multiple/equity calculation.
3. Entry and exit commission are calculated in the configured commission currency and accumulated in `executionCosts.commissionTotal`.
4. Monetary commission is not deducted from equity. When commission is nonzero, the engine reports `netReturnPercent: null`, `netWinRate: null`, and `performanceStatus: GROSS_ONLY_COMMISSION_NOT_CONVERTED`.
5. The current strategy-family harness uses `commissionPerLot: 0` as an explicitly unverified placeholder and marks commission excluded.
6. The strategy-family comparison's reported R is price-cost adjusted for historical spread and configured slippage, but is not commission-net.

## Important accounting limitation

A fixed 0.01 lot size and a separately imposed 0.5% R-risk multiplier do not establish that each simulated trade actually risks 0.5% of account equity. The engine does not yet size lots from stop distance, contract size, tick size/value, account currency, and currency conversion. Therefore it is not mathematically sound to subtract a USD commission from the current R/equity curve or to label its results net of commission.

The correct next step is not to guess an Exness fee or insert an arbitrary commission-per-lot value. Build and test an explicit instrument/account-aware position-sizing and cost conversion layer.

## Required inputs before monetary net performance can be claimed

- Account currency and starting equity.
- Symbol contract size and lot increment/minimum/maximum.
- Tick size and tick value (or an independently verified contract-value formula).
- Stop distance in price units at the actual simulated fill.
- Lot size calculated so initial stop risk equals the configured risk fraction, subject to broker volume constraints.
- Commission rate, currency, and whether it is per side or round turn, verified against the exact account type and symbol schedule.
- FX conversion rate and timestamp when commission currency differs from account currency.
- Spread and slippage applied once to the correct Bid/Ask execution side.
- Explicit handling of gaps, partial fills, rejected volume, and rounding.

## Required tests

1. BUY and SELL risk sizing for the same stop distance.
2. Different stop distances produce different volume while preserving the same intended cash risk, before volume-step rounding.
3. Volume minimum/maximum and step rounding never silently exceed configured risk.
4. Commission charged once per side or once round-turn, never both.
5. Same-currency commission conversion is identity; cross-currency conversion requires an explicit rate.
6. Missing contract/FX inputs fail closed and leave net performance unavailable.
7. Trade-level gross P/L, commission, net P/L, risk cash, and net R reconcile arithmetically.
8. Portfolio equity and drawdown are computed from net P/L after all verified costs.

## Development comparison run

An expanded 11-window comparison has been started in GitHub Actions:
[Run #6](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48502744210).

It contains six 2025 windows already used in earlier baseline diagnostics and five 2026 windows already used in development / holdout diagnostics. Consequently, this is a broader development comparison, not an untouched holdout. Its purpose is to test whether family-level behavior is stable across additional windows, not to claim out-of-sample confirmation.

## Decision

- Keep the fixed-lot comparison labelled exploratory and commission-excluded.
- Do not state that 0.5% account risk is actually enforced by the current fixed-lot replay.
- Do not use guessed Exness Standard commission or contract specifications.
- Do not promote a strategy or modify `main`.
- Implement a separate, independently tested risk-sizing/accounting module before any net profitability claim.
