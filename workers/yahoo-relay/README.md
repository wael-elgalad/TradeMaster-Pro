# yahoo-relay — Cloudflare Worker (Yahoo Finance relay for TRADEMASTER PRO)

Cloud twin of the root `relay.mjs`. Same endpoint contract, so the terminal
treats it identically — just a different URL.

## Deploy (once, ~2 minutes)

```bash
npm install -g wrangler      # or: use npx wrangler
wrangler login               # opens your Cloudflare account consent
cd workers/yahoo-relay
wrangler deploy
```

Wrangler prints the public URL, e.g.
`https://yahoo-relay.<your-subdomain>.workers.dev`

## Use it in the terminal

Profile menu (avatar) → **Data relay** → paste the workers.dev URL
→ **Test → Save**. Stocks, indices, commodities, futures and FX pairs
on the cloud deployment become live from Yahoo Finance.

## Verify

```
curl "https://yahoo-relay.<your-subdomain>.workers.dev/?q=https%3A%2F%2Fquery1.finance.yahoo.com%2Fv8%2Ffinance%2Fchart%2FAAPL%3Frange%3D1d%26interval%3D5m"
```

Free plan: 100,000 requests/day — plenty for personal use. Everything else
(crypto via Binance, FX daily fixes via ECB) already works without a relay.
