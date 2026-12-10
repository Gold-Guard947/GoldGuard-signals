# Backtest Net-Accounting Integration Audit

Date: 2026-12-10
Branch: trade-accounting-research
Status: Audit only; no production integration approved.

## Verified test baseline

- Trade accounting module: 18/18 tests passed.
- Portfolio ledger module: 13/13 tests passed.
- Successful workflow run: 48523113250.
- Verified commit: ca86c9764c8f34cd7b32b50e12554fa1d65ab163.

## Critical findings in Backtest Engine V1.2

The current engine is not yet a monetary, net-of-cost backtest:

1. Equity starts at a normalized 100 and compounds by fixed 0.5% of equity using the price-based R multiple. Lot size does not determine monetary P/L.
2. Entry and exit commission are accumulated and reported separately. They are not deducted from equity.
3. When commission is non-zero, netReturnPercent and netWinRate are deliberately null and performanceStatus is GROSS_ONLY_COMMISSION_NOT_CONVERTED. This is honest labeling, but it means the portfolio ledger cannot yet consume engine trade results as verified net P/L.
4. Trade records currently contain prices, R multiple, commission amounts/currency, and execution details, but do not include a verified account-currency gross P/L, commission conversion, net P/L, or verified cash risk.
5. The current fixed lots value is used for commission calculation only. It is not calculated from account equity, stop distance, tick value, contract size, or broker volume constraints.
6. The engine currently calculates maximum drawdown from the fixed-risk normalized equity curve. That is not the same as account-currency drawdown after commission.
7. Open trades are excluded from closed-trade statistics; any integrated portfolio report must preserve and clearly disclose this behavior.

## Integration blockers

Do not connect the portfolio ledger directly to the current engine output until each closed trade has:
- executable entry and exit fills with spread/slippage applied exactly once;
- verified instrument tick size and tick value (or a validated contract-value calculation);
- validated lot size and broker volume constraints;
- commission amount and explicit conversion into account currency;
- gross P/L, net P/L, and actual planned cash risk in account currency;
- a stable chronological sequence and explicit treatment of open/unfilled trades.

The ledger must reject any trade without verified account-currency net P/L. It must not silently treat missing commission conversion as zero.

## Required implementation sequence

1. Define and test an explicit XAUUSD instrument specification contract. Do not assume Exness Standard specifications from a profile label.
2. Add risk-based sizing from equity, stop distance, tick value, and broker min/max/step; reject incomplete specifications.
3. Convert engine fills and commission into account-currency trade accounting records.
4. Deduct commission exactly once and calculate net R from actual cash risk.
5. Feed only verified chronological net trade results into the portfolio ledger.
6. Reconcile trade-level sums to portfolio ending equity and drawdown.
7. Add regression tests for BUY/SELL, gap fills, spread/slippage, commission currency conversion, partial/missing inputs, zero commission, and equity depletion.
8. Re-run historical comparisons only after reconciliation tests pass; label the output net only when all monetary inputs are verified.

## Safety boundary

Historical research only. No live account connection, signal delivery, order placement, or automated execution is introduced by this audit. No changes to main are authorized by this document.
