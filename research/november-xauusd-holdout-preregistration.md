# GoldGuard November XAUUSD temporal holdout — pre-registration

- Registered: 2026-12-10
- Branch: `november-holdout-protocol`
- Development evidence: six-window report in `research/market-regime-six-window-validation-2026-12-10.md`
- Development feature review: `research/market-regime-feature-stability-six-window.md`
- Candidate execution: `.github/workflows/dukascopy-november-holdout.yml`
- Classification: research-only temporal holdout; no production change

## Why this test exists

The May–October development sample showed a pooled negative result (82 trades, 23 wins, 59 losses, -13R). A retrospective descriptive feature grouping suggested a minimum M15 sweep depth of 0.40 ATR as a hypothesis, but it was supported by only 16 pooled trades and did not perform uniformly in each month. It is not an established edge.

Before looking at the November outcome, this document locks the only candidate threshold to be tested. This is a chronological holdout relative to the inspected May–October windows; it is not a fully independent external replication because the candidate hypothesis was selected after reviewing development data.

## Locked dates

Two non-overlapping windows, end date exclusive UTC:

1. 2026-11-02 inclusive to 2026-11-14 exclusive.
2. 2026-11-16 inclusive to 2026-11-28 exclusive.

No other November dates may be substituted because of disappointing outcomes. Missing or incomplete provider data must be reported as a data limitation, not silently replaced.

## Locked comparison

- Baseline: unchanged GoldGuard signal logic and Backtest Engine V1.3.
- Candidate: same logic, with a minimum M15 sweep depth of **0.40 ATR** required for a BUY/SELL signal to pass.
- ATR calculation: the existing experimental implementation, using the 14 most recent M15 true-range observations at decision time.
- Threshold sweep: disabled on these holdout dates. Only the baseline and the single pre-registered candidate are compared.
- No parameter retuning, direction-specific exceptions, session filters, or post-hoc threshold substitutions.

## Fixed methodology and reporting

- Same Dukascopy Bid/Ask candle and synchronized tick data for both variants.
- Require full Bid/Ask alignment and 100% tick-derived M5 spread coverage; preserve raw spread price units and do not assume broker point size.
- Keep 0.5% nominal risk and 1:2 target framework as defined by the current engine.
- Historical news filter is not applied; this limitation must be explicit.
- Slippage and commission scenarios are illustrative, not verified Exness charges. Keep commission separate from percentage-equity performance.
- Report baseline and candidate trade counts, wins, losses, win rate, R expectancy, gross return, max drawdown, rejected signal count, and cost sensitivity per window and pooled.
- Do not sum or compound separate window returns as if they formed one continuous account curve.
- A workflow PASS indicates technical completion, not profitability.

## Decision rules

- A candidate with too few trades is inconclusive, even if its win rate is high.
- Do not approve the candidate from win rate alone. It must show a credible improvement in trade-level expectancy and drawdown without relying on one window, and remain acceptable under cost stress.
- If the two windows disagree materially, classify the result as unstable and retain the baseline.
- Any favorable outcome remains provisional until another untouched period and verified broker-specific execution assumptions are tested.
- If the candidate loses or underperforms, record the result without changing the threshold to rescue it.

## Safety boundary

No live trading, no live account connection, no automated execution, no main-branch changes. Execution readiness remains false regardless of the test result.
