# TRADEMASTER PRO — System Architecture & Production Blueprint

This document contains the full "First Execution Task" deliverables from the master brief: system design, folder structure, database schema, API endpoints, chart data model, market-data providers & licensing, charting-library trade-offs, security model, and the phased roadmap — plus a precise map of how the delivered single-file build implements each layer today.

---

## 1. Design analysis (requirements → architecture decisions)

| Requirement | Decision |
|---|---|
| Multi-provider market data, never fake real-time | **Adapter architecture**: one interface (`klines(sym, tf, limit, endTime)` / `stream(sym, tf)` / `ticker(sym)`), many providers; every payload carries a provenance flag (`live | delayed | demo`) that the UI must render |
| Interactive charts + custom types (Renko/Kagi/P&F) | Custom canvas engine rather than a fixed library (see §7); index-based column rendering with time-anchored overlays |
| Extensible indicators + SMC | Pure-function math core (`TM.ind.math`) reused by the chart, the script VM and the backtester; registry-driven definitions |
| Scripting without Pine, without eval | **TradeScript**: lexer → indentation-aware parser → whitelist tree-walking VM with budgets; columnar series semantics |
| Non-repainting signals & backtests | Signals scored on closed candles; backtester fills at next-bar open, SL checked before TP, worst-case gaps; proven by self-tests |
| Security | Client build: sandboxed VM only. Server build: JWT + refresh rotation, RBAC, rate limits, audit log (§8) |

## 2. System architecture (production target)

```
┌───────────────────────────── Browser ─────────────────────────────┐
│  React 18 + TypeScript + Vite + Tailwind + Zustand                │
│  ├─ Chart engine (canvas)        ├─ TradeScript editor ( Monaco)  │
│  ├─ Indicators/SMC/Signals       ├─ Strategy tester UI            │
│  └─ WS client (typed)            └─ i18n EN/AR + theming          │
└──────────────┬────────────────────────────────┬───────────────────┘
        REST/WS (JWT)                    static CDN
┌──────────────▼────────────────────────────────▼───────────────────┐
│  FastAPI (Python 3.12)                                            │
│  ├─ auth, users, prefs       ├─ symbols, candles, aggregation     │
│  ├─ watchlists, workspaces   ├─ drawings, scripts(+versions)      │
│  ├─ signals, alerts engine   ├─ backtests (worker)                │
│  ├─ TradeScript service VM   └─ admin/audit                       │
│  Background workers: alert checker · candle ingester · news fetcher│
└───────┬──────────────────┬──────────────────┬─────────────────────┘
        │                  │                  │
   PostgreSQL 15       Redis 7           Provider adapters
   (users, candles,    (cache, pub/sub,  ├─ Binance (crypto, free, keyless)
    scripts, alerts,    rate-limit,      ├─ Polygon.io (stocks/forex, licensed)
    trades…)            WS fan-out)      ├─ Dukascopy / TwelveData (forex)
                                         └─ NewsAPI/Marketaux (news, licensed)
```

## 3. Repository folder structure (production monorepo, pnpm workspaces)

```
trademaster-pro/
├─ frontend/                    # React + TS + Vite (pnpm)
│  ├─ src/
│  │  ├─ app/                   # router, providers, i18n, theme
│  │  ├─ components/            # Topbar, Toolbar, ChartPanel, Sidebar, BottomPanel, Modals
│  │  ├─ chart/                 # engine: scales, renderers, transforms (renko/kagi/pnf), drawings
│  │  ├─ indicators/            # registry + math (pure functions)
│  │  ├─ smc/ signals/ alerts/ tester/ script/
│  │  ├─ stores/                # zustand slices (workspace, watchlist, ui)
│  │  └─ api/                   # typed REST + WS client
│  └─ tests/                    # vitest unit + playwright e2e
├─ backend/
│  ├─ app/
│  │  ├─ api/                   # routers (auth, symbols, candles, ws, alerts, scripts, backtest, ai)
│  │  ├─ core/                  # settings, security (JWT/RBAC), rate limit, audit
│  │  ├─ models/                # SQLAlchemy models (§4)
│  │  ├─ schemas/               # pydantic
│  │  ├─ services/              # providers/, indicators.py, smc.py, signals.py
│  │  ├─ script_engine/         # TradeScript tokenizer/parser/VM (sandboxed)
│  │  ├─ workers/               # alert_checker, candle_ingester, news
│  │  └─ ws/                    # websocket hub (redis pub/sub fan-out)
│  ├─ migrations/               # Alembic
│  └─ tests/
├─ docker/ (Dockerfile, docker-compose.yml: web, api, worker, postgres, redis, nginx)
├─ .env.example
└─ README.md
```

