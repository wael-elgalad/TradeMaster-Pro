/* ============================================================
   TRADEMASTER PRO — indicators.js
   Extensible indicators engine. Math is shared with TradeScript + backtester.
   ============================================================ */
const M = {};
function src(data, s) {
  if (s === 'open') return data.map(k => k.o);
  if (s === 'high') return data.map(k => k.h);
  if (s === 'low') return data.map(k => k.l);
  if (s === 'hl2') return data.map(k => (k.h + k.l) / 2);
  if (s === 'hlc3') return data.map(k => (k.h + k.l + k.c) / 3);
  if (s === 'ohlc4') return data.map(k => (k.o + k.h + k.l + k.c) / 4);
  return data.map(k => k.c);
}
function sma(v, n) {
  const out = new Array(v.length).fill(null);
  let sum = 0;
  for (let i = 0; i < v.length; i++) {
    sum += v[i]; if (i >= n) sum -= v[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}
/* SMA over a series whose leading values may be null: null until n valid
   values are seen, computed from the first valid index (no zero-padding) */
function smaFrom(v, n) {
  const out = new Array(v.length).fill(null);
  const fv = v.findIndex(x => x != null);
  if (fv < 0) return out;
  const tail = sma(v.slice(fv), Math.max(1, n));
  for (let i = 0; i < tail.length; i++) out[fv + i] = tail[i];
  return out;
}
function ema(v, n) {
  const out = new Array(v.length).fill(null);
  const k = 2 / (n + 1);
  let prev = null, sum = 0, cnt = 0;
  for (let i = 0; i < v.length; i++) {
    if (prev == null) { sum += v[i]; cnt++; if (cnt === n) { prev = sum / n; out[i] = prev; } }
    else { prev = v[i] * k + prev * (1 - k); out[i] = prev; }
  }
  return out;
}
function wma(v, n) {
  const out = new Array(v.length).fill(null);
  const den = n * (n + 1) / 2;
  for (let i = n - 1; i < v.length; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += v[i - j] * (n - j);
    out[i] = s / den;
  }
  return out;
}
function vwma(data, n) {
  const out = new Array(data.length).fill(null);
  for (let i = n - 1; i < data.length; i++) {
    let sp = 0, sv = 0;
    for (let j = 0; j < n; j++) { sp += data[i - j].c * data[i - j].v; sv += data[i - j].v; }
    out[i] = sv ? sp / sv : null;
  }
  return out;
}
function rsi(v, n) {
  const out = new Array(v.length).fill(null);
  let ag = 0, al = 0;
  for (let i = 1; i < v.length; i++) {
    const ch = v[i] - v[i - 1];
    const g = Math.max(0, ch), l = Math.max(0, -ch);
    if (i <= n) { ag += g; al += l; if (i === n) { ag /= n; al /= n; out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } }
    else { ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n; out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); }
  }
  return out;
}
function stdev(v, n) {
  const out = new Array(v.length).fill(null);
  for (let i = n - 1; i < v.length; i++) {
    let m = 0; for (let j = 0; j < n; j++) m += v[i - j]; m /= n;
    let s = 0; for (let j = 0; j < n; j++) s += (v[i - j] - m) ** 2;
    out[i] = Math.sqrt(s / n);
  }
  return out;
}
function highest(v, n) { const out = new Array(v.length).fill(null); for (let i = n - 1; i < v.length; i++) { let m = -Infinity; for (let j = 0; j < n; j++) m = Math.max(m, v[i - j]); out[i] = m; } return out; }
function lowest(v, n) { const out = new Array(v.length).fill(null); for (let i = n - 1; i < v.length; i++) { let m = Infinity; for (let j = 0; j < n; j++) m = Math.min(m, v[i - j]); out[i] = m; } return out; }
function trueRange(data) {
  return data.map((k, i) => i === 0 ? k.h - k.l : Math.max(k.h - k.l, Math.abs(k.h - data[i - 1].c), Math.abs(k.l - data[i - 1].c)));
}
function atr(data, n) {
  const tr = trueRange(data); const out = new Array(data.length).fill(null);
  let a = null;
  for (let i = 0; i < tr.length; i++) {
    if (i < n) { a = (a == null ? 0 : a) + tr[i]; if (i === n - 1) { a /= n; out[i] = a; } }
    else { a = (a * (n - 1) + tr[i]) / n; out[i] = a; }
  }
  return out;
}
function macdCalc(v, fast, slow, sig) {
  const ef = ema(v, fast), es = ema(v, slow);
  const line = v.map((_, i) => (ef[i] != null && es[i] != null) ? ef[i] - es[i] : null);
  /* signal EMA runs only over valid MACD values — seeding it over the
     zero-padded prefix biased the signal and histogram toward zero */
  const signal = new Array(line.length).fill(null);
  const firstValid = line.findIndex(x => x != null);
  if (firstValid >= 0) {
    const sigRaw = ema(line.slice(firstValid), sig);
    for (let i = 0; i < sigRaw.length; i++) signal[firstValid + i] = sigRaw[i];
  }
  const hist = line.map((x, i) => (x != null && signal[i] != null) ? x - signal[i] : null);
  return { line, signal, hist };
}
function stoch(data, n, kS, dS) {
  const hh = highest(data.map(k => k.h), n), ll = lowest(data.map(k => k.l), n);
  const k = data.map((d, i) => (hh[i] != null && hh[i] !== ll[i]) ? (d.c - ll[i]) / (hh[i] - ll[i]) * 100 : null);
  /* slow stochastic: %K smoothed by kS, %D = SMA of the smoothed %K
     (the "%K Smooth" input used to be displayed but never applied) */
  const kSma = smaFrom(k, kS);
  const d = smaFrom(kSma, dS);
  return { k: kSma, d };
}
function adxCalc(data, n) {
  const L = data.length;
  const pdm = new Array(L).fill(0), ndm = new Array(L).fill(0);
  for (let i = 1; i < L; i++) {
    const up = data[i].h - data[i - 1].h, dn = data[i - 1].l - data[i].l;
    pdm[i] = (up > dn && up > 0) ? up : 0;
    ndm[i] = (dn > up && dn > 0) ? dn : 0;
  }
  const tr = trueRange(data);
  let sTR = 0, sP = 0, sN = 0;
  const pdi = new Array(L).fill(null), ndi = new Array(L).fill(null), adx = new Array(L).fill(null);
  const dxs = [];
  for (let i = 1; i < L; i++) {
    if (i <= n) { sTR += tr[i]; sP += pdm[i]; sN += ndm[i]; if (i === n) { pdi[i] = 100 * sP / sTR; ndi[i] = 100 * sN / sTR; } }
    else { sTR = sTR - sTR / n + tr[i]; sP = sP - sP / n + pdm[i]; sN = sN - sN / n + ndm[i]; pdi[i] = 100 * sP / sTR; ndi[i] = 100 * sN / sTR; }
    if (pdi[i] != null) {
      const dx = 100 * Math.abs(pdi[i] - ndi[i]) / Math.max(1e-9, pdi[i] + ndi[i]);
      dxs.push(dx);
      if (dxs.length === n) adx[i] = dxs.reduce((a, b) => a + b, 0) / n;
      else if (dxs.length > n) adx[i] = (adx[i - 1] * (n - 1) + dx) / n;
    }
  }
  return { pdi, ndi, adx };
}
function cciCalc(data, n) {
  const tp = data.map(k => (k.h + k.l + k.c) / 3);
  const sm = sma(tp, n);
  const out = new Array(data.length).fill(null);
  for (let i = n - 1; i < data.length; i++) {
    let md = 0; for (let j = 0; j < n; j++) md += Math.abs(tp[i - j] - sm[i]);
    md /= n;
    out[i] = md ? (tp[i] - sm[i]) / (0.015 * md) : 0;
  }
  return out;
}
function supertrendCalc(data, n, mult) {
  const a = atr(data, n);
  const up = new Array(data.length).fill(null), dn = new Array(data.length).fill(null);
  const line = new Array(data.length).fill(null), colors = new Array(data.length).fill(null);
  let trend = 1, ub = null, lb = null;
  for (let i = 0; i < data.length; i++) {
    if (a[i] == null) continue;
    const hl2 = (data[i].h + data[i].l) / 2;
    let bu = hl2 + mult * a[i], bl = hl2 - mult * a[i];
    const prevC = i > 0 ? data[i - 1].c : data[i].c;
    ub = (ub == null || bu < ub || prevC > ub) ? bu : ub;
    lb = (lb == null || bl > lb || prevC < lb) ? bl : lb;
    if (data[i].c > ub) trend = 1; else if (data[i].c < lb) trend = -1;
    up[i] = lb; dn[i] = ub;
    line[i] = trend === 1 ? lb : ub;
    colors[i] = trend === 1 ? '#26a69a' : '#ef5350';
  }
  return { line, colors, up, dn };
}
function psarCalc(data, af0, afMax) {
  const out = new Array(data.length).fill(null), colors = new Array(data.length).fill(null);
  if (data.length < 3) return { data: out, colors };
  let up = data[1].c >= data[0].c;
  let sar = up ? data[0].l : data[0].h;
  let ep = up ? data[0].h : data[0].l;
  let af = af0;
  for (let i = 1; i < data.length; i++) {
    sar = sar + af * (ep - sar);
    if (up) {
      if (data[i].l < sar) { up = false; sar = ep; ep = data[i].l; af = af0; }
      else { if (data[i].h > ep) { ep = data[i].h; af = Math.min(afMax, af + af0); } }
    } else {
      if (data[i].h > sar) { up = true; sar = ep; ep = data[i].h; af = af0; }
      else { if (data[i].l < ep) { ep = data[i].l; af = Math.min(afMax, af + af0); } }
    }
    out[i] = sar; colors[i] = up ? '#26a69a' : '#ef5350';
  }
  return { data: out, colors };
}
function ichimokuCalc(data, t, k, b) {
  const conv = [], base = [], spanA = [], spanB = [], chikou = [];
  const hh = (i, n) => { let m = -Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.max(m, data[j].h); return m; };
  const ll = (i, n) => { let m = Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.min(m, data[j].l); return m; };
  for (let i = 0; i < data.length; i++) {
    if (i >= t - 1) conv.push((hh(i, t) + ll(i, t)) / 2); else conv.push(null);
    if (i >= k - 1) base.push((hh(i, k) + ll(i, k)) / 2); else base.push(null);
    spanA.push(null); spanB.push(null); chikou.push(null);
  }
  for (let i = 0; i < data.length; i++) {
    if (conv[i] != null && base[i] != null) spanA[i] = (conv[i] + base[i]) / 2;
    if (i >= b - 1) spanB[i] = (hh(i, b) + ll(i, b)) / 2;
    chikou[i] = data[i].c; /* drawn with offset −26: display[p] = close[p + 26] */
  }
  return { conv, base, spanA, spanB, chikou };
}
function vwapCalc(data, tfMin) {
  const out = new Array(data.length).fill(null);
  if (tfMin >= 1440) {
    let pv = 0, vv = 0;
    for (let i = 0; i < data.length; i++) {
      pv += data[i].c * data[i].v; vv += data[i].v;
      if (i >= 19) { out[i] = pv / vv; pv -= data[i - 19].c * data[i - 19].v; vv -= data[i - 19].v; }
    }
    return out;
  }
  let day = null, pv = 0, vv = 0;
  for (let i = 0; i < data.length; i++) {
    const d = new Date(data[i].t).getUTCDate();
    if (d !== day) { day = d; pv = 0; vv = 0; }
    const tp = (data[i].h + data[i].l + data[i].c) / 3;
    pv += tp * data[i].v; vv += data[i].v;
    if (vv) out[i] = pv / vv;
  }
  return out;
}
function obvCalc(data) {
  const out = new Array(data.length).fill(null);
  let o = 0;
  for (let i = 1; i < data.length; i++) {
    o += data[i].c > data[i - 1].c ? data[i].v : (data[i].c < data[i - 1].c ? -data[i].v : 0);
    out[i] = o;
  }
  return out;
}
function mfiCalc(data, n) {
  const out = new Array(data.length).fill(null);
  const tp = data.map(k => (k.h + k.l + k.c) / 3);
  for (let i = n; i < data.length; i++) {
    let pos = 0, neg = 0;
    for (let j = 0; j < n; j++) {
      const f = tp[i - j] * data[i - j].v;
      if (tp[i - j] > tp[i - j - 1]) pos += f; else if (tp[i - j] < tp[i - j - 1]) neg += f;
    }
    out[i] = neg ? 100 - 100 / (1 + pos / neg) : 100;
  }
  return out;
}
Object.assign(M, { src, sma, ema, wma, vwma, rsi, stdev, highest, lowest, trueRange, atr, macd: macdCalc, stoch: stochCalcLite, adx: adxCalc, cci: cciCalc, supertrend: supertrendCalc, psar: psarCalc, ichimoku: ichimokuCalc, vwap: vwapCalc, obv: obvCalc, mfi: mfiCalc });
function stochCalcLite(data, n, kS, dS) { return stoch(data, n, kS, dS); }

const C = { blue: '#3b82f6', orange: '#f5a623', purple: '#a78bfa', cyan: '#22d3ee', red: '#ef5350', green: '#26a69a', yellow: '#fdd835', white: '#d7dfe9' };
const IN = (k, def, min, max, lbl, opts) => ({ k, def, min, max, lbl, opts });

/* -------- pivot points (classic / fibonacci / camarilla) --------
   Computed from the LAST COMPLETED period (previous day/week/month
   chosen automatically from the chart timeframe) and projected onto
   the current in-progress period. */
function pivotsCalc(data, tfMin, type) {
  const per = tfMin >= 10080 ? 'month' : (tfMin >= 1440 ? 'week' : 'day');
  const key = (t) => {
    const d = new Date(t);
    if (per === 'day') return d.getUTCFullYear() + '-' + d.getUTCMonth() + '-' + d.getUTCDate();
    if (per === 'week') { const w = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); w.setUTCDate(w.getUTCDate() - w.getUTCDay()); return 'w' + w.getTime(); }
    return d.getUTCFullYear() + '-' + d.getUTCMonth();
  };
  const res = { has4: false };
  for (const k of ['P', 'R1', 'R2', 'R3', 'R4', 'S1', 'S2', 'S3', 'S4']) res[k] = new Array(data.length).fill(null);
  if (data.length < 3) return res;
  const groups = [];
  let cur = null;
  for (let i = 0; i < data.length; i++) {
    const k = key(data[i].t);
    if (!cur || cur.key !== k) { cur = { key: k, from: i, h: data[i].h, l: data[i].l, c: data[i].c }; groups.push(cur); }
    cur.to = i;
    if (data[i].h > cur.h) cur.h = data[i].h;
    if (data[i].l < cur.l) cur.l = data[i].l;
    cur.c = data[i].c;
  }
  if (groups.length < 2) return res;
  const prev = groups[groups.length - 2];
  const H = prev.h, L = prev.l, Cc = prev.c;
  const P = (H + L + Cc) / 3, rng = H - L;
  let lv;
  if (type === 'fib') lv = { P, R1: P + 0.382 * rng, R2: P + 0.618 * rng, R3: P + rng, R4: null, S1: P - 0.382 * rng, S2: P - 0.618 * rng, S3: P - rng, S4: null };
  else if (type === 'cam') lv = { P, R1: Cc + rng * 1.1 / 12, R2: Cc + rng * 1.1 / 6, R3: Cc + rng * 1.1 / 4, R4: Cc + rng * 1.1 / 2, S1: Cc - rng * 1.1 / 12, S2: Cc - rng * 1.1 / 6, S3: Cc - rng * 1.1 / 4, S4: Cc - rng * 1.1 / 2 };
  else lv = { P, R1: 2 * P - L, R2: P + rng, R3: H + 2 * (P - L), R4: null, S1: 2 * P - H, S2: P - rng, S3: L - 2 * (H - P), S4: null };
  res.has4 = lv.R4 != null && lv.S4 != null;
  const from = groups[groups.length - 1].from;
  for (let i = from; i < data.length; i++) for (const k in lv) if (lv[k] != null) res[k][i] = lv[k];
  return res;
}

