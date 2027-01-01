/* Server-side alert evaluation. Mirrors TM.alerts.evaluate() in the app and
   uses the app's own indicator + signal code (engine.generated.js).
   Series sources for crypto: Binance klines → Bybit klines → OKX candles
   (chained fallback — Binance started returning HTTP 403 to Cloudflare
   Workers egress IPs on 2026-12-26, so no single source can be trusted).
   Stocks / indices / commodities / FX come from the Yahoo chart API via the
   user's own relay worker. */
import { sma, rsi, macdCalc, atrArr, aggregate, TM, computeSignals } from './engine.generated.js';

const BINANCE = 'https://data-api.binance.vision/api/v3/klines'; // public market-data mirror, not geo-blocked like api.binance.com
const YAHOO_RELAY = 'https://yahoo-relay.waeldev.workers.dev/?q=';
const BYBIT = 'https://api.bybit.com/v5/market/kline';
const OKX = 'https://www.okx.com/api/v5/market/candles';
const BYBIT_TF = { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '1d': 'D', '1w': 'W', '1M': 'M' };
const OKX_TF = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '1d': '1D', '1w': '1W', '1M': '1M' };
const AGG_TF = { '45m': ['15m', 3] };  /* TFs built by aggregating a smaller native interval — same as TM.BINANCE_AGG */

export const SERVER_TYPES = ['price_above', 'price_below', 'pct_change', 'rsi_above', 'rsi_below', 'macd_cross', 'volume_above', 'sr_touch', 'signal'];

/* the alert's Yahoo chart URL, rebuilt canonically so only host/path +
   interval/range survive — anything else an attacker injected is dropped.
   The app builds yq itself with the same provider code it charts with. */
const YQ_HOST_PATH = /^https:\/\/query[12]\.finance\.yahoo\.com\/v8\/finance\/chart\/[A-Za-z0-9._~%-]+$/;
const Y_INTERVALS = ['1m', '2m', '5m', '15m', '30m', '60m', '90m', '1h', '1d', '5d', '1wk', '1mo', '3mo'];
const Y_RANGE = /^(max|[0-9]{1,4}(d|mo|y))$/;
export function yahooUrlOf(a) {
  if (!a || !a.meta || typeof a.meta.yq !== 'string' || a.meta.yq.length > 500) return null;
  let u;
  try { u = new URL(a.meta.yq); } catch (e) { return null; }
  if (!YQ_HOST_PATH.test(u.origin + u.pathname)) return null;
  const iv = u.searchParams.get('interval'), rg = u.searchParams.get('range');
  if (!iv || !Y_INTERVALS.includes(iv) || !rg || !Y_RANGE.test(rg)) return null;
  return 'https://query1.finance.yahoo.com' + u.pathname + '?interval=' + iv + '&range=' + rg + '&includePrePost=false';
}

export function supported(a) {
  if (!SERVER_TYPES.includes(a.type) || !a.meta || TM.TF_MS[a.tf] == null) return false;
  if (a.meta.src === 'binance') return /^[A-Z0-9]{5,20}$/.test(a.sym);
  if (a.meta.src === 'yahoo') return yahooUrlOf(a) != null;
  return false;
}

/* Yahoo v8 chart payload → [{t,o,h,l,c,v}] — mirrors TM.Yahoo.parse in the app */
function parseYahoo(res) {
  const r = res && res.chart && res.chart.result && res.chart.result[0];
  if (!r || !r.timestamp || !r.indicators || !r.indicators.quote || !r.indicators.quote[0]) throw new Error('bad yahoo payload');
  const q = r.indicators.quote[0];
  const out = [];
  for (let i = 0; i < r.timestamp.length; i++) {
    const c = q.close[i];
    if (c == null || !isFinite(c)) continue;
    const o = q.open[i] != null && isFinite(q.open[i]) ? q.open[i] : c;
    out.push({ t: r.timestamp[i] * 1000, o, h: (q.high[i] != null && isFinite(q.high[i])) ? Math.max(q.high[i], o, c) : Math.max(o, c), l: (q.low[i] != null && isFinite(q.low[i])) ? Math.min(q.low[i], o, c) : Math.min(o, c), c, v: (q.volume[i] != null && isFinite(q.volume[i])) ? q.volume[i] : 0 });
  }
  if (!out.length) throw new Error('empty yahoo series');
  return out;
}

