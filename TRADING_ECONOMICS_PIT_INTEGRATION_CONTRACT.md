# Trading Economics PIT integration contract — GLP research

Status: documentation-backed prototype; no provider account or data import is connected.

## Official endpoints

1. US calendar indicator catalogue:
   `https://api.tradingeconomics.com/indicators?calendar=1&country=united%20states`
2. Point-in-time event history for one US indicator:
   `https://api.tradingeconomics.com/calendar/country/united%20states/indicator/{indicator}/{startDate}/{endDate}`

Trading Economics documents both the country/indicator PIT route and the indicator catalogue filter. It documents `Date` as UTC and `DateSpan` as the timing-precision flag; `Importance=3` means high impact.

## Authentication

The official API authentication guide documents the `Authorization` HTTP header as an alternative to the `c` URL parameter. The GLP client uses the header so secrets do not enter URLs or import manifests.

## Important interpretation limits

- A PIT event's `Category` is the provider's category label; it is not automatically equivalent to the user-facing event name in GoldGuard's candidate checklist.
- The 15-item USD macro list is a draft research checklist, not an exhaustive market-moving-event inventory.
- Candidate-to-provider mappings must be reviewed against a real catalogue snapshot and real PIT sample. The synthetic tests only test the mapping-audit mechanics.
- A category appearing in the catalogue and one sample event do not prove full historical availability or complete source coverage.
- A successful response and matching SHA-256 hash do not independently prove provider authenticity, completeness, licensing, or subscription entitlement.
- No dataset may be marked provider-verified based solely on this mapping audit. Missing, estimated-time or unreviewed event coverage keeps GLP in WAIT.

## Source documentation

- Trading Economics PIT endpoint: https://docs.tradingeconomics.com/economic_calendar/point-in-time/
- Trading Economics indicator catalogue: https://docs.tradingeconomics.com/indicators/indicators-countries/
- Trading Economics authentication: https://docs.tradingeconomics.com/get_started/authentication/
- Calendar response schema: https://docs.tradingeconomics.com/economic_calendar/schema/