TM.ind = {
  math: M,
  list: {
    sma: { name: 'SMA', group: 'Trend', pane: 'main', inputs: [IN('len', 20, 2, 500, 'Length'), IN('srcSel', 'close', null, null, 'Source')], colors: [C.blue], compute(d, p) { return { lines: [{ title: 'SMA ' + p.len, color: p._c0, data: sma(src(d, p.srcSel), p.len) }] }; } },
    ema: { name: 'EMA', group: 'Trend', pane: 'main', inputs: [IN('len', 21, 2, 500, 'Length'), IN('srcSel', 'close', null, null, 'Source')], colors: [C.orange], compute(d, p) { return { lines: [{ title: 'EMA ' + p.len, color: p._c0, data: ema(src(d, p.srcSel), p.len) }] }; } },
    wma: { name: 'WMA', group: 'Trend', pane: 'main', inputs: [IN('len', 20, 2, 500, 'Length'), IN('srcSel', 'close', null, null, 'Source')], colors: [C.purple], compute(d, p) { return { lines: [{ title: 'WMA ' + p.len, color: p._c0, data: wma(src(d, p.srcSel), p.len) }] }; } },
    vwma: { name: 'VWMA', group: 'Trend', pane: 'main', inputs: [IN('len', 20, 2, 500, 'Length')], colors: [C.cyan], compute(d, p) { return { lines: [{ title: 'VWMA ' + p.len, color: p._c0, data: vwma(d, p.len) }] }; } },
    supertrend: { name: 'Supertrend', group: 'Trend', pane: 'main', inputs: [IN('len', 10, 2, 200, 'ATR Length'), IN('mult', 3, 0.5, 10, 'Factor')], colors: [C.green], compute(d, p) { const r = supertrendCalc(d, p.len, p.mult); return { lines: [{ title: 'Supertrend', data: r.line, colors: r.colors, width: 2 }] }; } },
    ichimoku: { name: 'Ichimoku Cloud', group: 'Trend', pane: 'main', inputs: [IN('t', 9, 1, 100, 'Tenkan'), IN('k', 26, 1, 200, 'Kijun'), IN('b', 52, 1, 400, 'Senkou B')], colors: [C.blue, C.red, C.green, C.red, C.purple], compute(d, p, meta, panel) {
      const r = ichimokuCalc(d, p.t, p.k, p.b);
      return { lines: [
        { title: 'Tenkan', color: C.blue, data: r.conv, width: 1.2 },
        { title: 'Kijun', color: C.red, data: r.base, width: 1.2 },
        { title: 'Senkou A', color: C.green, data: r.spanA, offset: 26, width: 1 },
        { title: 'Senkou B', color: C.red, data: r.spanB, offset: 26, width: 1 },
        { title: 'Chikou', color: C.purple, data: r.chikou, offset: -26, width: 1 }
      ], fills: [{ a: 2, b: 3, color: 'rgba(38,166,154,0.10)' }] };
    } },
    psar: { name: 'Parabolic SAR', group: 'Trend', pane: 'main', inputs: [IN('af', 0.02, 0.005, 0.1, 'AF start'), IN('afmax', 0.2, 0.05, 1, 'AF max')], colors: [C.white], compute(d, p) { const r = psarCalc(d, p.af, p.afmax); return { dots: [{ data: r.data, colors: r.colors }] }; } },
    adx: { name: 'ADX / DMI', group: 'Trend', pane: 'sub', inputs: [IN('len', 14, 2, 100, 'Length')], colors: [C.blue, C.green, C.red], compute(d, p) { const r = adxCalc(d, p.len); return { lines: [{ title: 'ADX', color: C.blue, data: r.adx, width: 1.6 }, { title: '+DI', color: C.green, data: r.pdi }, { title: '-DI', color: C.red, data: r.ndi }], hlines: [{ price: 25 }] }; } },
    rsi: { name: 'RSI', group: 'Momentum', pane: 'sub', inputs: [IN('len', 14, 2, 100, 'Length'), IN('srcSel', 'close', null, null, 'Source')], colors: [C.purple], compute(d, p) { const v = src(d, p.srcSel); return { lines: [{ title: 'RSI ' + p.len, color: C.purple, data: rsi(v, p.len) }], hlines: [{ price: 70 }, { price: 30 }], zeroLine: false, bands: true }; } },
    macd: { name: 'MACD', group: 'Momentum', pane: 'sub', inputs: [IN('fast', 12, 2, 100, 'Fast'), IN('slow', 26, 2, 200, 'Slow'), IN('sig', 9, 1, 100, 'Signal')], colors: [C.blue, C.orange], compute(d, p) {
      const r = macdCalc(src(d, 'close'), p.fast, p.slow, p.sig);
      const hc = r.hist.map(v => v == null ? null : (v >= 0 ? 'rgba(38,166,154,0.6)' : 'rgba(239,83,80,0.6)'));
      return { lines: [{ title: 'MACD', color: C.blue, data: r.line }, { title: 'Signal', color: C.orange, data: r.signal }], hist: r.hist, histColors: hc, zeroLine: true };
    } },
    stoch: { name: 'Stochastic', group: 'Momentum', pane: 'sub', inputs: [IN('n', 14, 2, 200, '%K Length'), IN('kS', 3, 1, 20, '%K Smooth'), IN('dS', 3, 1, 20, '%D Smooth')], colors: [C.blue, C.orange], compute(d, p) { const r = stoch(d, p.n, p.kS, p.dS); return { lines: [{ title: '%K', color: C.blue, data: r.k }, { title: '%D', color: C.orange, data: r.d }], hlines: [{ price: 80 }, { price: 20 }] }; } },
    cci: { name: 'CCI', group: 'Momentum', pane: 'sub', inputs: [IN('len', 20, 2, 200, 'Length')], colors: [C.cyan], compute(d, p) { return { lines: [{ title: 'CCI ' + p.len, color: C.cyan, data: cciCalc(d, p.len) }], hlines: [{ price: 100 }, { price: -100 }], zeroLine: true }; } },
    roc: { name: 'Rate of Change', group: 'Momentum', pane: 'sub', inputs: [IN('len', 10, 1, 200, 'Length')], colors: [C.yellow], compute(d, p) { const v = src(d, 'close'); const out = v.map((x, i) => i >= p.len ? (x / v[i - p.len] - 1) * 100 : null); return { lines: [{ title: 'ROC ' + p.len, color: C.yellow, data: out }], zeroLine: true }; } },
    mom: { name: 'Momentum', group: 'Momentum', pane: 'sub', inputs: [IN('len', 10, 1, 200, 'Length')], colors: [C.purple], compute(d, p) { const v = src(d, 'close'); const out = v.map((x, i) => i >= p.len ? x - v[i - p.len] : null); return { lines: [{ title: 'MOM ' + p.len, color: C.purple, data: out }], zeroLine: true }; } },
    bb: { name: 'Bollinger Bands', group: 'Volatility', pane: 'main', inputs: [IN('len', 20, 2, 500, 'Length'), IN('mult', 2, 0.5, 6, 'StdDev ×'), IN('srcSel', 'close', null, null, 'Source')], colors: [C.blue], compute(d, p) {
      const v = src(d, p.srcSel), mid = sma(v, p.len), sd = stdev(v, p.len);
      const up = mid.map((m, i) => m != null ? m + p.mult * sd[i] : null);
      const lo = mid.map((m, i) => m != null ? m - p.mult * sd[i] : null);
      return { lines: [{ title: 'BB mid', color: C.blue, data: mid }, { title: 'BB up', color: C.blue, data: up, width: 1 }, { title: 'BB low', color: C.blue, data: lo, width: 1 }], fills: [{ a: 1, b: 2, color: 'rgba(59,130,246,0.08)' }] };
    } },
    keltner: { name: 'Keltner Channels', group: 'Volatility', pane: 'main', inputs: [IN('len', 20, 2, 500, 'EMA Length'), IN('mult', 2, 0.5, 6, 'ATR ×')], colors: [C.orange], compute(d, p) {
      const mid = ema(src(d, 'close'), p.len), a = atr(d, 10);
      const up = mid.map((m, i) => m != null && a[i] != null ? m + p.mult * a[i] : null);
      const lo = mid.map((m, i) => m != null && a[i] != null ? m - p.mult * a[i] : null);
      return { lines: [{ title: 'KC mid', color: C.orange, data: mid }, { title: 'KC up', color: C.orange, data: up, width: 1 }, { title: 'KC low', color: C.orange, data: lo, width: 1 }], fills: [{ a: 1, b: 2, color: 'rgba(245,166,35,0.07)' }] };
    } },
    donchian: { name: 'Donchian Channels', group: 'Volatility', pane: 'main', inputs: [IN('len', 20, 2, 500, 'Length')], colors: [C.purple], compute(d, p) {
      const up = highest(d.map(k => k.h), p.len), lo = lowest(d.map(k => k.l), p.len);
      const mid = up.map((u, i) => u != null ? (u + lo[i]) / 2 : null);
      return { lines: [{ title: 'DC up', color: C.purple, data: up, width: 1 }, { title: 'DC mid', color: C.purple, data: mid, dash: true }, { title: 'DC low', color: C.purple, data: lo, width: 1 }] };
    } },
    atr: { name: 'ATR', group: 'Volatility', pane: 'sub', inputs: [IN('len', 14, 2, 200, 'Length')], colors: [C.orange], compute(d, p) { return { lines: [{ title: 'ATR ' + p.len, color: C.orange, data: atr(d, p.len) }] }; } },
    vwap: { name: 'VWAP', group: 'Volume', pane: 'main', inputs: [], colors: [C.yellow], compute(d, p, meta, panel) { return { lines: [{ title: 'VWAP', color: C.yellow, data: vwapCalc(d, panel.tfMin), width: 1.6 }] }; } },
    obv: { name: 'On Balance Volume', group: 'Volume', pane: 'sub', inputs: [], colors: [C.cyan], compute(d, p) { return { lines: [{ title: 'OBV', color: C.cyan, data: obvCalc(d) }] }; } },
    mfi: { name: 'Money Flow Index', group: 'Volume', pane: 'sub', inputs: [IN('len', 14, 2, 100, 'Length')], colors: [C.green], compute(d, p) { return { lines: [{ title: 'MFI ' + p.len, color: C.green, data: mfiCalc(d, p.len) }], hlines: [{ price: 80 }, { price: 20 }] }; } },
    pivots: { name: 'Pivot Points', group: 'Trend', pane: 'main', inputs: [IN('kind', 'classic', null, null, 'Formula', [['classic', 'pp_classic'], ['fib', 'pp_fib'], ['cam', 'pp_cam']])], colors: [C.yellow, C.red, C.green], compute(d, p, meta, panel) {
      const r = pivotsCalc(d, panel.tfMin, p.kind || 'classic');
      const L = [
        { title: 'P', color: p._c0 || C.yellow, data: r.P, width: 1.5 },
        { title: 'R1', color: C.red, data: r.R1, width: 1, dash: true },
        { title: 'R2', color: C.red, data: r.R2, width: 1, dash: true },
        { title: 'R3', color: C.red, data: r.R3, width: 1, dash: true },
        { title: 'S1', color: C.green, data: r.S1, width: 1, dash: true },
        { title: 'S2', color: C.green, data: r.S2, width: 1, dash: true },
        { title: 'S3', color: C.green, data: r.S3, width: 1, dash: true }
      ];
      if (r.has4) { L.push({ title: 'R4', color: C.red, data: r.R4, width: 1, dash: true }); L.push({ title: 'S4', color: C.green, data: r.S4, width: 1, dash: true }); }
      return { lines: L };
    } },
    volprofile: { name: 'Volume Profile', group: 'Volume', pane: 'main', inputs: [IN('rows', 28, 8, 60, 'Rows')], colors: [C.blue], compute() { return {}; } }
  },
  groups: ['Trend', 'Momentum', 'Volatility', 'Volume'],
  recomputePanel(panel) {
    for (const inst of panel.indicators) {
      const def = this.list[inst.type];
      if (!def) continue;
      if (inst.type === 'volprofile') { panel._indCache.set(inst.id, {}); continue; }
      try {
        const inputs = Object.assign({}, ...def.inputs.map(i => ({ [i.k]: i.def })), inst.inputs);
        inputs._c0 = (inst.colors && inst.colors[0]) || def.colors[0];
        const res = def.compute(panel.data, inputs, panel.meta, panel);
        panel._indCache.set(inst.id, res);
      } catch (e) { TM.log('Indicator ' + inst.type + ': ' + e.message, 'error'); panel._indCache.delete(inst.id); }
    }
    /* drop caches of removed instances */
    for (const id of Array.from(panel._indCache.keys())) if (!panel.indicators.find(i => i.id === id)) panel._indCache.delete(id);
  },
  newInstance(type) {
    const def = this.list[type];
    const inst = { id: TM.uid(), type, pane: def.pane, visible: true, inputs: {}, colors: def.colors.slice() };
    def.inputs.forEach(i => { if (i.def != null) inst.inputs[i.k] = i.def; });
    return inst;
  }
};

