# Provider catalogue evidence workflow

The official Trading Economics documentation confirms the US calendar-indicator catalogue query uses `/indicators?calendar=1&country=united%20states`. The PIT endpoint uses the country/indicator/date-range route already implemented by `trading-economics-pit-client.js`.

Sources:
- https://docs.tradingeconomics.com/indicators/indicators-countries/
- https://docs.tradingeconomics.com/economic_calendar/point-in-time/
- https://docs.tradingeconomics.com/mcp/tools/calendar/

The two endpoint implementations are separate: the catalogue client retrieves candidate category labels; the PIT client retrieves one historical indicator series. The catalogue snapshot must be preserved and reviewed before mapping. A catalogue entry alone does not prove that historical PIT records exist for every requested date.

Authentication is passed in the HTTP Authorization header. Never put credentials in a URL, source file, log, commit, or import bundle.

The existing PIT endpoint path is consistent with the official documentation example. The catalogue endpoint is separately pinned to the documented calendar-filtered US catalogue query. Both remain unconnected to a real provider account until a protected credential and authorized entitlement are supplied.