async function yahooSeries(a) {
  const u = yahooUrlOf(a);
  if (!u) throw new Error('bad yahoo url');
  const r = await fetch(YAHOO_RELAY + encodeURIComponent(u), { headers: { 'User-Agent': 'trademaster-push' } });
  if (!r.ok) throw new Error('yahoo relay HTTP ' + r.status);
  const bars = parseYahoo(await r.json());
  /* the app fetches a smaller base interval for aggregated timeframes (4h←60m,
     45m←15m…) and sends the factor — same aggregate() as the app uses */
  const ag = a.meta.yag;
  if (ag && ag > 1 && TM.TF_MS[a.tf] != null) return aggregate(bars, ag, TM.TF_MS[a.tf] / ag);
  return bars;
}

async function binanceSeries(sym, tf) {
  const url = BINANCE + '?symbol=' + sym + '&interval=' + (TM.BINANCE_TF[tf] || tf) + '&limit=1000';
  const r = await fetch(url, { headers: { 'User-Agent': 'trademaster-push' } });
  if (!r.ok) throw new Error('binance HTTP ' + r.status);
  const raw = await r.json();
  if (!Array.isArray(raw)) throw new Error('bad payload');
  const bars = raw.map((k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
  const ag = TM.BINANCE_AGG[tf];
  return ag ? aggregate(bars, ag[0], ag[1]) : bars;
}

/* Bybit v5 kline: result.list is newest-first [startMs, o, h, l, c, vol, turnover] */
async function bybitKline(sym, iv, category) {
  const r = await fetch(BYBIT + '?category=' + category + '&symbol=' + sym + '&interval=' + iv + '&limit=1000', { headers: { 'User-Agent': 'trademaster-push' } });
  if (!r.ok) throw new Error('bybit/' + category + ' HTTP ' + r.status);
  const j = await r.json();
  const list = j && j.result && Array.isArray(j.result.list) ? j.result.list : null;
  if (!list || list.length < 120) throw new Error('bybit/' + category + ' short/empty series' + (j && j.retCode ? ' (' + j.retCode + ' ' + (j.retMsg || '') + ')' : ''));
  return list.map((k) => ({ t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).reverse();
}
async function bybitSeries(sym, tf) {
  const agg = AGG_TF[tf], iv = BYBIT_TF[agg ? agg[0] : tf];
  if (!iv) throw new Error('no bybit interval for ' + tf);
  let bars;
  try { bars = await bybitKline(sym, iv, 'spot'); }        /* spot first — closest to the Binance spot series the app charts */
  catch (e) { bars = await bybitKline(sym, iv, 'linear'); }
  return agg ? aggregate(bars, agg[1], TM.TF_MS[agg[0]]) : bars;
}

/* OKX candles: data is newest-first [ts, o, h, l, c, vol, volCcy, volCcyQuote, confirm] */
async function okxSeries(sym, tf) {
  const agg = AGG_TF[tf], bar = OKX_TF[agg ? agg[0] : tf];
  if (!bar) throw new Error('no okx interval for ' + tf);
  const m = /^(.+?)(USDT|USDC|USD)$/.exec(sym);
  if (!m) throw new Error('bad okx symbol ' + sym);
  const r = await fetch(OKX + '?instId=' + m[1] + '-' + m[2] + '&bar=' + bar + '&limit=300', { headers: { 'User-Agent': 'trademaster-push' } });
  if (!r.ok) throw new Error('okx HTTP ' + r.status);
  const j = await r.json();
  const list = j && j.data && Array.isArray(j.data) ? j.data : null;
  if (!list || list.length < 120) throw new Error('okx short/empty series' + (j && j.code && j.code !== '0' ? ' (' + j.code + ' ' + (j.msg || '') + ')' : ''));
  const bars = list.map((k) => ({ t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] })).reverse();
  return agg ? aggregate(bars, agg[1], TM.TF_MS[agg[0]]) : bars;
}

export async function fetchSeries(sym, tf, a) {
  if (a && a.meta && a.meta.src === 'yahoo') return yahooSeries(a);
  const tries = [binanceSeries, bybitSeries, okxSeries];
  let lastErr;
  for (const fn of tries) {
    try { return await fn(sym, tf); } catch (e) { lastErr = e; }
  }
  throw new Error('all crypto sources failed — last: ' + (lastErr ? lastErr.message : 'unknown'));
}

const fp = (v, d) => (+v).toFixed(d == null ? 2 : d);

/* st = persisted per-alert state ({armed, lastFired, seenT}); returns {hit, desc, seenT?} */
export function evaluate(a, candles, st, sens) {
  if (candles.length < 30) return { hit: false };
  const last = candles[candles.length - 1];
  const cl = candles.map((k) => k.c), dg = (a.meta && a.meta.digits) || 2, p = a.params || {};
  switch (a.type) {
    case 'price_above': return { hit: last.c > p.price, desc: fp(last.c, 4) + ' > ' + p.price };
    case 'price_below': return { hit: last.c < p.price, desc: fp(last.c, 4) + ' < ' + p.price };
    case 'pct_change': {
      const back = Math.min(candles.length - 1, Math.round(1440 / TM.TF_MIN[a.tf]));
      const pct = (last.c / candles[candles.length - 1 - back].c - 1) * 100;
      return { hit: Math.abs(pct) >= p.pct, desc: (pct > 0 ? '+' : '') + pct.toFixed(2) + '%' };
    }
    case 'rsi_above': case 'rsi_below': {
      const r = rsi(cl, 14);
      const v = r[r.length - 2] != null ? r[r.length - 2] : r[r.length - 1];
      if (v == null) return { hit: false };
      return { hit: a.type === 'rsi_above' ? v > p.level : v < p.level, desc: 'RSI ' + v.toFixed(1) };
    }
    case 'macd_cross': {
      const h = macdCalc(cl, 12, 26, 9).hist;
      const h1 = h[h.length - 2], h2 = h[h.length - 3];
      if (h1 == null || h2 == null) return { hit: false };
      return { hit: (h2 <= 0 && h1 > 0) || (h2 >= 0 && h1 < 0), desc: 'MACD cross ' + (h1 > 0 ? 'up' : 'down') };
    }
    case 'volume_above': {
      const vs = sma(candles.map((k) => k.v), 20), v = vs[vs.length - 1];
      return { hit: v ? last.v > v * p.mult : false, desc: 'vol ' + Math.round(last.v) };
    }
    case 'sr_touch': {
      const atrs = atrArr(candles, 14), av = atrs[atrs.length - 1] || (last.h - last.l) || 1, L = 5, R = 5;
      for (let i = L; i < candles.length - R; i++) {
        let isH = true, isL = true;
        for (let j = i - L; j <= i + R; j++) { if (j === i) continue; if (candles[j].h >= candles[i].h) isH = false; if (candles[j].l <= candles[i].l) isL = false; }
        if ((isH && Math.abs(last.c - candles[i].h) < av * 0.25) || (isL && Math.abs(last.c - candles[i].l) < av * 0.25)) return { hit: true, desc: 'near S/R level' };
      }
      return { hit: false };
    }
    case 'signal': {
      /* first look only records "now"; afterwards fire once per new confirmed signal.
         Watch-only signals (against the higher timeframe) are recorded but never pushed —
         seenT still advances past them so they are not re-scanned every minute. */
      if (st.seenT == null) { st.seenT = last.t - 1; st.dirty = true; }
      const fresh = computeSignals(candles, a.sym, a.tf, dg, sens).filter((z) => z.t > st.seenT);
      if (!fresh.length) return { hit: false };
      const pushable = fresh.filter((z) => !z.watchOnly);
      if (!pushable.length) { st.seenT = fresh[fresh.length - 1].t; st.dirty = true; return { hit: false }; }
      const z = pushable[pushable.length - 1];
      return { hit: true, seenT: z.t, desc: (z.dir === 1 ? 'BUY' : 'SELL') + ' @ ' + fp(z.price, dg) + ' · SL ' + fp(z.sl, dg) + ' · TP1 ' + fp(z.tp1, dg) };
    }
    default: return { hit: false };
  }
}
