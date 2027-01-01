/* ============================================================
   TRADEMASTER PRO — data.js
   Unified symbol database · provider adapters (Binance live / demo simulator)
   REST + WebSocket streaming · aggregation · history loading
   ============================================================ */

/* Symbol database. src: 'binance' = real market data (public API, no key).
   src: 'demo'   = deterministic SIMULATED series, always badged "DEMO". */
const SYMBOLS = [
  /* ---- Crypto (LIVE via Binance public API) ---- */
  { s: 'BTCUSDT', name: 'Bitcoin / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 64000, dvol: 3.6, vbase: 2.2e10 },
  { s: 'ETHUSDT', name: 'Ethereum / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 3200, dvol: 4.2, vbase: 1.1e10 },
  { s: 'SOLUSDT', name: 'Solana / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 150, dvol: 5.4, vbase: 2.4e9 },
  { s: 'BNBUSDT', name: 'BNB / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 580, dvol: 3.8, vbase: 1.2e9 },
  { s: 'XRPUSDT', name: 'XRP / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.0001, digits: 4, session: '24/7', src: 'binance', base: 0.62, dvol: 5.0, vbase: 1.6e9 },
  { s: 'ADAUSDT', name: 'Cardano / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.0001, digits: 4, session: '24/7', src: 'binance', base: 0.45, dvol: 5.2, vbase: 5e8 },
  { s: 'DOGEUSDT', name: 'Dogecoin / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.00001, digits: 5, session: '24/7', src: 'binance', base: 0.13, dvol: 6.0, vbase: 9e8 },
  { s: 'AVAXUSDT', name: 'Avalanche / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 30, dvol: 5.8, vbase: 4e8 },
  { s: 'LINKUSDT', name: 'Chainlink / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 15, dvol: 5.0, vbase: 4.5e8 },
  { s: 'DOTUSDT', name: 'Polkadot / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 6.5, dvol: 5.4, vbase: 2.5e8 },
  { s: 'LTCUSDT', name: 'Litecoin / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.01, digits: 2, session: '24/7', src: 'binance', base: 78, dvol: 4.6, vbase: 5e8 },
  { s: 'TRXUSDT', name: 'TRON / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.00001, digits: 5, session: '24/7', src: 'binance', base: 0.12, dvol: 4.4, vbase: 3e8 },
  { s: 'TONUSDT', name: 'Toncoin / TetherUS', ex: 'BINANCE', cls: 'crypto', quote: 'USDT', tick: 0.001, digits: 3, session: '24/7', src: 'binance', base: 5.6, dvol: 5.5, vbase: 2.2e8 },
  { s: 'ETHBTC', name: 'Ethereum / Bitcoin', ex: 'BINANCE', cls: 'crypto', quote: 'BTC', tick: 0.00001, digits: 5, session: '24/7', src: 'binance', base: 0.052, dvol: 3.4, vbase: 8000 },
  /* ---- Forex (demo) ---- */
  { s: 'EURUSD', name: 'Euro / U.S. Dollar', ex: 'FX', cls: 'forex', quote: 'USD', tick: 0.00001, digits: 5, session: '24/5', src: 'yahoo', y: 'EURUSD=X', base: 1.085, dvol: 0.55, vbase: 6e9 },
  { s: 'GBPUSD', name: 'British Pound / U.S. Dollar', ex: 'FX', cls: 'forex', quote: 'USD', tick: 0.00001, digits: 5, session: '24/5', src: 'yahoo', y: 'GBPUSD=X', base: 1.268, dvol: 0.62, vbase: 4e9 },
  { s: 'USDJPY', name: 'U.S. Dollar / Japanese Yen', ex: 'FX', cls: 'forex', quote: 'JPY', tick: 0.001, digits: 3, session: '24/5', src: 'yahoo', y: 'USDJPY=X', base: 151.2, dvol: 0.60, vbase: 5e9 },
  { s: 'USDCHF', name: 'U.S. Dollar / Swiss Franc', ex: 'FX', cls: 'forex', quote: 'USD', tick: 0.00001, digits: 5, session: '24/5', src: 'yahoo', y: 'USDCHF=X', base: 0.897, dvol: 0.52, vbase: 2e9 },
  { s: 'AUDUSD', name: 'Australian Dollar / U.S. Dollar', ex: 'FX', cls: 'forex', quote: 'USD', tick: 0.00001, digits: 5, session: '24/5', src: 'yahoo', y: 'AUDUSD=X', base: 0.659, dvol: 0.58, vbase: 2.4e9 },
  { s: 'USDCAD', name: 'U.S. Dollar / Canadian Dollar', ex: 'FX', cls: 'forex', quote: 'USD', tick: 0.00001, digits: 5, session: '24/5', src: 'yahoo', y: 'USDCAD=X', base: 1.358, dvol: 0.5, vbase: 2.4e9 },
  { s: 'NZDUSD', name: 'New Zealand Dollar / U.S. Dollar', ex: 'FX', cls: 'forex', quote: 'USD', tick: 0.00001, digits: 5, session: '24/5', src: 'yahoo', y: 'NZDUSD=X', base: 0.609, dvol: 0.6, vbase: 1.4e9 },
  { s: 'EURJPY', name: 'Euro / Japanese Yen', ex: 'FX', cls: 'forex', quote: 'JPY', tick: 0.001, digits: 3, session: '24/5', src: 'yahoo', y: 'EURJPY=X', base: 164.1, dvol: 0.66, vbase: 2.2e9 },
  { s: 'GBPJPY', name: 'British Pound / Japanese Yen', ex: 'FX', cls: 'forex', quote: 'JPY', tick: 0.001, digits: 3, session: '24/5', src: 'yahoo', y: 'GBPJPY=X', base: 191.8, dvol: 0.78, vbase: 1.8e9 },
  { s: 'EURGBP', name: 'Euro / British Pound', ex: 'FX', cls: 'forex', quote: 'GBP', tick: 0.00001, digits: 5, session: '24/5', src: 'yahoo', y: 'EURGBP=X', base: 0.855, dvol: 0.42, vbase: 1.2e9 },
  { s: 'USDBRL', name: 'U.S. Dollar / Brazilian Real', ex: 'FX', cls: 'forex', quote: 'BRL', tick: 0.0001, digits: 4, session: '24/5', src: 'yahoo', y: 'USDBRL=X', base: 5.02, dvol: 0.95, vbase: 6e8 },
  /* ---- Stocks (demo) ---- */
  { s: 'AAPL', name: 'Apple Inc.', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'AAPL', base: 191.5, dvol: 1.5, vbase: 6e9 },
  { s: 'MSFT', name: 'Microsoft Corporation', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'MSFT', base: 377.0, dvol: 1.4, vbase: 7e9 },
  { s: 'GOOGL', name: 'Alphabet Inc. (Class A)', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'GOOGL', base: 141.8, dvol: 1.7, vbase: 5e9 },
  { s: 'AMZN', name: 'Amazon.com Inc.', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'AMZN', base: 178.4, dvol: 1.8, vbase: 6e9 },
  { s: 'TSLA', name: 'Tesla Inc.', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'TSLA', base: 178.3, dvol: 3.4, vbase: 1.8e10 },
  { s: 'NVDA', name: 'NVIDIA Corporation', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'NVDA', base: 121.9, dvol: 3.0, vbase: 2.4e10 },
  { s: 'META', name: 'Meta Platforms Inc.', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'META', base: 496.0, dvol: 2.2, vbase: 9e9 },
  { s: 'NFLX', name: 'Netflix Inc.', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'NFLX', base: 612.5, dvol: 2.0, vbase: 4e9 },
  { s: 'AMD', name: 'Advanced Micro Devices', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'AMD', base: 145.4, dvol: 2.8, vbase: 6e9 },
  { s: 'INTC', name: 'Intel Corporation', ex: 'NASDAQ', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'INTC', base: 35.6, dvol: 2.4, vbase: 4e9 },
  { s: 'JPM', name: 'JPMorgan Chase & Co.', ex: 'NYSE', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'JPM', base: 196.6, dvol: 1.3, vbase: 5e9 },
  { s: 'KO', name: 'The Coca-Cola Company', ex: 'NYSE', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'KO', base: 61.0, dvol: 0.9, vbase: 1.6e9 },
  { s: 'MCD', name: "McDonald's Corporation", ex: 'NYSE', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'MCD', base: 292.7, dvol: 1.0, vbase: 1.4e9 },
  { s: 'BA', name: 'The Boeing Company', ex: 'NYSE', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'BA', base: 168.0, dvol: 2.1, vbase: 3e9 },
  { s: 'DIS', name: 'The Walt Disney Company', ex: 'NYSE', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'DIS', base: 95.9, dvol: 1.6, vbase: 2.6e9 },
  { s: 'BABA', name: 'Alibaba Group Holding Ltd', ex: 'NYSE', cls: 'stock', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: 'BABA', base: 71.5, dvol: 2.6, vbase: 5e9 },
  { s: '2222', name: 'Saudi Aramco', ex: 'TADAWUL', cls: 'stock', quote: 'SAR', tick: 0.01, digits: 2, session: '10:00-15:00 AST', src: 'yahoo', y: '2222.SR', base: 28.1, dvol: 0.8, vbase: 4e9 },
  /* ---- Indices (demo) ---- */
  { s: 'NAS100', name: 'US Tech 100 Index (NASDAQ)', ex: 'INDEX', cls: 'index', quote: 'USD', tick: 0.25, digits: 2, session: '24/5 (CFD)', src: 'yahoo', y: '^NDX', base: 20250, dvol: 1.3, vbase: 0 },
  { s: 'SPX500', name: 'S&P 500 Index', ex: 'INDEX', cls: 'index', quote: 'USD', tick: 0.25, digits: 2, session: '24/5 (CFD)', src: 'yahoo', y: '^GSPC', base: 5980, dvol: 0.9, vbase: 0 },
  { s: 'DJI30', name: 'Dow Jones Industrial Average', ex: 'INDEX', cls: 'index', quote: 'USD', tick: 1, digits: 2, session: '24/5 (CFD)', src: 'yahoo', y: '^DJI', base: 43900, dvol: 0.85, vbase: 0 },
  { s: 'DAX40', name: 'DAX 40 Index (Germany)', ex: 'INDEX', cls: 'index', quote: 'EUR', tick: 0.5, digits: 2, session: '09:00-17:30 CET', src: 'yahoo', y: '^GDAXI', base: 20400, dvol: 1.0, vbase: 0 },
  { s: 'FTSE100', name: 'FTSE 100 Index (UK)', ex: 'INDEX', cls: 'index', quote: 'GBP', tick: 0.5, digits: 2, session: '08:00-16:30 GMT', src: 'yahoo', y: '^FTSE', base: 8260, dvol: 0.8, vbase: 0 },
  { s: 'NI225', name: 'Nikkei 225 Index (Japan)', ex: 'INDEX', cls: 'index', quote: 'JPY', tick: 1, digits: 2, session: '09:00-15:00 JST', src: 'yahoo', y: '^N225', base: 39100, dvol: 1.2, vbase: 0 },
  { s: 'TASI', name: 'Tadawul All Share Index', ex: 'INDEX', cls: 'index', quote: 'SAR', tick: 0.1, digits: 2, session: '10:00-15:00 AST', src: 'yahoo', y: 'TASI.SR', base: 11850, dvol: 0.7, vbase: 0 },
  { s: 'VIX', name: 'CBOE Volatility Index', ex: 'INDEX', cls: 'index', quote: 'USD', tick: 0.01, digits: 2, session: '09:30-16:00 ET', src: 'yahoo', y: '^VIX', base: 14.8, dvol: 6.5, vbase: 0 },
  /* ---- Commodities (demo) ---- */
  { s: 'XAUUSD', name: 'Gold Spot / U.S. Dollar', ex: 'OANDA', cls: 'commodity', quote: 'USD', tick: 0.01, digits: 2, session: '23/5', src: 'yahoo', y: 'GC=F', base: 2650, dvol: 0.85, vbase: 0 },
  { s: 'XAGUSD', name: 'Silver Spot / U.S. Dollar', ex: 'OANDA', cls: 'commodity', quote: 'USD', tick: 0.001, digits: 3, session: '23/5', src: 'yahoo', y: 'SI=F', base: 30.6, dvol: 1.6, vbase: 0 },
  { s: 'USOIL', name: 'Crude Oil WTI', ex: 'NYMEX', cls: 'commodity', quote: 'USD', tick: 0.01, digits: 2, session: '23/5 CME', src: 'yahoo', y: 'CL=F', base: 70.2, dvol: 2.0, vbase: 0 },
  { s: 'UKOIL', name: 'Crude Oil Brent', ex: 'ICE', cls: 'commodity', quote: 'USD', tick: 0.01, digits: 2, session: '23/5 ICE', src: 'yahoo', y: 'BZ=F', base: 74.0, dvol: 1.9, vbase: 0 },
  { s: 'NATGAS', name: 'Natural Gas', ex: 'NYMEX', cls: 'commodity', quote: 'USD', tick: 0.001, digits: 3, session: '23/5 CME', src: 'yahoo', y: 'NG=F', base: 2.85, dvol: 3.4, vbase: 0 },
  { s: 'COPPER', name: 'Copper', ex: 'COMEX', cls: 'commodity', quote: 'USD', tick: 0.0005, digits: 4, session: '23/5 COMEX', src: 'yahoo', y: 'HG=F', base: 4.15, dvol: 1.5, vbase: 0 },
  /* ---- Futures (demo) ---- */
  { s: 'ES1!', name: 'E-mini S&P 500 Futures (front)', ex: 'CME', cls: 'futures', quote: 'USD', tick: 0.25, digits: 2, session: '23/5 CME Globex', src: 'yahoo', y: 'ES=F', base: 5990, dvol: 0.9, vbase: 0 },
  { s: 'NQ1!', name: 'E-mini NASDAQ 100 Futures (front)', ex: 'CME', cls: 'futures', quote: 'USD', tick: 0.25, digits: 2, session: '23/5 CME Globex', src: 'yahoo', y: 'NQ=F', base: 20320, dvol: 1.3, vbase: 0 },
  { s: 'GC1!', name: 'Gold Futures (front)', ex: 'COMEX', cls: 'futures', quote: 'USD', tick: 0.1, digits: 1, session: '23/5 COMEX', src: 'yahoo', y: 'GC=F', base: 2662, dvol: 0.9, vbase: 0 },
  { s: 'SI1!', name: 'Silver Futures (front)', ex: 'COMEX', cls: 'futures', quote: 'USD', tick: 0.005, digits: 3, session: '23/5 COMEX', src: 'yahoo', y: 'SI=F', base: 30.9, dvol: 1.7, vbase: 0 },
  { s: 'CL1!', name: 'Light Crude Oil Futures (front)', ex: 'NYMEX', cls: 'futures', quote: 'USD', tick: 0.01, digits: 2, session: '23/5 NYMEX', src: 'yahoo', y: 'CL=F', base: 70.3, dvol: 2.1, vbase: 0 },
  { s: '6E1!', name: 'Euro FX Futures (front)', ex: 'CME', cls: 'futures', quote: 'USD', tick: 0.00005, digits: 5, session: '23/5 CME Globex', src: 'yahoo', y: '6E=F', base: 1.086, dvol: 0.55, vbase: 0 }
];
const SYM_MAP = {}; SYMBOLS.forEach(s => { SYM_MAP[s.s] = s; });
TM.SYMBOLS = SYMBOLS; TM.SYM_MAP = SYM_MAP;
TM.CLASS_LABEL = { forex: 'm_forex', crypto: 'm_crypto', stock: 'm_stocks', index: 'm_indices', commodity: 'm_commodities', futures: 'm_futures' };

/* ---------------- deterministic demo simulator ---------------- */
const _rng = {
  hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; },
  mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; },
  gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
};
function alignOpen(t, tf) {
  const ms = TM.TF_MS[tf];
  if (tf === '1M') { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
  if (tf === '1w') { const d = new Date(t); const day = (d.getUTCDay() + 6) % 7; const mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * 86400000; return mon; }
  return Math.floor(t / ms) * ms;
}
function genDemo(meta, tf, count, endT) {
  count = Math.min(count || 1200, 5000);
  const tfMin = TM.TF_MIN[tf], tfMs = TM.TF_MS[tf];
  const dayKey = new Date(endT == null ? Date.now() : endT).toISOString().slice(0, 10);
  const rng = _rng.mulberry(_rng.hash(meta.s + '|' + tf + '|' + dayKey));
  const sigma = (meta.dvol / 100) * Math.sqrt(tfMin / 1440);
  const lastT = alignOpen(endT == null ? Date.now() : endT, tf);
  const n = count + 60;
  let c = meta.base, drift = 0, since = 0;
  const out = [];
  for (let i = 0; i < n; i++) {
    if (since <= 0) { drift = (rng() - 0.5) * 0.5 * sigma; since = 40 + Math.floor(rng() * 180); }
    since--;
    const t = lastT - (n - 1 - i) * tfMs;
    const o = c;
    const ret = drift * (1 + 0.6 * _rng.gauss(rng)) + sigma * _rng.gauss(rng) * (rng() < 0.03 ? 2.5 : 1);
    c = o * Math.exp(ret);
    const wick = Math.abs(_rng.gauss(rng)) * sigma * 0.45;
    const h = Math.max(o, c) * (1 + wick * (0.4 + rng()));
    const l = Math.min(o, c) * (1 - wick * (0.4 + rng()));
    const vv = meta.vbase > 0 ? (meta.vbase * tfMin / 1440) * (0.35 + 1.3 * rng() * (1 + Math.abs(ret) / sigma)) : Math.round(800 + 2200 * rng());
    out.push({ t, o: +o.toFixed(meta.digits), h: +h.toFixed(meta.digits), l: +l.toFixed(meta.digits), c: +c.toFixed(meta.digits), v: +vv.toFixed(1) });
  }
  return out.slice(60);
}
function genDemoBefore(meta, tf, count, tEnd, startClose) {
  const tfMs = TM.TF_MS[tf], tfMin = TM.TF_MIN[tf];
  const rng = _rng.mulberry(_rng.hash(meta.s + '|b|' + Math.floor(tEnd / tfMs)));
  const sigma = (meta.dvol / 100) * Math.sqrt(tfMin / 1440);
  const closes = []; let c = 1, drift = 0, since = 0;
  for (let i = 0; i < count; i++) {
    if (since <= 0) { drift = (rng() - 0.5) * 0.4 * sigma; since = 40 + Math.floor(rng() * 160); }
    since--;
    closes.push(c *= Math.exp(drift + sigma * _rng.gauss(rng)));
  }
  const k = startClose / closes[closes.length - 1];
  const out = []; let prevC = null;
  for (let i = 0; i < count; i++) {
    const t = alignOpen(tEnd, tf) - (count - i) * tfMs;
    const cc = closes[i] * k;
    const o = prevC == null ? cc * (1 - sigma * 0.3) : prevC;
    const wick = Math.abs(_rng.gauss(rng)) * sigma * 0.45;
    const h = Math.max(o, cc) * (1 + wick), l = Math.min(o, cc) * (1 - wick);
    const vv = meta.vbase > 0 ? (meta.vbase * tfMin / 1440) * (0.35 + 1.3 * rng()) : Math.round(800 + 2200 * rng());
    out.push({ t, o: +o.toFixed(meta.digits), h: +h.toFixed(meta.digits), l: +l.toFixed(meta.digits), c: +cc.toFixed(meta.digits), v: +vv.toFixed(1) });
    prevC = cc;
  }
  return out;
}
TM.demo = { gen: genDemo, before: genDemoBefore, align: alignOpen };

/* ---------------- aggregation ----------------
   Epoch-bucket aggregation: groups by time bucket (factor × baseMs) so the last
   bucket is always aligned to the clock regardless of where a fetch window starts.
   Without baseMs it falls back to sequential grouping (original behaviour). */
function aggregate(candles, factor, baseMs) {
  if (factor <= 1) return candles.slice();
  if (!baseMs) {
    const out = [];
    for (const k of candles) {
      const last = out[out.length - 1];
      if (!last || last._n >= factor) out.push({ t: k.t, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v, _n: 1 });
      else { last.h = Math.max(last.h, k.h); last.l = Math.min(last.l, k.l); last.c = k.c; last.v += k.v; last._n++; }
    }
    out.forEach(k => delete k._n);
    return out;
  }
  const step = factor * baseMs;
  const out = [];
  for (const k of candles) {
    const b = Math.floor(k.t / step) * step;
    const last = out[out.length - 1];
    if (!last || last.t !== b) out.push({ t: b, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v });
    else { last.h = Math.max(last.h, k.h); last.l = Math.min(last.l, k.l); last.c = k.c; last.v += k.v; }
  }
  return out;
}
TM.aggregate = aggregate;

/* ---------------- Binance provider ---------------- */
const Binance = {
  rest: 'https://api.binance.com',
  ok: null, latency: null,
  async klines(sym, interval, limit, endTime) {
    const t0 = performance.now();
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 9000);
    try {
      let url = Binance.rest + '/api/v3/klines?symbol=' + sym + '&interval=' + interval + '&limit=' + (limit || 1000);
      if (endTime) url += '&endTime=' + endTime;
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const raw = await r.json();
      if (!Array.isArray(raw)) throw new Error('bad payload');
      Binance.latency = Math.round(performance.now() - t0); Binance.ok = true;
      return raw.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
    } finally { clearTimeout(to); }
  },
  async tickers24h(list) {
    if (!list.length) return [];
    const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 9000);
    try {
      const url = Binance.rest + '/api/v3/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(list));
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(to); }
  }
};

/* ---------------- Yahoo Finance provider ----------------
   Real OHLC for stocks / indices / commodities / futures / FX pairs.
   Browsers without a relay cannot read Yahoo (no CORS header) — the attempt
   fails fast once per session and the chain falls back (ECB for FX, demo else).
   With the optional local relay (settings) everything is genuinely live. */
const Yahoo = {
  ok: null, latency: null, directOk: null, relayOk: null,
  relay() { const r = String(TM.store.get('relayUrl', '') || '').trim(); return r ? r.replace(/\/+$/, '') : null; },
  yahooUrl(ySym, interval, range) {
    return 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(ySym) +
      '?interval=' + interval + '&range=' + range + '&includePrePost=false';
  },
  buildUrl(ySym, interval, range) {
    const u = this.yahooUrl(ySym, interval, range);
    const r = this.relay();
    return r ? r + '/?q=' + encodeURIComponent(u) : u;
  },
  /* pure: v8 chart payload → [{t,o,h,l,c,v}] (also used by selftests) */
  parse(res) {
    const r = res && res.chart && res.chart.result && res.chart.result[0];
    if (!r || !r.timestamp || !r.indicators || !r.indicators.quote || !r.indicators.quote[0]) throw new Error('bad payload');
    const q = r.indicators.quote[0];
    const out = [];
    for (let i = 0; i < r.timestamp.length; i++) {
      const c = q.close[i];
      if (c == null || !isFinite(c)) continue;
      const o = q.open[i] != null && isFinite(q.open[i]) ? q.open[i] : c;
      out.push({ t: r.timestamp[i] * 1000, o, h: (q.high[i] != null && isFinite(q.high[i])) ? Math.max(q.high[i], o, c) : Math.max(o, c), l: (q.low[i] != null && isFinite(q.low[i])) ? Math.min(q.low[i], o, c) : Math.min(o, c), c, v: (q.volume[i] != null && isFinite(q.volume[i])) ? q.volume[i] : 0 });
    }
    if (!out.length) throw new Error('empty series');
    return out;
  },
  async chart(ySym, interval, range) {
    const t0 = performance.now();
    const viaRelay = !!this.relay();
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(this.buildUrl(ySym, interval, range), { signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const bars = Yahoo.parse(j);
      Yahoo.latency = Math.round(performance.now() - t0);
      Yahoo.ok = true;
      if (viaRelay) Yahoo.relayOk = true; else Yahoo.directOk = true;
      return bars;
    } catch (e) {
      if (viaRelay) Yahoo.relayOk = false;
      else if (Yahoo.directOk == null) Yahoo.directOk = false; /* CORS-blocked: remember for the session */
      throw e;
    } finally { clearTimeout(to); }
  },
  /* last price + prev-close % from a small daily fetch (watchlist quotes) */
  async quote(ySym) {
    const bars = await this.chart(ySym, '1d', '5d');
    const last = bars[bars.length - 1], prev = bars.length >= 2 ? bars[bars.length - 2] : null;
    return { price: last.c, pct: prev && prev.c ? (last.c / prev.c - 1) * 100 : 0, high: last.h, low: last.l, vol: last.v, ts: Date.now(), live: true };
  }
};
TM.Yahoo = Yahoo;

/* Yahoo interval / range mapping (per app timeframe).
   1s has no Yahoo interval — crypto serves it natively via Binance; other
   classes fall back to the demo simulator. 3m must aggregate from the 1m base:
   5m is not divisible by 3, so mapping 3m→5m would silently produce 15m bars. */
TM.YAHOO_TF = { '1m': '1m', '3m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '45m': '15m', '1h': '60m', '2h': '60m', '4h': '60m', '1d': '1d', '1w': '1wk', '1M': '1mo' };
TM.YAHOO_AGG = { '3m': [3, 60000], '45m': [3, 15 * 60000], '2h': [2, 60 * 60000], '4h': [4, 60 * 60000] };
TM.YAHOO_RANGE = { '1m': '7d', '3m': '7d', '5m': '60d', '15m': '60d', '30m': '60d', '45m': '60d', '1h': '6mo', '2h': '730d', '4h': '730d', '1d': '5y', '1w': '10y', '1M': 'max' };
TM.YAHOO_POLL = { '1m': '2d', '3m': '5d', '5m': '5d', '15m': '5d', '30m': '10d', '45m': '10d', '1h': '1mo', '2h': '3mo', '4h': '3mo', '1d': '3mo', '1w': '2y', '1M': '5y' };
/* Binance serves every app timeframe natively except 45m → aggregate 3×15m.
   binanceBars() is the single place that knows about Binance aggregation. */
TM.BINANCE_AGG = { '45m': [3, 15 * 60000] };
function binanceBars(fetched, tf) {
  const ag = TM.BINANCE_AGG[tf];
  return ag ? aggregate(fetched, ag[0], ag[1]) : fetched;
}
TM.binanceBars = binanceBars;
/* fetch → app timeframe (slicing + bucket aggregation) — shared by panel load & poll */
function yahooBars(fetched, tf, maxBars) {
  let bars = fetched.slice(-(maxBars || 1500));
  const ag = TM.YAHOO_AGG[tf];
  if (ag) bars = aggregate(bars, ag[0], ag[1]);
  return bars;
}
TM.yahooBars = yahooBars;

/* ---------------- ECB FX provider (Frankfurter, CORS-open, keyless) ----------------
   European Central Bank reference rates: one daily fix per currency pair.
   Used as the no-relay fallback for FX daily/weekly/monthly + FX watchlist quotes. */
const ECB = {
  ok: null, _last: null, _hist: null,
  base: 'https://api.frankfurter.dev/v1',
  CUR: 'USD,JPY,CHF,AUD,CAD,NZD,GBP,BRL',
  fxPair(sym) { return /^[A-Z]{6}$/.test(sym) ? [sym.slice(0, 3), sym.slice(3)] : null; },
  /* pure: cross rate from EUR-base rates (also used by selftests) */
  cross(rates, from, to) {
    if (!rates) return null;
    if (from === to) return 1;
    const rF = from === 'EUR' ? 1 : rates[from];
    const rT = to === 'EUR' ? 1 : rates[to];
    if (!isFinite(rF) || !isFinite(rT) || !rF || !rT) return null;
    return rT / rF;
  },
  async latest() {
    if (this._last && Date.now() - this._last.ts < 300000) return this._last;
    const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(ECB.base + '/latest?base=EUR&symbols=' + ECB.CUR, { signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j.rates) throw new Error('bad payload');
      ECB.ok = true;
      ECB._last = { rates: j.rates, date: j.date, ts: Date.now() };
      return ECB._last;
    } catch (e) { ECB.ok = false; throw e; }
    finally { clearTimeout(to); }
  },
  /* daily EUR-base history for candles (cached per calendar day) */
  async hist(days) {
    if (this._hist && this._hist.day === new Date().toISOString().slice(0, 10)) return this._hist;
    const end = new Date(), start = new Date(Date.now() - (days || 400) * 86400000);
    const url = ECB.base + '/' + start.toISOString().slice(0, 10) + '..' + end.toISOString().slice(0, 10) + '?base=EUR&symbols=' + ECB.CUR;
    const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j.rates) throw new Error('bad payload');
      ECB.ok = true;
      ECB._hist = { rates: j.rates, day: new Date().toISOString().slice(0, 10) };
      return ECB._hist;
    } finally { clearTimeout(to); }
  },
  /* pure: daily candles (o=h=l=c=fix, t=midnight UTC) for one pair (also used by selftests) */
  pairSeries(sym, rec, digits) {
    const pr = this.fxPair(sym);
    if (!pr || !rec || !rec.rates) return null;
    const out = [];
    for (const d of Object.keys(rec.rates).sort()) {
      const c = this.cross(rec.rates[d], pr[0], pr[1]);
      if (c == null) continue;
      const f = +c.toFixed(digits == null ? 5 : digits);
      out.push({ t: Date.parse(d + 'T00:00:00Z'), o: f, h: f, l: f, c: f, v: 0 });
    }
    return out;
  },
  /* pure: aggregate daily fix candles to 1w / 1M by calendar alignment */
  aggDaily(ser, tf) {
    if (tf !== '1w' && tf !== '1M') return ser;
    const out = [];
    for (const k of ser) {
      const key = alignOpen(k.t, tf);
      const last = out[out.length - 1];
      if (!last || last.t !== key) out.push({ t: key, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v });
      else { last.h = Math.max(last.h, k.h); last.l = Math.min(last.l, k.l); last.c = k.c; last.v += k.v; }
    }
    return out;
  }
};
TM.ECB = ECB;
TM.ECB_TF = { '1d': 1, '1w': 1, '1M': 1 };

/* WebSocket manager: kline/ticker streams with auto-reconnect.
   The chart "freezing" until a manual reload had two roots here: the old retry
   cap surrendered forever after 8 failed reconnects (flaky mobile networks),
   and backgrounded PWAs get their socket killed without any close event —
   nothing ever fired to reconnect on return. So: retries never give up
   (backoff capped at 15s), a watchdog force-heals a socket gone silent, and
   coming back to the foreground re-checks the connection instantly. */
const WS = {
  sock: null, want: new Map(), handlers: new Map(), tries: 0, alive: false, lastMsg: 0, connectAt: 0,
  ensure(force) {
    const spec = Array.from(WS.want.keys()).sort().join('/');
    if (WS.sock && WS.sock._spec === spec && !force) return;
    if (WS.sock) { WS.sock._noretry = true; try { WS.sock.close(); } catch (e) {} WS.sock = null; }
    if (!spec) { WS.alive = false; return; }
    let s;
    try { s = new WebSocket('wss://stream.binance.com:9443/stream?streams=' + spec); } catch (e) { WS.alive = false; return; }
    s._spec = spec;
    WS.sock = s;
    WS.lastMsg = Date.now(); WS.connectAt = Date.now();   /* CONNECTING-stuck detection (watchdog below) */
    s.onopen = () => { WS.tries = 0; WS.alive = true; WS.lastMsg = Date.now(); TM.bus.emit('wsState', true); };
    s.onmessage = (ev) => {
      WS.lastMsg = Date.now();
      try {
        const m = JSON.parse(ev.data);
        if (!m.stream) return;
        const hs = WS.handlers.get(m.stream);
        if (hs) hs.forEach(fn => { try { fn(m.data); } catch (e) {} });
      } catch (e) {}
    };
    s.onclose = () => {
      WS.alive = false; TM.bus.emit('wsState', false);
      /* forget a naturally-dead socket: ensure() must not mistake it for a
         live one just because its stream spec still matches (this was the
         real reason auto-reconnect never rebuilt the connection) */
      if (WS.sock === s) WS.sock = null;
      if (s._noretry) return; /* deliberate close (spec change / heal): a fresh socket already replaces it */
      if (WS.want.size) { WS.tries++; setTimeout(() => { if (WS.want.size) WS.ensure(); }, Math.min(1200 * WS.tries, 15000)); }
    };
    s.onerror = () => { try { s.close(); } catch (e) {} };
  },
  sub(stream, fn) {
    if (!WS.handlers.get(stream)) WS.handlers.set(stream, new Set());
    WS.handlers.get(stream).add(fn);
    WS.want.set(stream, 1); WS.ensure();
  },
  unsub(stream, fn) {
    const hs = WS.handlers.get(stream); if (hs) hs.delete(fn);
    if (hs && hs.size === 0) { WS.handlers.delete(stream); WS.want.delete(stream); WS.ensure(); }
  },
  get state() { return WS.alive ? 'ws' : (WS.want.size ? 'connecting' : 'idle'); }
};
/* silence watchdog: Binance kline/ticker streams push at least every ~2s, so
   45s of quiet means the socket is half-dead (the classic state after the OS
   suspends the app in the background — no close event ever arrives) */
setInterval(() => {
  if (!WS.want.size || document.hidden) return;
  const s = WS.sock;
  if (!s || s.readyState === 3) { WS.ensure(true); return; }
  /* a handshake swallowed by a proxy / network switch stays in CONNECTING
     forever with NO open, close or error event — the old watchdog exempted
     that state ("connecting — let it finish") for good, which was one of the
     roots of "the chart freezes until I reload". Give it 20s, then rebuild. */
  if (s.readyState === 0) { if (Date.now() - (WS.connectAt || 0) > 20000) { WS.tries = 0; WS.ensure(true); } return; }
  if (s.readyState !== 1) return; /* closing — let it finish */
  if (Date.now() - WS.lastMsg > 45000) { WS.tries = 0; WS.ensure(true); }
}, 10000);
/* returning to the foreground: heal immediately instead of waiting for the
   next watchdog tick, and give the user's retry budget a fresh start.
   Canvases also come back stale after a mobile suspend (purged bitmaps,
   dropped rAF frames) — force every panel to re-measure and repaint instead
   of trusting the old frozen frame. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !WS.want.size) return;
  WS.tries = 0;
  const s = WS.sock;
  if (!s || s.readyState >= 2 || Date.now() - WS.lastMsg > 20000) WS.ensure(true);
  if (TM.charts) TM.charts.each(p => { try { p.resize(); } catch (e) {} });
});
/* per-panel staleness healer: when the shared socket is demonstrably receiving
   messages but a live panel has applied no kline for 75s, that panel's own
   stream registration is broken (the classic "chart frozen, everything else
   fine" state) — rebuild its data chain instead of waiting for the user to
   notice and refresh. Also recovers a loadPanel stuck past 60s (loading
   forever skips every other healer — the worst kind of freeze).
   Panels in demo mode and sockets that are themselves silent are left alone:
   the WS watchdog above owns dead-socket healing. */
setInterval(() => {
  if (document.hidden || !TM.charts) return;
  TM.charts.each(p => {
    if (p._healing) return;
    /* stuck loader: fetches abort at 9s, so loading for a minute means
       something else hung — a fresh loadPanel is the only way out */
    if (p.loading && p._loadAt && Date.now() - p._loadAt > 60000 && p.mode !== 'demo') {
      p._healing = true;
      TM.log('Data load stuck for 60s — reloading ' + p.symbol + ' ' + p.tf, 'warn');
      Promise.resolve(TM.data.loadPanel(p)).catch(() => {}).finally(() => { p._healing = false; });
      return;
    }
    if (p.mode !== 'live' || p.srcTag !== 'binance' || !p._klineStream || p.loading) return;
    if (!WS.sock || WS.sock.readyState !== 1 || Date.now() - WS.lastMsg > 20000) return;
    if (Date.now() - (p._lastApplyAt || 0) > 75000) {
      p._healing = true;
      TM.log('No live bars for 75s while the stream is alive — reloading ' + p.symbol + ' ' + p.tf, 'warn');
      Promise.resolve(TM.data.loadPanel(p)).catch(() => {}).finally(() => { p._healing = false; });
    }
  });
}, 20000);

/* last-resort healer: 5 minutes without a single applied kline on a visible,
   online page means every narrower guard above failed to notice (WS stuck in
   a state it never reports, a half-dead panel nobody caught). Reload the
   panel's whole chain — REST snapshot + fresh stream registration. This is
   the state that used to require the manual reload button. */
setInterval(() => {
  if (document.hidden || !TM.charts || navigator.onLine === false) return;
  TM.charts.each(p => {
    if (p.mode !== 'live' || p.srcTag !== 'binance' || !p._klineStream || p.loading || p._healing) return;
    if (Date.now() - (p._lastApplyAt || 0) > 300000) {
      p._healing = true;
      TM.log('Live bars stuck for 5 min — full reload of ' + p.symbol + ' ' + p.tf, 'warn');
      WS.tries = 0; WS.ensure(true);
      Promise.resolve(TM.data.loadPanel(p)).catch(() => {}).finally(() => { p._healing = false; });
    }
  });
}, 60000);

/* ---------------- central data manager ---------------- */
TM.tickers = {};   // SYM -> {price, pct, high, low, vol, ts}

/* ---- last-live ticker cache (localStorage) ----
   Reloading used to blank the watchlist back to DEMO badges until every fresh
   quote landed. Restoring the last REAL prices (simulated ones are never
   saved) keeps rows honest while refreshes are in flight. Entries older than
   a week are dropped so a long absence cannot present stale prices. */
function saveTickers() {
  try {
    const out = {};
    for (const s in TM.tickers) {
      const t = TM.tickers[s];
      if (t && (t.live || t.ecb) && isFinite(t.price)) out[s] = { price: t.price, pct: t.pct || 0, high: t.high, low: t.low, vol: t.vol || 0, ts: t.ts, live: 1, ecb: t.ecb ? 1 : 0 };
    }
    if (Object.keys(out).length) TM.store.set('lastTickers', out);
  } catch (e) {}
}
function loadTickers() {
  const saved = TM.store.get('lastTickers', null);
  if (!saved || typeof saved !== 'object') return;
  const week = 7 * 86400000;
  for (const s in saved) {
    const t = saved[s];
    if (t && isFinite(t.price) && t.ts && Date.now() - t.ts < week) TM.tickers[s] = { price: t.price, pct: t.pct || 0, high: t.high, low: t.low, vol: t.vol || 0, ts: t.ts, live: true, ecb: !!t.ecb, cached: true };
  }
}
let _tkSaveTimer = null;
function scheduleTickerSave() {
  if (_tkSaveTimer) return;
  _tkSaveTimer = setTimeout(() => { _tkSaveTimer = null; saveTickers(); }, 10000);
}
loadTickers();
TM.bus.on('tick', scheduleTickerSave);
TM.bus.on('tickers', scheduleTickerSave);

TM.data = {
  panels: new Set(),
  watchList: [],
  _seriesCache: new Map(),   // sym|tf -> {candles, mode, ts}
  _demoTickTimer: null,

  async loadPanel(panel, opts) {
    opts = opts || {};
    /* a reload (symbol / TF / relay change) must first drop the panel's old
       stream + poll timer, otherwise stale pollers and kline handlers stack
       up and slowly choke the app (the "chart hangs after a while" bug) */
    this.unsubscribePanel(panel);
    panel.loading = true; panel._loadAt = Date.now(); panel.render();
    panel._bb = null; /* last raw base-interval bar cache (WS bucket merge) */
    const meta = SYM_MAP[panel.symbol] || SYMBOLS[0];
    const tf = panel.tf;
    const key = meta.s + '|' + tf;
    let candles = null, mode = 'demo', srcTag = 'demo';
    /* 1) Binance (crypto) — REST klines */
    if (meta.src === 'binance' && !opts.forceDemo) {
      try {
        const bi = TM.BINANCE_TF[tf];
        const fetched = await Binance.klines(meta.s, bi, 1000);
        candles = binanceBars(fetched, tf);
        mode = 'live'; srcTag = 'binance';
      } catch (e) {
        TM.log('Binance unreachable (' + meta.s + ' ' + tf + '): ' + e.message + ' — falling back to demo', 'warn');
        candles = null;
      }
    }
    /* 2) Yahoo Finance (stocks / indices / commodities / futures / FX) — relay first, then direct */
    if (!candles && meta.src === 'yahoo' && !opts.forceDemo && TM.YAHOO_TF[tf]) {
      if (Yahoo.relay() || Yahoo.directOk !== false) {
        try {
          const fetched = await Yahoo.chart(meta.y, TM.YAHOO_TF[tf], TM.YAHOO_RANGE[tf]);
          candles = yahooBars(fetched, tf);
          mode = 'live'; srcTag = 'yahoo';
        } catch (e) {
          TM.log('Yahoo unreachable (' + meta.y + ' ' + tf + '): ' + e.message + ' — ' + (meta.cls === 'forex' ? 'ECB fallback' : 'demo fallback'), 'warn');
        }
      }
    }
    /* 3) ECB reference rates (FX daily/weekly/monthly without a relay) */
    if (!candles && meta.src === 'yahoo' && meta.cls === 'forex' && TM.ECB_TF[tf] && !opts.forceDemo) {
      try {
        const rec = await ECB.hist(400);
        const ser = ECB.pairSeries(meta.s, rec, meta.digits);
        if (ser && ser.length > 50) { candles = ECB.aggDaily(ser, tf); mode = 'live'; srcTag = 'ecb'; }
      } catch (e) { TM.log('ECB unreachable (' + meta.s + '): ' + e.message + ' — demo fallback', 'warn'); }
    }
    /* 4) offline / unsupported timeframe → deterministic demo series */
    if (!candles) { candles = genDemo(meta, tf, 1200); mode = 'demo'; srcTag = 'demo'; }
    this._seriesCache.set(key, { candles, mode, srcTag, ts: Date.now() });
    panel.loading = false;
    panel._lastApplyAt = Date.now();   /* fresh load = fresh grace period for the staleness healer */
    panel.setSeries(candles, mode);
    panel.srcTag = srcTag;
    if (mode === 'live') {
      if (srcTag === 'binance') this.subscribePanel(panel);
      else this.subscribePoll(panel);
    } else this.startDemoTicks();
    TM.bus.emit('panelData', panel);
    return { mode, srcTag };
  },

  subscribePanel(panel) {
    if (panel._klineStream) { WS.unsub(panel._klineStream, panel._klineFn); panel._klineStream = null; } /* self-heal: never stack kline handlers */
    const baseIv = TM.BINANCE_TF[panel.tf];
    const stream = panel.symbol.toLowerCase() + '@kline_' + baseIv;
    const baseMs = TM.TF_MS[baseIv] || TM.TF_MS[panel.tf] || 60000;
    const step = TM.TF_MS[panel.tf] || baseMs;
    const fn = (k) => {
      if (k.s && k.s.toUpperCase && k.s.toUpperCase() !== panel.symbol) return;
      const kk = k.k;
      if (!kk) return;
      panel._lastApplyAt = Date.now(); /* liveness marker for the staleness healer below */
      const bar = { t: kk.t, o: +kk.o, h: +kk.h, l: +kk.l, c: +kk.c, v: +kk.v };
      /* live base-interval bars must land in the panel's own tf bucket:
         on aggregated TFs (45m ← 15m) merge into the last bucket candle
         instead of appending raw bars that would corrupt the series. */
      let out = bar, closed = kk.x === true;
      if (baseMs !== step) {
        const bt = Math.floor(bar.t / step) * step;
        const lastC = panel.data[panel.data.length - 1];
        if (lastC && lastC.t === bt) {
          /* same base candle keeps updating (Binance sends full state, not deltas):
             replace its volume contribution; h/l only grow within a bucket */
          const dv = panel._bb && panel._bb.t === bar.t ? bar.v - panel._bb.v : bar.v;
          out = { t: bt, o: lastC.o, h: Math.max(lastC.h, bar.h), l: Math.min(lastC.l, bar.l), c: bar.c, v: Math.max(0, lastC.v + dv) };
        } else out = { t: bt, o: bar.o, h: bar.h, l: bar.l, c: bar.c, v: bar.v };
        panel._bb = bar;
        closed = kk.x === true && bar.t + baseMs === bt + step; /* bucket end only */
      }
      panel.applyLive(out, closed);
      const tk = TM.tickers[panel.symbol] || (TM.tickers[panel.symbol] = {});
      tk.price = bar.c; tk.ts = Date.now();
      TM.bus.emit('tick', panel.symbol, bar.c);
    };
    panel._klineFn = fn;
    panel._klineStream = stream;
    WS.sub(stream, fn);
  },
  unsubscribePanel(panel) {
    if (panel._klineStream) { WS.unsub(panel._klineStream, panel._klineFn); panel._klineStream = null; }
    if (panel._bookFn) { WS.unsub((panel._bookSym || panel.symbol).toLowerCase() + '@bookTicker', panel._bookFn); panel._bookFn = null; panel._bookSym = null; }
    if (panel._pollTimer) { clearInterval(panel._pollTimer); panel._pollTimer = null; }
    panel._pollFn = null;
  },

  /* polling updater for Yahoo / ECB panels (no public WebSocket exists) */
  subscribePoll(panel) {
    if (panel._pollTimer) { clearInterval(panel._pollTimer); panel._pollTimer = null; } /* self-heal: never stack pollers */
    const sym = panel.symbol, tf = panel.tf;
    const fn = async () => {
      if (document.hidden || panel._pollBusy) return;
      panel._pollBusy = true;
      try {
        const meta = SYM_MAP[sym];
        let bars = null;
        if (panel.srcTag === 'ecb') {
          const rec = await ECB.hist(400);
          const ser = ECB.pairSeries(sym, rec, meta.digits);
          if (ser) bars = ECB.aggDaily(ser, tf);
        } else if (TM.YAHOO_TF[tf] && (Yahoo.relay() || Yahoo.directOk !== false)) {
          const f = await Yahoo.chart(meta.y, TM.YAHOO_TF[tf], TM.YAHOO_POLL[tf]);
          bars = yahooBars(f, tf, 300);
        }
        if (bars && bars.length && panel.data.length) {
          let lastT = panel.data[panel.data.length - 1].t;
          const tail = bars.slice(-3);
          for (const b of tail) {
            if (b.t > lastT) { panel.applyLive(b, true); lastT = b.t; }
            else if (b.t === lastT) panel.applyLive(b, true);
          }
          const lp = bars[bars.length - 1].c;
          const tk = TM.tickers[sym] || (TM.tickers[sym] = {});
          tk.price = lp; tk.ts = Date.now(); tk.live = true;
          TM.bus.emit('tick', sym, lp);
        }
      } catch (e) { /* keep the loaded series; next poll retries */ }
      panel._pollBusy = false;
    };
    panel._pollFn = fn;
    panel._pollTimer = setInterval(fn, 15000);
    setTimeout(() => { try { fn(); } catch (e) {} }, 800);
  },

  async loadOlder(panel) {
    if (panel.loadingOlder || panel.data.length >= 6000) return;
    panel.loadingOlder = true;
    const meta = SYM_MAP[panel.symbol];
    try {
      if (panel.mode === 'live' && panel.srcTag === 'binance') {
        const bi = TM.BINANCE_TF[panel.tf];
        const old = await Binance.klines(meta.s, bi, 1000, panel.data[0].t - 1);
        const agg = binanceBars(old, panel.tf);
        if (agg.length && agg[agg.length - 1].t < panel.data[0].t) { panel.prepend(agg); TM.log('Loaded ' + agg.length + ' older bars for ' + meta.s + ' ' + panel.tf); }
      } else if (panel.mode === 'live' && panel.srcTag === 'yahoo' && TM.YAHOO_TF[panel.tf]) {
        const span = (TM.TF_MS[panel.tf] || 3600000) * 1100;
        const u = Yahoo.yahooUrl(meta.y, TM.YAHOO_TF[panel.tf], TM.YAHOO_RANGE[panel.tf]) +
          '&period1=' + Math.floor((panel.data[0].t - span) / 1000) + '&period2=' + Math.floor((panel.data[0].t - 1) / 1000);
        const r = Yahoo.relay() ? Yahoo.relay() + '/?q=' + encodeURIComponent(u) : u;
        const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 9000);
        const rr = await fetch(r, { signal: ctrl.signal }); clearTimeout(to);
        if (!rr.ok) throw new Error('HTTP ' + rr.status);
        const old = yahooBars(Yahoo.parse(await rr.json()), panel.tf);
        if (old.length && old[old.length - 1].t < panel.data[0].t) { panel.prepend(old); TM.log('Loaded ' + old.length + ' older bars for ' + meta.s + ' ' + panel.tf); }
      } else if (panel.mode === 'live' && panel.srcTag === 'ecb') {
        const firstT = panel.data[0].t;
        const end = new Date(firstT - 86400000), start = new Date(firstT - 500 * 86400000);
        const url = ECB.base + '/' + start.toISOString().slice(0, 10) + '..' + end.toISOString().slice(0, 10) + '?base=EUR&symbols=' + ECB.CUR;
        const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 9000);
        const rr = await fetch(url, { signal: ctrl.signal }); clearTimeout(to);
        if (!rr.ok) throw new Error('HTTP ' + rr.status);
        const j = await rr.json();
        const ser = ECB.pairSeries(meta.s, { rates: j.rates }, meta.digits);
        const old = ser ? ECB.aggDaily(ser, panel.tf) : null;
        if (old && old.length && old[old.length - 1].t < panel.data[0].t) { panel.prepend(old); TM.log('Loaded ' + old.length + ' older ECB bars for ' + meta.s); }
      } else {
        const old = genDemoBefore(meta, panel.tf, 800, panel.data[0].t - 1, panel.data[0].o);
        panel.prepend(old);
      }
    } catch (e) { TM.log('History load failed: ' + e.message, 'warn'); }
    panel.loadingOlder = false;
  },

  /* watchlist / ticker feeds */
  async refreshWatchTickers(symbols) {
    const live = symbols.filter(s => SYM_MAP[s] && SYM_MAP[s].src === 'binance');
    const yh = symbols.filter(s => SYM_MAP[s] && SYM_MAP[s].src === 'yahoo');
    if (live.length) {
      try {
        const arr = await Binance.tickers24h(live);
        arr.forEach(t => { TM.tickers[t.symbol] = { price: +t.lastPrice, pct: +t.priceChangePercent, high: +t.highPrice, low: +t.lowPrice, vol: +t.quoteVolume, ts: Date.now(), live: true }; });
        live.forEach(s => {
          const st = s.toLowerCase() + '@ticker';
          if (WS.handlers.get(st) && WS.handlers.get(st).size) return; /* already streaming — never stack duplicate handlers */
          WS.sub(st, (d) => {
            TM.tickers[s] = { price: +d.c, pct: +d.P, high: +d.h, low: +d.l, vol: +d.q, ts: Date.now(), live: true };
            TM.bus.emit('tick', s, +d.c);
          });
        });
        Binance.ok = true;
      } catch (e) { TM.log('Ticker fetch failed: ' + e.message, 'warn'); }
    }
    if (yh.length) {
      /* FX: one ECB request covers every pair (official daily fix) */
      const fx = yh.filter(s => SYM_MAP[s].cls === 'forex');
      const rest = yh.filter(s => SYM_MAP[s].cls !== 'forex');
      if (fx.length) {
        try {
          await ECB.latest();
          /* load the fix history once (background) so pct is real vs yesterday's fix, then re-emit */
          if (!ECB._hist) ECB.hist(50).then(() => { fx.forEach(s => this.ecbTicker(s)); TM.bus.emit('tickers'); }).catch(() => {});
        } catch (e) { /* demo fallback below */ }
        fx.forEach(s => this.ecbTicker(s));
      }
      /* stocks / indices / commodities / futures: parallel Yahoo quotes, 8 per
         wave — sequential fetching made a 30-symbol list show DEMO for most
         of a minute before the last quote had landed */
      if (Yahoo.directOk === false && !Yahoo.relay()) {
        rest.forEach(s => this.demoTicker(s));
      } else {
        const BATCH = 8;
        for (let i = 0; i < rest.length; i += BATCH) {
          await Promise.all(rest.slice(i, i + BATCH).map(async (s) => {
            try {
              const q = await Yahoo.quote(SYM_MAP[s].y);
              TM.tickers[s] = q;
              TM.bus.emit('tick', s, q.price);
            } catch (e) { this.demoTicker(s); }
          }));
          TM.bus.emit('tickers');
        }
      }
    }
    TM.bus.emit('tickers');
  },
  /* real ECB fix for one FX pair (rates fetched once for all pairs) */
  ecbTicker(sym) {
    const meta = SYM_MAP[sym];
    if (!meta || !ECB._last) { this.demoTicker(sym); return; }
    const pr = ECB.fxPair(sym);
    const c = ECB.cross(ECB._last.rates, pr[0], pr[1]);
    if (c == null) { this.demoTicker(sym); return; }
    let pct = 0;
    if (ECB._hist) {
      const ser = ECB.pairSeries(sym, ECB._hist, meta.digits);
      if (ser && ser.length >= 2 && ser[ser.length - 2].c) pct = (c / ser[ser.length - 2].c - 1) * 100;
    }
    const f = +c.toFixed(meta.digits);
    TM.tickers[sym] = { price: f, pct, high: f, low: f, vol: 0, ts: Date.now(), live: true, ecb: true };
    TM.bus.emit('tick', sym, f);
  },
  demoTicker(sym) {
    const meta = SYM_MAP[sym]; if (!meta) return;
    const cur = TM.tickers[sym];
    if (cur && (cur.live || cur.ecb)) return; /* never pollute a real feed with simulated jitter */
    const key = 'demoSeries|' + sym;
    let rec = this._seriesCache.get(key);
    if (!rec || !rec.candles) { rec = { candles: genDemo(meta, '1d', 260), ts: Date.now() }; this._seriesCache.set(key, rec); }
    const ser = rec.candles;
    const last = ser[ser.length - 1], prev = ser[ser.length - 2];
    const price = +(last.c * (1 + _rng.gauss(Math.random) * 0.0004)).toFixed(meta.digits);
    TM.tickers[sym] = { price, pct: (price / prev.c - 1) * 100, high: Math.max(price, last.h), low: Math.min(price, last.l), vol: last.v, ts: Date.now(), demoLive: true };
    TM.bus.emit('tick', sym, price);
  },
  startDemoTicks() {
    if (this._demoTickTimer) return;
    this._demoTickTimer = setInterval(() => {
      if (document.hidden) return;
      const syms = new Set(this.watchList);
      TM.charts && TM.charts.panels.forEach(p => { if (p.mode === 'demo') syms.add(p.symbol); });
      syms.forEach(s => {
        const m = SYM_MAP[s];
        if (m && m.src !== 'binance' && !(TM.tickers[s] && (TM.tickers[s].live || TM.tickers[s].ecb))) this.demoTicker(s);
      });
      TM.bus.emit('tickers');
    }, 2500);
  },

  /* general purpose series for alerts / AI / HTF (cached 45s) */
  async getSeries(sym, tf) {
    const key = sym + '|' + tf;
    const c = this._seriesCache.get(key);
    if (c && Date.now() - c.ts < 45000) return { candles: c.candles, mode: c.mode, srcTag: c.srcTag };
    const meta = SYM_MAP[sym];
    if (!meta) return { candles: [], mode: 'demo', srcTag: 'demo' };
    let candles = null, mode = 'demo', srcTag = 'demo';
    if (meta.src === 'binance') {
      try {
        const f = await Binance.klines(sym, TM.BINANCE_TF[tf], 1000);
        candles = binanceBars(f, tf); mode = 'live'; srcTag = 'binance';
      } catch (e) { candles = null; }
    } else if (meta.src === 'yahoo' && TM.YAHOO_TF[tf] && (Yahoo.relay() || Yahoo.directOk !== false)) {
      try {
        const f = await Yahoo.chart(meta.y, TM.YAHOO_TF[tf], TM.YAHOO_RANGE[tf]);
        candles = yahooBars(f, tf); mode = 'live'; srcTag = 'yahoo';
      } catch (e) { candles = null; }
    }
    if (!candles && meta.src === 'yahoo' && meta.cls === 'forex' && TM.ECB_TF[tf]) {
      try {
        const rec = await ECB.hist(400);
        const ser = ECB.pairSeries(sym, rec, meta.digits);
        if (ser && ser.length > 50) { candles = ECB.aggDaily(ser, tf); mode = 'live'; srcTag = 'ecb'; }
      } catch (e) { candles = null; }
    }
    if (!candles) { candles = genDemo(meta, tf, 800); mode = 'demo'; srcTag = 'demo'; }
    this._seriesCache.set(key, { candles, mode, srcTag, ts: Date.now() });
    return { candles, mode, srcTag };
  }
};
