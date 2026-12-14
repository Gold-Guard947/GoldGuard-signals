# GoldGuard Screenshot Trader

A separate, mobile-first screenshot intake workspace for reviewing trading charts, starting with XAUUSD.

## Current build
- Mobile Safari-friendly layout.
- PNG/JPG/WEBP screenshot selection and local preview.
- Instrument, timeframe, broker and context fields.
- Generates and copies a structured review brief.
- Explicitly shows that AI image analysis and live market data are not connected.

## Important limitation
This static GitHub Pages app does **not** call an AI model. It cannot honestly generate BUY/SELL/WAIT from the image on its own yet. The screenshot must be attached to an AI-enabled conversation for visual analysis. A secure server-side analysis service is a later integration step; never put an API key in browser JavaScript.

## Publish
This app is in `/screenshot-trader/` and can be served as a subdirectory of the existing GitHub Pages site after the change is merged and Pages deployment completes.
