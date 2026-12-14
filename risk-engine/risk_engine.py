"""Independent, fail-closed position-risk calculator.

Pure calculation only: no MT5 calls, persistence, order submission, or network.
All monetary inputs and tick values must already be verified in account currency.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_FLOOR
from typing import Literal


class RiskRejected(ValueError):
    """A proposed trade cannot pass the configured risk policy."""


def _d(value, name: str, *, allow_zero: bool = False) -> Decimal:
    try:
        result = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise RiskRejected(f"{name} is missing or not numeric") from exc
    if not result.is_finite() or (result < 0 if allow_zero else result <= 0):
        raise RiskRejected(f"{name} must be {'non-negative' if allow_zero else 'positive'} and finite")
    return result


@dataclass(frozen=True)
class RiskPolicy:
    max_risk_fraction: Decimal = Decimal("0.005")
    daily_loss_limit_fraction: Decimal = Decimal("0.01")
    max_drawdown_fraction: Decimal = Decimal("0.03")

    def __post_init__(self):
        for name in ("max_risk_fraction", "daily_loss_limit_fraction", "max_drawdown_fraction"):
            value = _d(getattr(self, name), name)
            if value > 1:
                raise RiskRejected(f"{name} cannot exceed 1 (100%)")
        if self.max_risk_fraction > Decimal("0.005"):
            raise RiskRejected("Per-trade risk policy cannot exceed the 0.5% project ceiling")


@dataclass(frozen=True)
class AccountRiskState:
    currency: str
    equity: Decimal
    day_start_equity: Decimal
    high_watermark_equity: Decimal
    free_margin: Decimal
    existing_open_risk: Decimal = Decimal("0")
    daily_loss_limit_fraction: Decimal | None = None


@dataclass(frozen=True)
class BrokerRiskSpec:
    symbol: str
    account_currency: str
    tick_size: Decimal
    tick_value_loss_per_lot: Decimal
    volume_min: Decimal
    volume_max: Decimal
    volume_step: Decimal
    stops_level_points: int
    point: Decimal
    # Returned by broker-side order_calc_margin for one lot, in account currency.
    margin_per_lot: Decimal


@dataclass(frozen=True)
class TradeProposal:
    side: Literal["BUY", "SELL"]
    entry_price: Decimal
    stop_price: Decimal
    commission_round_turn_per_lot: Decimal
    slippage_reserve_ticks: Decimal = Decimal("0")


@dataclass(frozen=True)
class RiskDecision:
    accepted: bool
    symbol: str
    side: str
    volume_lots: Decimal
    equity: Decimal
    risk_budget: Decimal
    estimated_loss_at_stop: Decimal
    estimated_margin: Decimal
    account_currency: str
    stop_distance_price: Decimal
    reason: str


def calculate_position_size(
    account: AccountRiskState,
    broker: BrokerRiskSpec,
    proposal: TradeProposal,
    policy: RiskPolicy = RiskPolicy(),
) -> RiskDecision:
    """Return a bounded volume decision or raise RiskRejected.

    Tick value must be the broker's loss-side tick value in account currency.
    Commission must be a verified round-turn cost in account currency per lot.
    Margin per lot must come from broker-side margin calculation, not a guess.
    """
    if not account.currency or account.currency != broker.account_currency:
        raise RiskRejected("Account and broker risk-spec currencies do not match")
    if not broker.symbol or not broker.symbol.strip():
        raise RiskRejected("Exact broker symbol is required")
    if proposal.side not in ("BUY", "SELL"):
        raise RiskRejected("Trade side must be BUY or SELL")

    equity = _d(account.equity, "equity")
    day_start = _d(account.day_start_equity, "day_start_equity")
    high_watermark = _d(account.high_watermark_equity, "high_watermark_equity")
    open_risk = _d(account.existing_open_risk, "existing_open_risk", allow_zero=True)
    tick_size = _d(broker.tick_size, "tick_size")
    tick_value = _d(broker.tick_value_loss_per_lot, "tick_value_loss_per_lot")
    volume_min = _d(broker.volume_min, "volume_min")
    volume_max = _d(broker.volume_max, "volume_max")
    volume_step = _d(broker.volume_step, "volume_step")
    point = _d(broker.point, "point")
    margin_per_lot = _d(broker.margin_per_lot, "margin_per_lot")
    commission = _d(proposal.commission_round_turn_per_lot, "commission_round_turn_per_lot", allow_zero=True)
    slippage_ticks = _d(proposal.slippage_reserve_ticks, "slippage_reserve_ticks", allow_zero=True)
    entry = _d(proposal.entry_price, "entry_price")
    stop = _d(proposal.stop_price, "stop_price")

    if volume_min > volume_max or volume_step <= 0:
        raise RiskRejected("Broker volume limits are inconsistent")
    if broker.stops_level_points < 0:
        raise RiskRejected("Broker stop-level metadata is invalid")
    stop_distance = abs(entry - stop)
    if stop_distance == 0:
        raise RiskRejected("Stop-loss distance must be positive")
    if proposal.side == "BUY" and stop >= entry:
        raise RiskRejected("BUY stop-loss must be below entry")
    if proposal.side == "SELL" and stop <= entry:
        raise RiskRejected("SELL stop-loss must be above entry")
    if stop_distance < Decimal(broker.stops_level_points) * point:
        raise RiskRejected("Stop-loss violates broker minimum stop distance")

    daily_limit = _d(policy.daily_loss_limit_fraction, "daily_loss_limit_fraction")
    drawdown_limit = _d(policy.max_drawdown_fraction, "max_drawdown_fraction")
    if account.daily_loss_limit_fraction is not None:
        daily_limit = min(daily_limit, _d(account.daily_loss_limit_fraction, "account daily loss limit"))
    daily_loss = max(Decimal("0"), day_start - equity)
    drawdown = max(Decimal("0"), high_watermark - equity)
    if daily_loss >= day_start * daily_limit:
        raise RiskRejected("Daily loss limit reached; new trades blocked")
    if drawdown >= high_watermark * drawdown_limit:
        raise RiskRejected("Maximum drawdown limit reached; new trades blocked")

    risk_budget = equity * _d(policy.max_risk_fraction, "max_risk_fraction")
    available_risk = risk_budget - open_risk
    if available_risk <= 0:
        raise RiskRejected("Existing open risk has consumed the per-trade risk budget")

    stop_ticks = stop_distance / tick_size
    slippage_cost = slippage_ticks * tick_value
    loss_per_lot = stop_ticks * tick_value + commission + slippage_cost
    if loss_per_lot <= 0:
        raise RiskRejected("Estimated loss per lot is invalid")

    raw_volume = available_risk / loss_per_lot
    steps = (raw_volume / volume_step).to_integral_value(rounding=ROUND_FLOOR)
    volume = steps * volume_step
    if volume < volume_min:
        raise RiskRejected("Safe position size is below broker minimum volume; trade rejected")
    if volume > volume_max:
        volume = (volume_max / volume_step).to_integral_value(rounding=ROUND_FLOOR) * volume_step
    if volume < volume_min:
        raise RiskRejected("No valid broker volume remains after rounding down")

    estimated_loss = volume * loss_per_lot
    if estimated_loss > available_risk or estimated_loss > risk_budget:
        raise RiskRejected("Rounded volume exceeds permitted risk budget")
    estimated_margin = volume * margin_per_lot
    if estimated_margin > _d(getattr(account, "free_margin", None), "free_margin"):
        raise RiskRejected("Estimated margin exceeds verified free margin")

    return RiskDecision(
        accepted=True,
        symbol=broker.symbol,
        side=proposal.side,
        volume_lots=volume,
        equity=equity,
        risk_budget=risk_budget,
        estimated_loss_at_stop=estimated_loss,
        estimated_margin=estimated_margin,
        account_currency=account.currency,
        stop_distance_price=stop_distance,
        reason="PASS: calculated volume is within configured risk and broker constraints; no order was sent",
    )
