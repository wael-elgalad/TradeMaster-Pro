/* Server-side alert evaluation. Mirrors TM.alerts.evaluate() in the app and
   uses the app's own indicator + signal code (engine.generated.js). */
import { sma, rsi, macdCalc, atrArr, aggregate, TM, computeSignals } from './engine.generated.js';

const BINANCE = 'https://data-api.binance.vision/api/v3/klines'; // public market-data mirror, not geo-blocked like api.binance.com

export const SERVER_TYPES = ['price_above', 'price_below', 'pct_change', 'rsi_above', 'rsi_below', 'macd_cross', 'volume_above', 'sr_touch', 'signal'];

export function supported(a) {
  return SERVER_TYPES.includes(a.type) && a.meta && a.meta.src === 'binance' && /^[A-Z0-9]{5,20}$/.test(a.sym) && TM.TF_MS[a.tf] != null;
}

export async function fetchSeries(sym, tf) {
  const url = BINANCE + '?symbol=' + sym + '&interval=' + (TM.BINANCE_TF[tf] || tf) + '&limit=1000';
  const r = await fetch(url, { headers: { 'User-Agent': 'trademaster-push' } });
  if (!r.ok) throw new Error('binance HTTP ' + r.status);
  const raw = await r.json();
  if (!Array.isArray(raw)) throw new Error('bad payload');
  const bars = raw.map((k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
  const ag = TM.BINANCE_AGG[tf];
  return ag ? aggregate(bars, ag[0], ag[1]) : bars;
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
      /* first look only records "now"; afterwards fire once per new confirmed signal */
      if (st.seenT == null) { st.seenT = last.t - 1; st.dirty = true; }
      const fresh = computeSignals(candles, a.sym, a.tf, dg, sens).filter((z) => z.t > st.seenT);
      if (!fresh.length) return { hit: false };
      const z = fresh[fresh.length - 1];
      return { hit: true, seenT: z.t, desc: (z.dir === 1 ? 'BUY' : 'SELL') + ' @ ' + fp(z.price, dg) + ' · SL ' + fp(z.sl, dg) + ' · TP1 ' + fp(z.tp1, dg) };
    }
    default: return { hit: false };
  }
}
