import unittest
from decimal import Decimal as D

from risk_engine import (
    AccountRiskState, BrokerRiskSpec, RiskPolicy, RiskRejected,
    TradeProposal, calculate_position_size,
)


def fixtures(**account_overrides):
    account = AccountRiskState(
        currency="USD", equity=D("10000"), day_start_equity=D("10000"),
        high_watermark_equity=D("10000"), existing_open_risk=D("0"),
        free_margin=D("9000"),
    )
    account = AccountRiskState(**{**account.__dict__, **account_overrides})
    broker = BrokerRiskSpec(
        symbol="XAUUSD", account_currency="USD", tick_size=D("0.01"),
        tick_value_loss_per_lot=D("1.00"), volume_min=D("0.01"),
        volume_max=D("100"), volume_step=D("0.01"), stops_level_points=10,
        point=D("0.01"), margin_per_lot=D("500"),
    )
    proposal = TradeProposal(
        side="BUY", entry_price=D("2000"), stop_price=D("1990"),
        commission_round_turn_per_lot=D("7"), slippage_reserve_ticks=D("2"),
    )
    return account, broker, proposal


class RiskEngineTests(unittest.TestCase):
    def test_sizes_from_equity_and_never_exceeds_half_percent(self):
        account, broker, proposal = fixtures()
        result = calculate_position_size(account, broker, proposal)
        self.assertTrue(result.accepted)
        self.assertLessEqual(result.estimated_loss_at_stop, D("50"))
        self.assertEqual(result.risk_budget, D("50"))

    def test_rounds_volume_down_to_broker_step(self):
        account, broker, proposal = fixtures()
        result = calculate_position_size(account, broker, proposal)
        self.assertEqual(result.volume_lots % broker.volume_step, D("0"))

    def test_rejects_volume_below_broker_minimum_instead_of_rounding_up(self):
        account, broker, proposal = fixtures(equity=D("100"), day_start_equity=D("100"), high_watermark_equity=D("100"))
        with self.assertRaisesRegex(RiskRejected, "below broker minimum"):
            calculate_position_size(account, broker, proposal)

    def test_rejects_daily_loss_limit(self):
        account, broker, proposal = fixtures(equity=D("9899"))
        with self.assertRaisesRegex(RiskRejected, "Daily loss limit"):
            calculate_position_size(account, broker, proposal)

    def test_rejects_maximum_drawdown(self):
        account, broker, proposal = fixtures(equity=D("9699"), day_start_equity=D("9699"))
        with self.assertRaisesRegex(RiskRejected, "drawdown"):
            calculate_position_size(account, broker, proposal)

    def test_rejects_currency_mismatch(self):
        account, broker, proposal = fixtures()
        broker = BrokerRiskSpec(**{**broker.__dict__, "account_currency": "EUR"})
        with self.assertRaisesRegex(RiskRejected, "currencies"):
            calculate_position_size(account, broker, proposal)

    def test_rejects_invalid_stop_direction(self):
        account, broker, proposal = fixtures()
        proposal = TradeProposal("BUY", D("2000"), D("2001"), D("7"))
        with self.assertRaisesRegex(RiskRejected, "below entry"):
            calculate_position_size(account, broker, proposal)

    def test_rejects_stop_inside_broker_minimum(self):
        account, broker, proposal = fixtures()
        proposal = TradeProposal("BUY", D("2000"), D("1999.95"), D("7"))
        with self.assertRaisesRegex(RiskRejected, "minimum stop"):
            calculate_position_size(account, broker, proposal)

    def test_existing_open_risk_reduces_available_budget(self):
        account, broker, proposal = fixtures(existing_open_risk=D("20"))
        result = calculate_position_size(account, broker, proposal)
        self.assertLessEqual(result.estimated_loss_at_stop, D("30"))

    def test_rejects_when_open_risk_consumes_budget(self):
        account, broker, proposal = fixtures(existing_open_risk=D("50"))
        with self.assertRaisesRegex(RiskRejected, "consumed"):
            calculate_position_size(account, broker, proposal)

    def test_rejects_insufficient_free_margin(self):
        account, broker, proposal = fixtures(free_margin=D("1"))
        with self.assertRaisesRegex(RiskRejected, "free margin"):
            calculate_position_size(account, broker, proposal)

    def test_policy_cannot_exceed_project_risk_ceiling(self):
        with self.assertRaisesRegex(RiskRejected, "0.5%"):
            RiskPolicy(max_risk_fraction=D("0.01"))

    def test_rejects_non_finite_market_inputs(self):
        account, broker, proposal = fixtures()
        broker = BrokerRiskSpec(**{**broker.__dict__, "tick_value_loss_per_lot": D("NaN")})
        with self.assertRaises(RiskRejected):
            calculate_position_size(account, broker, proposal)

    def test_sell_position_uses_stop_above_entry(self):
        account, broker, proposal = fixtures()
        proposal = TradeProposal("SELL", D("2000"), D("2010"), D("7"), D("2"))
        result = calculate_position_size(account, broker, proposal)
        self.assertTrue(result.accepted)


if __name__ == "__main__":
    unittest.main(verbosity=2)