/* volume profile is drawn from the visible slice, not cached series */
ChartPanel.prototype._volProfile = function (ctx, rd, pal, ind) {
  const mp = this.mainPane();
  const [i0, i1] = this.visI;
  const rows = (ind.inputs && ind.inputs.rows) || 28;
  let lo = Infinity, hi = -Infinity;
  for (let i = i0; i < i1; i++) { const k = rd[i]; if (!k) continue; lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); }
  if (!isFinite(lo)) return;
  const bh = (hi - lo) / rows;
  const buckets = new Array(rows).fill(0);
  for (let i = i0; i < i1; i++) {
    const k = rd[i]; if (!k) continue;
    const tp = (k.h + k.l + k.c) / 3;
    const b = TM.clamp(Math.floor((tp - lo) / bh), 0, rows - 1);
    buckets[b] += k.v;
  }
  const vmax = Math.max(...buckets, 1);
  const maxW = (this.W - this.axW) * 0.22;
  let pocI = 0; buckets.forEach((v, i) => { if (v > buckets[pocI]) pocI = i; });
  for (let b = 0; b < rows; b++) {
    if (!buckets[b]) continue;
    const y1 = this.yP(mp, lo + (b + 1) * bh), y2 = this.yP(mp, lo + b * bh);
    const w = (buckets[b] / vmax) * maxW;
    ctx.fillStyle = this.hexA(pal.accent, b === pocI ? 0.45 : 0.25);
    ctx.fillRect(this.W - this.axW - w, y1, w, Math.max(1, y2 - y1 - 1));
  }
  const yPoc = this.yP(mp, lo + (pocI + 0.5) * bh);
  ctx.save(); ctx.strokeStyle = this.hexA(pal.warn, 0.7); ctx.setLineDash([2, 4]);
  ctx.beginPath(); ctx.moveTo(0, yPoc); ctx.lineTo(this.W - this.axW, yPoc); ctx.stroke(); ctx.restore();
};