## 4. Database schema (PostgreSQL)

| Table | Key columns |
|---|---|
| `users` | id, email, password_hash (argon2), role (user/pro/admin), locale, theme, created_at |
| `user_preferences` | user_id FK, json (ui state), updated_at |
| `exchanges` | id, code, name, country |
| `symbols` | id, ticker, name, exchange_id, asset_class, quote_currency, tick_size, digits, session, provider, provider_symbol; unique(ticker, exchange_id) |
| `market_candles` | symbol_id, tf, ts, o, h, l, c, v; PK(symbol_id, tf, ts); BRIN(ts) |
| `watchlists` | id, user_id, name |
| `watchlist_items` | watchlist_id, symbol_id, position; unique(watchlist_id, symbol_id) |
| `indicators` | id, user_id, type, inputs json, style json |
| `scripts` | id, user_id, name, kind (indicator/strategy), code, updated_at |
| `script_versions` | id, script_id, code, created_at |
| `strategies` | id, user_id, script_id, params json |
| `backtest_runs` | id, user_id, symbol_id, tf, strategy, params json, metrics json, equity_curve jsonb, created_at |
| `signals` | id, symbol_id, tf, ts, dir, score, grade, entry, sl, tp1..tp3, rr, confirmed bool, factors json, invalidation |
| `alerts` | id, user_id, symbol_id, type, params json, channels json, cooldown_s, active, last_fired |
| `notifications` | id, user_id, alert_id, title, body, read_at, created_at |
| `drawings` | id, user_id, symbol_id, tf, type, points jsonb (time-anchored), style json |
| `workspaces` | id, user_id, name, layout, panels jsonb, updated_at |
| `portfolios` | id, user_id, name, base_currency |
| `trades` | id, portfolio_id, symbol_id, side, qty, entry_price, exit_price, entry_ts, exit_ts, pnl, fees, source (manual/backtest/live) |
| `audit_log` | id, user_id, action, ip, payload json, created_at |

Indexes: candles by (symbol_id, tf, ts) and BRIN on ts; signals (symbol_id, tf, ts desc); alerts (user_id, active); drawings (user_id, symbol_id, tf).

## 5. REST API (v1, JWT unless noted)

```
POST   /api/v1/auth/register        POST /api/v1/auth/login      POST /api/v1/auth/refresh
GET    /api/v1/me                   PATCH /api/v1/me/prefs
GET    /api/v1/symbols?q=&class=    GET  /api/v1/symbols/{ticker}
GET    /api/v1/candles/{symbol}?tf=1m&limit=1000&endTime=
GET    /api/v1/quotes?symbols=…     (24h stats)
CRUD   /api/v1/watchlists           /api/v1/watchlists/{id}/items
CRUD   /api/v1/workspaces           /api/v1/drawings?symbol&tf
CRUD   /api/v1/scripts              GET  /api/v1/scripts/{id}/versions
POST   /api/v1/scripts/{id}/run     (server-side sandboxed VM, resource-capped)
POST   /api/v1/backtests            GET  /api/v1/backtests/{id}   GET .../export.csv
GET    /api/v1/signals/{symbol}?tf= POST /api/v1/alerts  PATCH/DELETE /api/v1/alerts/{id}
GET    /api/v1/notifications        POST /api/v1/notifications/read
GET    /api/v1/news?symbol=         (licensed provider)
POST   /api/v1/ai/analyze           (optional LLM narration over deterministic features)
```
WebSocket: `/ws/stream?streams=btcusdt@kline_1m,eurusd@ticker…` — server authenticates (first-message JWT), subscribes via Redis pub/sub, pushes `{stream, data, provenance}` frames.

## 6. Chart data model

```
Candle   { t: openTime(ms, UTC), o, h, l, c, v }
Series   Candle[]  — ascending, unique t, aligned to tf grid
Agg      aggregate(candles, n) → OHLCV merge (45m = 3×15m, 2h = 2×1h …)
View     { start: float index, bars: float } — x(i) = (i − start + 0.5)·barW
Drawings point = { t, p } (time-anchored → stable across history loads)
Indicators result = { lines[], hist[], fills[], dots[], shapes[], hlines[] } (null = warm-up)
Providers return { candles, provenance }  — UI renders provenance always
```

## 7. Market data providers & licensing; charting-library trade-offs

