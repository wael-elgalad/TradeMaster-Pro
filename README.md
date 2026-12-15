# TRADEMASTER PRO — v1.0

An independent professional charting & technical-analysis platform, inspired by the TradingView *workflow* (not its code, branding or assets). This build ships as **one self-contained, dependency-free HTML application** that runs entirely in your browser.

> **Deliverable format note.** This environment produces static, single-file web deliverables — so TRADEMASTER PRO is delivered as a fully working client-side terminal (`trademaster-pro.html`) plus a complete production architecture blueprint (`ARCHITECTURE.md`) that specifies the React/FastAPI/PostgreSQL/Redis/Docker stack, database schema, API surface and roadmap for the server-backed product described in the master brief.

---

## 1. Quick start

1. Open **`trademaster-pro.html`** in any modern browser (Chrome / Edge / Firefox / Safari).
   - Double-clicking the file works; for the best experience serve it:
     ```bash
     python3 -m http.server 8080    # then open http://localhost:8080/trademaster-pro.html
     ```
2. Crypto instruments connect to **real market data** (Binance public REST + WebSocket — no key needed). Forex, stocks, indices, commodities and futures load **clearly-badged simulated demo data**.
3. Everything persists locally (localStorage): workspace, layouts, watchlists, drawings, indicators, scripts, alerts, portfolio, theme and language.

**Automated tests:** open `trademaster-pro.html?selftest=1` — a 52-assertion suite (indicator math, aggregation, chart transforms, TradeScript compile/run/sandbox, backtester accounting & look-ahead, signal geometry, alerts, i18n, Pivot Points math, candlestick-pattern detection, position-size math, share-URL parsing, backup roundtrip, limit-order fill logic, session-band UTC math, sparkline normalization, SL/TP trigger logic, paper-session accounting, report HTML, Yahoo payload parser, Yahoo timeframe map + epoch-bucket alignment, symbol-map completeness, ECB cross-rate math + fix candles, relay URL builder) runs and shows a report.

---

## 2. Market data policy (no fabricated "real-time")

| Asset class | Source | Badge | Status bar |
|---|---|---|---|
| Crypto (BTCUSDT, ETHUSDT, SOLUSDT, …14 pairs) | Binance public API — REST klines + WebSocket `kline`, `ticker`, `bookTicker` | **LIVE** | `LIVE · Binance WebSocket · NN ms` |
| Forex, Stocks, Indices, Commodities, Futures | Deterministic seeded simulator (per symbol) | **DEMO** | `DEMO · SIMULATED DATA` |
| Any class when the provider is unreachable | Automatic fallback to the simulator | **DEMO** | `· provider unreachable` |

Demo prices are *never presented as real*. If Binance is blocked/unreachable the app degrades honestly: `LIVE` → `DEMO`, WebSocket → REST polling → simulation, and the status bar reflects every step.

---

## 3. Feature matrix (implemented in this build)

### Chart engine
- **10 chart types:** Candlestick, Hollow candles, OHLC Bars, Line, Area, Baseline, Heikin Ashi, Renko, Kagi, Point & Figure (custom canvas engine, DPR-aware).
- **13 timeframes:** 1s *(greyed out — unsupported by the current provider, honestly labeled)*, 1m, 3m, 5m, 15m, 30m, **45m** (client-side ×3 aggregation), 1h, 2h, 4h, 1d, 1w, 1M.
- Wheel/pinch zoom anchored at cursor, drag pan, auto/manual price scale (axis wheel + drag), dbl-click reset, historical candle **back-loading** when you pan past the start (REST `endTime` / simulator continuation), volume overlay, day-boundary time grid, watermark, last-price & **bid/ask lines** (live symbols via `bookTicker`).
- **Multi-chart layouts:** 1 / 2 columns / 2 rows / 1+2 / 4 grids, independent symbol/timeframe/type per panel, focus ring, optional **synchronized crosshair**.
- Drawing persistence per symbol+timeframe; drawings are **time-anchored** so they survive history back-loading.

