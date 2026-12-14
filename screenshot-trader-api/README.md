# GoldGuard Screenshot Trader API

This is a private-key backend for the static GitHub Pages app. It accepts one chart image and context, calls the OpenAI Responses API with image input, and returns a cautious written review. It does **not** connect to MT5, retrieve live prices, or execute orders.

## Deploy with Cloudflare Workers

1. Create a Cloudflare account and install Wrangler on a computer (the initial deployment is not reliably manageable from iPhone Safari alone).
2. From this folder, run `npx wrangler login`.
3. Set the API key as a Worker secret, never as a source-code variable:
   `npx wrangler secret put OPENAI_API_KEY`
4. Deploy:
   `npx wrangler deploy`
5. Copy the deployed Worker URL. Its endpoint is `https://YOUR-WORKER.workers.dev/api/analyze`.
6. In the Screenshot Trader page, enter that endpoint in the AI service URL field and save it on that device.

## Security and limitations

- The API key exists only as a Cloudflare Worker secret. Never paste it into the website, GitHub files, screenshots, or chat.
- The Worker restricts browser requests to the GoldGuard GitHub Pages origin and accepts PNG/JPEG/WEBP images up to 12 MB.
- Add rate limiting / abuse protection in Cloudflare before public use; monitor API spend.
- Image analysis can misread chart labels and cannot verify live price, spread, news, account balance, or current market conditions.
- Treat every result as an unverified manual chart review. No real-money execution is enabled.
- The model name can be overridden with the Worker variable `OPENAI_MODEL` if your API account does not have access to the default model.
