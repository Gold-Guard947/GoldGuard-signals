"""Fail-closed, read-only MetaTrader 5 account and market-data gateway.

This module intentionally contains no order placement, modification, or closing
capability. It reads a locally installed MT5 terminal through the official
MetaTrader5 Python package. It is not an HTTP server and must run only on a
secured Windows execution host.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import math
import time
from typing import Any, Mapping, Protocol


class MT5ReadOnlyError(RuntimeError):
    """Raised when the terminal or requested data cannot be trusted."""


class MT5ReadOnlyAdapter(Protocol):
    def initialize(self) -> bool: ...
    def shutdown(self) -> None: ...
    def last_error(self) -> Any: ...
    def terminal_info(self) -> Any: ...
    def account_info(self) -> Any: ...
    def symbol_info(self, symbol: str) -> Any: ...
    def symbol_info_tick(self, symbol: str) -> Any: ...


@dataclass(frozen=True)
class GatewayConfig:
    expected_server: str
    expected_login: int
    max_quote_age_seconds: float = 5.0
    max_future_clock_skew_seconds: float = 2.0


@dataclass(frozen=True)
class QuoteSnapshot:
    symbol: str
    bid: float
    ask: float
    spread: float
    tick_time_utc: str
    received_time_utc: str
    quote_age_seconds: float


@dataclass(frozen=True)
class AccountSnapshot:
    login: int
    server: str
    currency: str
    equity: float
    balance: float
    margin_free: float
    trade_allowed: bool
    trade_expert: bool


@dataclass(frozen=True)
class SymbolSnapshot:
    symbol: str
    visible: bool
    trade_mode: int
    digits: int
    point: float
    trade_tick_size: float
    trade_tick_value: float
    volume_min: float
    volume_max: float
    volume_step: float
    trade_stops_level: int
    trade_freeze_level: int
    trade_contract_size: float
    currency_base: str
    currency_profit: str
    currency_margin: str


class MT5ReadOnlyGateway:
    """Read-only terminal facade with strict account, feed and data checks."""

    def __init__(self, adapter: MT5ReadOnlyAdapter, config: GatewayConfig):
        if not config.expected_server or not config.expected_server.strip():
            raise ValueError("expected_server is required")
        if not isinstance(config.expected_login, int) or isinstance(config.expected_login, bool) or config.expected_login <= 0:
            raise ValueError("expected_login must be the verified positive numeric MT5 login")
        if not math.isfinite(config.max_quote_age_seconds) or config.max_quote_age_seconds <= 0:
            raise ValueError("max_quote_age_seconds must be finite and positive")
        if not math.isfinite(config.max_future_clock_skew_seconds) or config.max_future_clock_skew_seconds < 0:
            raise ValueError("max_future_clock_skew_seconds must be finite and non-negative")
        self._adapter = adapter
        self._config = config
        self._initialized = False

    def connect(self) -> None:
        if self._initialized:
            self.health()
            return
        if not self._adapter.initialize():
            raise MT5ReadOnlyError(f"MT5 initialize failed: {self._adapter.last_error()}")
        self._initialized = True
        try:
            self.health()
        except Exception:
            self.disconnect()
            raise

    def disconnect(self) -> None:
        if self._initialized:
            self._adapter.shutdown()
            self._initialized = False

    def health(self) -> Mapping[str, Any]:
        self._require_connected()
        terminal = self._adapter.terminal_info()
        account = self._adapter.account_info()
        if terminal is None or account is None:
            raise MT5ReadOnlyError(f"Terminal/account unavailable: {self._adapter.last_error()}")
        if not bool(_field(terminal, "connected", False)):
            raise MT5ReadOnlyError("MT5 terminal is disconnected")
        if str(_field(account, "server", "")) != self._config.expected_server:
            raise MT5ReadOnlyError("Connected MT5 server does not match configured Exness server")
        login = int(_field(account, "login", 0))
        if login != self._config.expected_login:
            raise MT5ReadOnlyError("Connected MT5 login does not match configured account")
        return {
            "status": "READ_ONLY_CONNECTED",
            "terminal_connected": True,
            "server_verified": True,
            "login_verified": True,
            "account_login_masked": _mask_login(login),
            "server": str(_field(account, "server", "")),
            "observed_at_utc": _utc_now(),
            "order_submission_capability": False,
        }

    def account_snapshot(self) -> AccountSnapshot:
        self.health()
        account = self._adapter.account_info()
        return AccountSnapshot(
            login=int(_field(account, "login")),
            server=str(_field(account, "server")),
            currency=str(_field(account, "currency")),
            equity=_positive_number(_field(account, "equity"), "account equity", allow_zero=True),
            balance=_positive_number(_field(account, "balance"), "account balance", allow_zero=True),
            margin_free=_positive_number(_field(account, "margin_free"), "free margin", allow_zero=True),
            trade_allowed=bool(_field(account, "trade_allowed", False)),
            trade_expert=bool(_field(account, "trade_expert", False)),
        )

    def symbol_snapshot(self, symbol: str) -> SymbolSnapshot:
        self.health()
        if not symbol or symbol.strip() != symbol:
            raise ValueError("symbol must be a non-empty exact broker symbol")
        info = self._adapter.symbol_info(symbol)
        if info is None:
            raise MT5ReadOnlyError(f"Symbol unavailable in terminal: {symbol}")
        snap = SymbolSnapshot(
            symbol=symbol,
            visible=bool(_field(info, "visible", False)),
            trade_mode=int(_field(info, "trade_mode", 0)),
            digits=int(_field(info, "digits", -1)),
            point=_positive_number(_field(info, "point"), "point"),
            trade_tick_size=_positive_number(_field(info, "trade_tick_size"), "tick size"),
            trade_tick_value=_positive_number(_field(info, "trade_tick_value"), "tick value"),
            volume_min=_positive_number(_field(info, "volume_min"), "minimum volume"),
            volume_max=_positive_number(_field(info, "volume_max"), "maximum volume"),
            volume_step=_positive_number(_field(info, "volume_step"), "volume step"),
            trade_stops_level=int(_field(info, "trade_stops_level", -1)),
            trade_freeze_level=int(_field(info, "trade_freeze_level", -1)),
            trade_contract_size=_positive_number(_field(info, "trade_contract_size"), "contract size"),
            currency_base=str(_field(info, "currency_base", "")),
            currency_profit=str(_field(info, "currency_profit", "")),
            currency_margin=str(_field(info, "currency_margin", "")),
        )
        if snap.digits < 0 or snap.volume_min > snap.volume_max:
            raise MT5ReadOnlyError("Broker symbol specification is internally inconsistent")
        if not snap.visible:
            raise MT5ReadOnlyError(f"Symbol is not visible in Market Watch: {symbol}")
        return snap

    def quote_snapshot(self, symbol: str) -> QuoteSnapshot:
        self.health()
        tick = self._adapter.symbol_info_tick(symbol)
        if tick is None:
            raise MT5ReadOnlyError(f"No live tick available for {symbol}")
        bid = _positive_number(_field(tick, "bid"), "Bid")
        ask = _positive_number(_field(tick, "ask"), "Ask")
        if ask < bid:
            raise MT5ReadOnlyError("Invalid quote: Ask is below Bid")
        raw_time = _field(tick, "time", None)
        if raw_time is None:
            raise MT5ReadOnlyError("Tick has no source timestamp")
        try:
            tick_epoch = float(raw_time)
        except (TypeError, ValueError, OverflowError) as exc:
            raise MT5ReadOnlyError("Tick timestamp is invalid") from exc
        if not math.isfinite(tick_epoch):
            raise MT5ReadOnlyError("Tick timestamp is invalid")
        now = time.time()
        age = now - tick_epoch
        if age < -self._config.max_future_clock_skew_seconds:
            raise MT5ReadOnlyError("Tick timestamp is unexpectedly in the future")
        if age > self._config.max_quote_age_seconds:
            raise MT5ReadOnlyError(f"Stale quote: age {age:.3f}s exceeds limit")
        try:
            tick_utc = datetime.fromtimestamp(tick_epoch, tz=timezone.utc).isoformat()
        except (OverflowError, OSError, ValueError) as exc:
            raise MT5ReadOnlyError("Tick timestamp is outside the supported range") from exc
        return QuoteSnapshot(
            symbol=symbol,
            bid=bid,
            ask=ask,
            spread=ask - bid,
            tick_time_utc=tick_utc,
            received_time_utc=_utc_now(),
            quote_age_seconds=max(0.0, age),
        )

    def read_market_state(self, symbol: str) -> Mapping[str, Any]:
        """Return one read-only health/account/spec/quote snapshot."""
        return {
            "health": self.health(),
            "account": asdict(self.account_snapshot()),
            "symbol": asdict(self.symbol_snapshot(symbol)),
            "quote": asdict(self.quote_snapshot(symbol)),
            "mode": "READ_ONLY",
            "order_submission_capability": False,
        }

    def _require_connected(self) -> None:
        if not self._initialized:
            raise MT5ReadOnlyError("Gateway is not connected; call connect() first")


class OfficialMetaTrader5Adapter:
    """Thin adapter around the official MetaTrader5 package.

    Install and configure the MT5 desktop terminal on the secured Windows host
    first. Log in through that terminal. No password is accepted by this class.
    """

    def __init__(self):
        try:
            import MetaTrader5 as mt5
        except ImportError as exc:
            raise RuntimeError(
                "MetaTrader5 package is missing; install requirements.txt on the Windows MT5 host"
            ) from exc
        self._mt5 = mt5

    def initialize(self) -> bool:
        return bool(self._mt5.initialize())

    def shutdown(self) -> None:
        self._mt5.shutdown()

    def last_error(self) -> Any:
        return self._mt5.last_error()

    def terminal_info(self) -> Any:
        return self._mt5.terminal_info()

    def account_info(self) -> Any:
        return self._mt5.account_info()

    def symbol_info(self, symbol: str) -> Any:
        return self._mt5.symbol_info(symbol)

    def symbol_info_tick(self, symbol: str) -> Any:
        return self._mt5.symbol_info_tick(symbol)


def _field(obj: Any, name: str, default: Any = ...):
    if isinstance(obj, Mapping):
        if name in obj:
            return obj[name]
    elif hasattr(obj, name):
        return getattr(obj, name)
    if default is not ...:
        return default
    raise MT5ReadOnlyError(f"Required MT5 field is missing: {name}")


def _positive_number(value: Any, label: str, allow_zero: bool = False) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError) as exc:
        raise MT5ReadOnlyError(f"Invalid {label}") from exc
    if not math.isfinite(number) or (number < 0 if allow_zero else number <= 0):
        raise MT5ReadOnlyError(f"Invalid {label}")
    return number


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _mask_login(login: int) -> str:
    value = str(login)
    return ("*" * max(0, len(value) - 3)) + value[-3:]