### Indicators (22 built-in)
Trend: SMA, EMA, WMA, VWMA, Supertrend, Ichimoku (cloud + 26-bar span offset), Parabolic SAR, ADX/DMI, **Pivot Points** (classic / Fibonacci / Camarilla — projected from the last completed day/week/month, auto-selected from the chart timeframe).
Momentum: RSI, MACD, Stochastic, CCI, ROC, Momentum.
Volatility: Bollinger Bands, Keltner Channels, Donchian Channels, ATR.
Volume: Volume, OBV, VWAP, **Volume Profile** (visible-range histogram + POC), Money Flow Index.
Every instance supports editable inputs (numeric + dropdown), colors, visibility toggle, multiple instances, overlays vs sub-panes, per-pane price scales and legend values.

### Smart Money Concepts (computed on closed candles only — non-repainting)
BOS / CHoCH structure lines · Order Blocks (with mitigation tracking) · Fair Value Gaps (open-only) · Liquidity sweeps · Equal Highs/Lows · Premium/Discount equilibrium zones · Support/Resistance pivot clusters · structure zigzag. Toggle each layer from the **SMC** button.

### Candlestick pattern markers (non-repainting)
Auto-detected on closed candles and drawn directly on the chart: bullish/bearish **engulfing**, **pin bar** (hammer / shooting star), **morning / evening star**, **doji**, **inside bar** — each with a labeled triangle above/below the candle. Toggle from the **SMC** dialog → *Candlestick patterns*. Detection uses ATR-relative body/wick filters to suppress noise.

### Signal engine
Five grades (Strong Buy → Strong Sell) from a weighted **confluence score** (0–100): EMA alignment, MACD, RSI, ADX/DMI, market structure (BOS/CHoCH), volume confirmation, S/R proximity, order-block & FVG confluence, **liquidity-sweep confluence**, **higher-timeframe (4×) confirmation**. Each signal carries entry, stop, TP1/TP2/TP3, R:R, strength, timeframe, timestamp, invalidation rule, and a per-factor explanation. Confirmed signals are computed on closed candles; the forming bar is flagged **Provisional**. Dedupe gap ≥ 5 bars, no look-ahead (verified by self-test).

### Drawing tools (17)
Cursor, Crosshair, Trend line, Horizontal/Vertical line, Ray, Fib retracement, Fib extension, Rectangle, Circle/ellipse, Parallel channel, Pitchfork, Text, Brush, **Price & date measure**, Long position box, Short position box (entry/SL/TP with R:R), lock-all, delete-selected, clear-all. Hit-testing, anchor & whole-object dragging, Esc/Delete keys.

### TradeScript (sandboxed scripting language)
An independent columnar series language (deliberately **not** Pine Script and it never runs Pine):
```
indicator("My First Indicator", overlay=true)
fast = ema(close, 21)
slow = ema(close, 50)
buySignal = crossover(fast, slow)
plotshape(buySignal, "BUY", style=triangleup, color="green")
alertcondition(buySignal, title="Cross up", message="...")
strategy.entry("Long", "long", when=buySignal)   // in strategy scripts
```
Editor: syntax highlighting, completion popup, auto-indent, line numbers, live error detection with jump-to-line, templates (4 indicator + 2 strategy), per-script version history (20 snapshots), compile & run onto the chart, one-click backtest.
**Security:** no `eval`, no Function constructor, no host objects — a whitelist tree-walking VM with op budget (5M), wall-clock timeout (1.6 s), loop caps (20k), depth caps, and series-length bounds. Self-tests verify `fetch`/`eval`/unknown globals are rejected and runaway loops are stopped.

### Strategy tester
Built-in strategies (EMA Cross, RSI Reversion, MACD Signal Cross, Supertrend Flip) + any TradeScript strategy. Next-bar-open fills (no look-ahead), commission, slippage, fixed-qty / %-equity sizing, leverage, ATR stop, R-multiple take profits with **partial exits**, trailing stop. Metrics: net %, trades, win rate, profit factor, max drawdown, avg win/loss, expectancy; equity curve; monthly returns; trade list; **CSV export**; **parameter optimizer** (grid sweep over strategy inputs, ranked by net %). Switch the chart timeframe and re-run for multi-timeframe testing.

### Alerts & notifications
Price above/below, % change, RSI above/below, MACD cross, volume × average, S/R touch, new BUY/SELL signal, script `alertcondition`. Crossing alerts re-arm on reset; per-alert cooldown; duplicate prevention; in-app toasts + notification center (bell) + **Browser notifications** + **sound alerts** (WebAudio tones — rising for BUY, falling for SELL, double-blip for generic alerts; mute toggle in the top bar). Email/Telegram rows are visible but marked `BACKEND` (they require server-side delivery — see ARCHITECTURE.md).