**Providers.**
- Binance public REST/WS (crypto): free, keyless, CORS-enabled, real-time — used by this build.
- Polygon.io / Alpaca (US stocks, licensed), Dukascopy / TwelveData (forex, licensed), CME data (futures, licensed), NewsAPI/Marketaux (news, licensed). Each plugs into `ProviderAdapter` with per-plan rate limits and attribution requirements; the `provenance` flag distinguishes real-time, 15-min-delayed and EOD plans.

**Charting library choice.** TradingView *Lightweight Charts* (Apache-2.0) was evaluated and is excellent for candles/lines/panes, but it deliberately does not provide drawing tools, price-based chart types (Renko/Kagi/P&F), volume profile, sub-pane management or SMC object layers — all required here. The delivered custom canvas engine (~1,200 lines) implements them while keeping TV-style interaction. The production frontend keeps the same engine as an internal package so the rendering layer stays proprietary-asset-free (no TradingView branding or charting-library source is used anywhere).

## 8. Security & performance model (production)

- Argon2id password hashing; short-lived access JWT + rotating refresh tokens (httpOnly cookie); RBAC (user/pro/admin) on routers.
- Rate limiting (Redis token bucket) per IP+user on auth, candles, script-run; input validation via pydantic; WS handshake auth + per-connection subscription caps.
- **Script execution sandbox (server):** the same TradeScript VM runs in a subprocess (seccomp/no-net/no-fs) with CPU-time & memory caps — never `eval`, never user code in the API process.
- Audit log for auth, script runs, alert changes; secrets via env/secret manager; nightly `pg_dump` + WAL archiving to object storage.
- Performance: Redis candle cache, WS fan-out via pub/sub, candle pages (1000/req) + BRIN indexes, debounce rendering with rAF, indicator results cached per data revision (as in this build).

**`.env.example` (backend phase):**
```ini
# --- app ---
NODE_ENV=production                 API_PORT=8000            CORS_ORIGINS=https://app.example.com
JWT_SECRET=change-me                JWT_EXPIRES_MIN=15       REFRESH_SECRET=change-me
# --- database / cache ---
DATABASE_URL=postgresql://tm:pass@postgres:5432/trademaster
REDIS_URL=redis://redis:6379/0
# --- market data providers (only the ones you enable) ---
PROVIDER_BINANCE_ENABLED=true       BINANCE_API_BASE=https://api.binance.com
PROVIDER_POLYGON_API_KEY=           PROVIDER_TWELVEDATA_API_KEY=
PROVIDER_NEWS_API_KEY=              NEWS_PROVIDER=none|newsapi|marketaux
# --- notifications ---
SMTP_URL=smtp://…                   TELEGRAM_BOT_TOKEN=
# --- limits / sandbox ---
SCRIPT_CPU_MS=1500                  SCRIPT_MEM_MB=128        RATE_LIMIT_PER_MIN=120
```

## 9. Roadmap — phases vs this delivery

| Phase | Scope | Status in this build |
|---|---|---|
| 1 | Architecture, auth, dashboard, symbol search, candlestick chart, historical data | ✅ chart/search/history done · 🔵 auth = blueprint §3/§8 (client-only build) |
| 2 | Real data, WebSocket streaming, timeframes, watchlists, drawing tools | ✅ done (Binance live + honest demo fallback) |
| 3 | Indicators, SMC, BUY/SELL signals | ✅ done |
| 4 | TradeScript editor/compiler/custom indicators | ✅ done (sandboxed VM, editor, templates, versions) |
| 5 | Strategy tester & reports | ✅ done (+CSV) |
| 6 | AI analyst, alerts, multi-chart, portfolio | ✅ done (AI = deterministic rule engine; email/Telegram channels = backend phase) |
| 7 | Security audit, performance, automated tests, deployment | ✅ 30-test suite, sandbox limits, DPR/pan perf · 🔵 server hardening & Docker deployment = blueprint |

## 10. How the delivered single-file maps to the blueprint

`trademaster-pro.html` is assembled by `scripts/tmpro/build.sh` from 20 modules that mirror the production folders: `03-core` (app/i18n/store) → `04-data` (provider adapters) → `05-chart-*` (engine+renderer) → `06-indicators` → `07-smc` → `08-signals` → `09-drawings` → `10-script-*` (TradeScript VM + editor) → `11-backtest*` → `12-alerts` → `13-*` (UI panels, layouts, tabs) → `14-ai` → `15-app` (bootstrap + self-tests). Persistence uses a `tmpro.*` localStorage namespace behind a single `TM.store` facade — the same interface the API client would implement, so migrating state to the backend is a facade swap, not a rewrite.
