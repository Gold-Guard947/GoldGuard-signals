/**
 * GoldGuard Screenshot Trader — Cloudflare Worker API
 * Required secret: OPENAI_API_KEY
 * Optional vars: OPENAI_MODEL (defaults to gpt-6.3-astra), ALLOWED_ORIGIN
 */
const cors = (origin, allowed) => ({
  "Access-Control-Allow-Origin": origin === allowed ? allowed : "null",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
});

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "https://gold-guard947.github.io";
    const headers = cors(origin, allowed);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (origin !== allowed) return Response.json({ error: "Origin not allowed." }, { status: 403, headers });
    if (new URL(request.url).pathname !== "/api/analyze" || request.method !== "POST")
      return Response.json({ error: "Not found." }, { status: 404, headers });
    if (!env.OPENAI_API_KEY) return Response.json({ error: "Server API key is not configured." }, { status: 503, headers });

    try {
      const body = await request.json();
      const { image, symbol, timeframe, broker, context } = body || {};
      if (typeof image !== "string" || !/^data:image\/(png|jpeg|webp);base64,/.test(image) || image.length > 16_800_000)
        return Response.json({ error: "Please send a valid PNG, JPEG or WEBP screenshot under 12 MB." }, { status: 400, headers });
      const safe = (v, max = 300) => String(v || "").replace(/[<>]/g, "").slice(0, max);
      const prompt = `You are the GoldGuard chart-review assistant. Analyse only what is visibly supported by the supplied trading-chart screenshot and user context. This is educational decision support, not financial advice and not an execution instruction.

Instrument: ${safe(symbol, 30)}
Displayed timeframe: ${safe(timeframe, 40)}
Broker/account: ${safe(broker, 100) || "Not provided"}
User context: ${safe(context, 800) || "None"}

Use this framework where visible: higher-timeframe direction (H1), liquidity and structure (M15), entry confirmation (M5), SMC/ICT concepts only when clearly evidenced. A single screenshot may not contain enough timeframe context.

Output these headings:
1. DECISION: BUY / SELL / WAIT
2. WHAT IS VISIBLE
3. MARKET STRUCTURE & LIQUIDITY
4. ENTRY AREA (or "Not responsibly identifiable")
5. INVALIDATION / STOP-LOSS LOGIC (no invented exact price)
6. TARGET LOGIC
7. RISK & REWARD CHECK
8. MISSING INFORMATION
9. WHY THIS DECISION

Strict rules:
- Default to WAIT if chart labels, price scale, symbol, timeframe, structure, or invalidation are unclear.
- Never invent current/live prices, spread, news, candle values, broker conditions, or exact entry/SL/TP numbers not legible in the image.
- Distinguish observations from interpretations; explicitly state uncertainty.
- Do not claim win probability, guaranteed returns, or that the setup is validated.
- A screenshot alone cannot verify current market conditions, spread, upcoming news, or whether price has moved since capture.
- Never instruct the system to place an order. Manual review only.
- Do not turn confidence language into a numeric probability.`;
      const api = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Authorization": `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || "gpt-6.3-astra",
          store: false,
          input: [{ role: "user", content: [
            { type: "input_text", text: prompt },
            { type: "input_image", image_url: image, detail: "high" }
          ] }]
        })
      });
      const data = await api.json();
      if (!api.ok) return Response.json({ error: "AI provider request failed.", detail: data.error?.message || "Provider error." }, { status: 502, headers });
      const output = (data.output || []).flatMap(x => x.content || []).filter(x => x.type === "output_text").map(x => x.text).join("\n").trim();
      if (!output) return Response.json({ error: "The analysis service returned no readable result." }, { status: 502, headers });
      return Response.json({ analysis: output, model: env.OPENAI_MODEL || "gpt-6.3-astra", mode: "SCREENSHOT_REVIEW_ONLY" }, { headers });
    } catch (error) {
      return Response.json({ error: "Could not process the screenshot request.", detail: String(error?.message || error).slice(0, 250) }, { status: 500, headers });
    }
  }
};