### AI Market Analyst (rule-based)
One-click report: multi-timeframe trend table, structure read, key levels (120-bar range, S/R clusters, OBs, equilibrium), indicator interpretations, candlestick & liquidity patterns, bull/base/bear scenarios with triggers/targets, latest-signal factor breakdown, ATR-based risk math. It is a **deterministic, traceable rule engine** — it clearly separates computed facts from interpretation, fabricates no prices, and claims no certainty about the future.

### Workspace & UX
Dark/light themes, **English (LTR) and Arabic (RTL)** full interface translation, responsive down to 375 px (collapsible toolbars, slide-over sidebar, bottom sheet), status bar (source, latency, update age, clock, disclaimer), toasts, modals, keyboard shortcuts.

### Trading utilities (v1.1)
- **Position-size calculator** (Details tab): account capital + risk % + entry/stop → risk amount, stop distance, position size (units), position value, required leverage; one-click **ATR ×1.5** stop prefill; inputs persist.
- **Chart snapshot (PNG)**: one click exports the active chart (with drawings) plus a caption bar (symbol · timeframe · type · OHLC · timestamp) — top-bar camera button.
- **Share links**: `?sym=&tf=&type=&layout=` deep-links; the URL stays synchronized with the chart state and a top-bar link button copies it to the clipboard.
- **JSON backup/restore**: export everything (workspace, drawings, scripts, alerts, watchlists, settings) to a timestamped file and restore it on any device — logo menu → *Export/Import backup*.

### Trading workflow (v1.2)
- **Pending limit orders** (Portfolio tab): place buy/sell limits per symbol with trigger price + quantity; they fill automatically when price crosses the trigger (checked on every tick/ticker refresh, and on startup if price gapped through while closed), convert into an open portfolio position, and notify with a toast + sound. Table shows distance-to-trigger and one-click cancel.
- **Trading session shading**: Asia 00–08, London 08–16 and New York 13–21 UTC bands drawn faintly under intraday charts (< 1D), with per-session toggles and labels — SMC dialog → *Trading sessions*.
- **Watchlist sparklines**: a 60-bar 1h mini-chart per row, colored green/red by direction, DPR-crisp.

### Paper trading & risk (v1.3)
- **Automatic SL/TP on positions**: any open portfolio position can carry an optional stop-loss / take-profit; when price crosses it the position closes **at the trigger price** with a toast + sound. The *Add trade* dialog has SL/TP fields and a one-click **1.5× / 3× ATR(14)** prefill (R:R = 2:1) from the active chart. The ✕ button on an open position now **closes at market** (only closed rows are deleted).
- **Paper trading session**: start a session with a virtual balance (Portfolio tab); every close — manual, SL or TP — adds its realized P&L to the balance live, and equity = balance + unrealized. Ending the session archives a summary (return %, trades, win rate) to the session history (last 10 kept).
- **Performance report**: one click opens a self-contained printable page (browser print → PDF) with realized/unrealized P&L, win rate, profit factor, expectancy, avg win/loss, best/worst trade, the live paper-session block and the full trade table — generated 100% locally, RTL-aware.

### Live market data for every symbol (v1.4)
- **All 62 symbols are now wired to real providers** (crypto was already live via Binance REST + WebSocket; the 48 former demo symbols are now mapped to real tickers). Honest source chain per panel: **Binance → Yahoo Finance → ECB → deterministic demo** — the badge always tells the truth (`LIVE`, `LIVE·YH`, `LIVE·ECB`, `DEMO`).
- **Yahoo Finance provider**: real OHLC + volume for stocks, indices, commodities, futures and FX pairs on every timeframe (1m → 1M, with clock-aligned bucket aggregation for 3m/45m/2h/4h), paged history via `period1/period2`, and staggered watchlist quotes.
- **ECB FX fallback (no setup needed)**: Frankfurter (European Central Bank reference rates, CORS-open, keyless) supplies real FX daily/weekly/monthly candles and one-request watchlist quotes for all 12 FX pairs — works out of the box in any browser.
- **Optional local relay**: Yahoo blocks direct browser reads (no CORS header), so `relay.mjs` is bundled — a ~70-line, zero-dependency Node 18+ proxy (binds 127.0.0.1, forwards Yahoo chart URLs only, 30s cache). Run `node relay.mjs`, then profile menu → *Data relay* → `http://127.0.0.1:8787` → **Test → Save** and every panel/watchlist row goes fully live (verified: NVDA 119.22 and NAS100 25728.48 match Yahoo exactly).
- **Transparent status**: the status bar shows the actual feed per active panel (`LIVE · Binance WebSocket` / `LIVE · Yahoo Finance (relay)` / `LIVE · ECB FX (daily fix)` / `DEMO · SIMULATED DATA`), the chart header carries the same badge, and the disclaimer explains exactly what is live vs simulated.

