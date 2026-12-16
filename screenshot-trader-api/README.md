# GoldGuard Screenshot Trader API

Private-key backend for the GoldGuard Screenshot Trader page. It accepts a chart image and context, calls the OpenAI Responses API with image input, and returns a cautious written review. It does **not** connect to MT5, retrieve live prices, or execute orders.

## Deploy from an iPhone using GitHub Actions

No laptop or local command line is required after the repository secrets are configured.

### One-time account setup

1. Create/sign in to a Cloudflare account and enable Workers. Cloudflare may require an account plan or usage billing depending on current terms.
2. Create a Cloudflare API token with permission to deploy Workers for this account. Keep the token private.
3. Copy the Cloudflare Account ID from the Workers dashboard.
4. Create an OpenAI API key in the OpenAI developer platform and set up API billing. A ChatGPT subscription does not automatically include API credits. Never paste this key into chat, the website, or source files.

### Add three GitHub repository secrets

In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**. Add these exact names:

- `CLOUDFLARE_API_TOKEN` — the Cloudflare token.
- `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID.
- `OPENAI_API_KEY` — the OpenAI API key.

The values are encrypted by GitHub and are not committed to the repository. Do not put them in normal repository variables or code.

### Deploy

1. Open the repository's **Actions** tab.
2. Select **Deploy GoldGuard Screenshot API**.
3. Tap **Run workflow** and confirm.
4. When it completes, open the run log and find the Worker URL ending in `.workers.dev`. The app endpoint is that URL plus `/api/analyze`.
5. Enter the endpoint in the Screenshot Trader page's **Analysis service URL** field. The page saves it on that device.

## Security and limitations

- The OpenAI key is uploaded as a Cloudflare Worker secret; it is not sent to the browser.
- The Worker only accepts requests from the GoldGuard GitHub Pages origin and PNG/JPEG/WEBP images up to 12 MB.
- Configure Cloudflare rate limiting and spending alerts before repeated use. Monitor API costs.
- Image analysis can misread chart labels and cannot verify live price, spread, news, account balance, or current market conditions.
- Treat every result as an unverified manual chart review. No broker connection, live feed, or order execution is enabled.
- If the OpenAI model configured in `wrangler.toml` is unavailable to the API account, change `OPENAI_MODEL` to a model available to that account.
