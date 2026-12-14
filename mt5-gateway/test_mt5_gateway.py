"""Offline unit tests for the read-only MT5 gateway; no broker connection required."""
import time
import unittest
from types import SimpleNamespace

from mt5_gateway import GatewayConfig, MT5ReadOnlyError, MT5ReadOnlyGateway


def good_account(**overrides):
    data = dict(login=12345678, server="Exness-MT5Trial", currency="USD",
                equity=1000.0, balance=1000.0, margin_free=900.0,
                trade_allowed=True, trade_expert=True)
    data.update(overrides)
    return SimpleNamespace(**data)


def good_symbol(**overrides):
    data = dict(symbol="XAUUSD", visible=True, trade_mode=4, digits=2, point=0.01,
                trade_tick_size=0.01, trade_tick_value=1.0, volume_min=0.01,
                volume_max=200.0, volume_step=0.01, trade_stops_level=0,
                trade_freeze_level=0, trade_contract_size=100.0,
                currency_base="XAU", currency_profit="USD", currency_margin="USD")
    data.update(overrides)
    return SimpleNamespace(**data)


class FakeAdapter:
    def __init__(self):
        self.initialized = False
        self.account = good_account()
        self.terminal = SimpleNamespace(connected=True, trade_allowed=True)
        self.symbol = good_symbol()
        self.tick = SimpleNamespace(bid=2000.0, ask=2000.3, time=time.time())
        self.shutdown_called = False

    def initialize(self):
        self.initialized = True
        return True

    def shutdown(self):
        self.shutdown_called = True
        self.initialized = False

    def last_error(self):
        return (0, "ok")

    def terminal_info(self):
        return self.terminal

    def account_info(self):
        return self.account

    def symbol_info(self, symbol):
        return self.symbol if symbol == "XAUUSD" else None

    def symbol_info_tick(self, symbol):
        return self.tick if symbol == "XAUUSD" else None


class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.adapter = FakeAdapter()
        self.config = GatewayConfig(expected_server="Exness-MT5Trial", expected_login=12345678)
        self.gateway = MT5ReadOnlyGateway(self.adapter, self.config)
        self.gateway.connect()

    def tearDown(self):
        self.gateway.disconnect()

    def test_health_is_read_only_and_login_is_pinned(self):
        result = self.gateway.health()
        self.assertEqual(result["status"], "READ_ONLY_CONNECTED")
        self.assertTrue(result["login_verified"])
        self.assertFalse(result["order_submission_capability"])
        self.assertNotIn("password", str(result).lower())

    def test_missing_expected_login_is_rejected_at_construction(self):
        with self.assertRaisesRegex(ValueError, "expected_login"):
            MT5ReadOnlyGateway(
                self.adapter,
                GatewayConfig(expected_server="Exness-MT5Trial", expected_login=None),
            )

    def test_invalid_expected_login_is_rejected(self):
        for login in (0, -1, True):
            with self.subTest(login=login), self.assertRaisesRegex(ValueError, "expected_login"):
                MT5ReadOnlyGateway(
                    self.adapter,
                    GatewayConfig(expected_server="Exness-MT5Trial", expected_login=login),
                )

    def test_account_snapshot_reads_account_values(self):
        result = self.gateway.account_snapshot()
        self.assertEqual(result.login, 12345678)
        self.assertEqual(result.currency, "USD")

    def test_symbol_metadata_is_read(self):
        result = self.gateway.symbol_snapshot("XAUUSD")
        self.assertEqual(result.digits, 2)
        self.assertEqual(result.volume_step, 0.01)

    def test_quote_is_bid_ask_and_fresh(self):
        result = self.gateway.quote_snapshot("XAUUSD")
        self.assertEqual(result.bid, 2000.0)
        self.assertAlmostEqual(result.spread, 0.3, places=6)

    def test_wrong_server_fails_closed(self):
        self.adapter.account.server = "Unexpected-Server"
        with self.assertRaises(MT5ReadOnlyError):
            self.gateway.health()

    def test_wrong_login_fails_closed(self):
        self.adapter.account.login = 87654321
        with self.assertRaises(MT5ReadOnlyError):
            self.gateway.health()

    def test_disconnected_terminal_fails_closed(self):
        self.adapter.terminal.connected = False
        with self.assertRaises(MT5ReadOnlyError):
            self.gateway.health()

    def test_read_only_access_does_not_require_terminal_trade_permission(self):
        self.adapter.terminal.trade_allowed = False
        self.assertEqual(self.gateway.health()["status"], "READ_ONLY_CONNECTED")

    def test_initialize_failure_fails_closed(self):
        self.gateway.disconnect()
        self.adapter.initialize = lambda: False
        with self.assertRaises(MT5ReadOnlyError):
            self.gateway.connect()

    def test_stale_quote_fails_closed(self):
        self.adapter.tick.time = time.time() - 30
        with self.assertRaises(MT5ReadOnlyError):
            self.gateway.quote_snapshot("XAUUSD")

    def test_invalid_quote_fails_closed(self):
        self.adapter.tick.ask = 1999.0
        with self.assertRaises(MT5ReadOnlyError):
            self.gateway.quote_snapshot("XAUUSD")

    def test_invalid_tick_timestamp_fails_closed(self):
        for timestamp in (float("nan"), float("inf"), "not-a-time"):
            with self.subTest(timestamp=timestamp):
                self.adapter.tick.time = timestamp
                with self.assertRaises(MT5ReadOnlyError):
                    self.gateway.quote_snapshot("XAUUSD")

    def test_missing_symbol_fails_closed(self):
        with self.assertRaises(MT5ReadOnlyError):
            self.gateway.symbol_snapshot("XAUUSDm")

    def test_disconnect_closes_adapter(self):
        self.gateway.disconnect()
        self.assertTrue(self.adapter.shutdown_called)


if __name__ == "__main__":
    unittest.main(verbosity=2)