---

## 4. Controls

| Action | Input |
|---|---|
| Symbol search | `Ctrl+K` or click ticker |
| Save workspace / script | `Ctrl+S` |
| Run script | `Ctrl+Enter` (in editor) |
| Cancel drawing / deselect | `Esc` |
| Delete selected drawing | `Del` |
| Reset chart view | double-click chart |
| Auto price scale | double-click price axis |
| Zoom | wheel (chart), wheel on axes (price/time) |

---

## 5. Known limitations (honest list)

1. **No server.** Auth/JWT, role permissions, rate limiting, audit logs, email/Telegram delivery, DB-backed history and multi-device sync are specified in `ARCHITECTURE.md` but require the backend phase. A static file cannot securely implement them, so they are not faked.
2. **Market news** shows an explicit empty state instead of fabricated headlines — it needs a licensed provider.
3. **1-second timeframe** is disabled (provider-unsupported) rather than simulated silently.
4. Forex/stocks/indices/commodities/futures are **simulated** until a licensed provider (Polygon, Dukascopy, Twelve Data, Alpha Vantage…) is wired through the documented adapter interface.
5. Backtesting fills use next-bar-open + worst-case intrabar ordering (SL before TP); it is a realism model, not tick-level simulation.
6. Chart drawings are disabled on Renko/Kagi/P&F (column-based x-axis), and position-size drag is anchor-based only.
7. localStorage is per-browser/per-device.

---

## 6. Files

| File | Purpose |
|---|---|
| `trademaster-pro.html` | The complete platform (single file, ~450 KB, zero dependencies) |
| `relay.mjs` | Optional local data relay for Yahoo Finance (zero dependencies, Node 18+: `node relay.mjs`) |
| `ARCHITECTURE.md` | Production blueprint: stack, folder structure, DB schema, API, WS protocol, provider adapters, security, phased roadmap |
| `DEPLOY.md` | Full Arabic deployment guide: GitHub repo + Cloudflare Pages + Yahoo relay Worker |
| `src/` + `build.sh` | The modular source the single file is assembled from (`bash build.sh` regenerates it) |
| `workers/yahoo-relay/` | Cloudflare Worker twin of `relay.mjs` — makes stocks/indices live on cloud deployments without a local Node server |
| `index.html` / `_redirects` / `_headers` | Cloudflare Pages plumbing: serve the app at `/`, small security headers |
| `.github/workflows/ci.yml` | CI: rebuilds from `src/`, syntax-checks the JS, verifies the committed HTML matches the source |

---

## 7. Deployment (GitHub + Cloudflare)

The whole platform is one static HTML file, so **Cloudflare Pages** hosts it for free on a global CDN:

1. Push/update this repository (already at [wael-elgalad/TradeMaster-Pro](https://github.com/wael-elgalad/TradeMaster-Pro)).
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pick this repo → Framework preset `None`, build command *(empty)*, output directory `/` → **Save and Deploy** → you get `https://<project>.pages.dev` and every future push to `main` redeploys automatically.
3. Optional but recommended: deploy `workers/yahoo-relay` (`wrangler deploy`) and set the printed `*.workers.dev` URL in the terminal (profile menu → *Data relay*) — stocks/indices/commodities/futures/FX become live from Yahoo Finance on the cloud copy too.

Crypto (Binance) and FX daily fixes (ECB) already work live on the cloud deployment with no relay at all. Full step-by-step instructions (including drag-and-drop upload and honest capability notes): **`DEPLOY.md`**.
