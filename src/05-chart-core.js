/* ============================================================
   TRADEMASTER PRO — chart.js (core)
   Canvas chart engine: scales, pan/zoom, crosshair, transforms,
   multi-pane layout, live updates. Rendering lives in chart-render.js
   ============================================================ */
const CHART_TYPES = ['candles', 'hollow', 'bars', 'line', 'area', 'baseline', 'heikin', 'renko', 'kagi', 'pnf'];
const PRICE_TYPES = ['renko', 'kagi', 'pnf'];          // index/column based
const CT_LABEL = { candles: 'ct_candles', hollow: 'ct_hollow', bars: 'ct_bars', line: 'ct_line', area: 'ct_area', baseline: 'ct_baseline', heikin: 'ct_heikin', renko: 'ct_renko', kagi: 'ct_kagi', pnf: 'ct_pnf' };
const UP = '#26a69a', DOWN = '#ef5350';

function atrArr(data, n) {
  const out = new Array(data.length).fill(null);
  let prevC = null, sum = 0, cnt = 0;
  for (let i = 0; i < data.length; i++) {
    const k = data[i];
    const tr = prevC == null ? k.h - k.l : Math.max(k.h - k.l, Math.abs(k.h - prevC), Math.abs(k.l - prevC));
    if (i < n) { sum += tr; cnt++; out[i] = sum / cnt; }
    else { out[i] = out[i - 1] + (tr - out[i - 1]) / n; }
    prevC = k.c;
  }
  return out;
}
function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / p;
  return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p;
}
function niceCeil(v) { const s = niceStep(v); return s * Math.max(1, Math.ceil(v / s)); }

/* ---------- price-based chart transforms ---------- */
function heikinAshi(d) {
  const out = []; let po = null, pc = null;
  for (const k of d) {
    const hc = (k.o + k.h + k.l + k.c) / 4;
    const ho = po == null ? (k.o + k.c) / 2 : (po + pc) / 2;
    out.push({ t: k.t, o: ho, h: Math.max(k.h, ho, hc), l: Math.min(k.l, ho, hc), c: hc, v: k.v });
    po = ho; pc = hc;
  }
  return out;
}
function renkoBricks(d, meta, atrs) {
  if (d.length < 20) return [];
  let b = 0, nb = 0; for (let i = Math.max(0, d.length - 100); i < d.length; i++) if (atrs[i]) { b += atrs[i]; nb++; }
  b = (nb ? b / nb : 0) * 0.6;
  b = Math.max(meta.tick, +(b.toPrecision(3)));
  const out = []; let dir = 0, ref = d[0].c, t0 = d[0].t;
  for (const k of d) {
    let moved = true;
    while (moved) {
      moved = false;
      if (dir >= 0 && k.c >= ref + b) { out.push({ t: t0, o: ref, h: ref + b, l: ref, c: ref + b, v: 0, dir: 1 }); ref += b; dir = 1; moved = true; t0 = k.t; }
      else if (dir <= 0 && k.c <= ref - b) { out.push({ t: t0, o: ref, h: ref, l: ref - b, c: ref - b, v: 0, dir: -1 }); ref -= b; dir = -1; moved = true; t0 = k.t; }
      else if (dir > 0 && k.c <= ref - 2 * b) { out.push({ t: t0, o: ref, h: ref, l: ref - b, c: ref - b, v: 0, dir: -1 }); ref -= b; dir = -1; moved = true; t0 = k.t; }
      else if (dir < 0 && k.c >= ref + 2 * b) { out.push({ t: t0, o: ref, h: ref + b, l: ref, c: ref + b, v: 0, dir: 1 }); ref += b; dir = 1; moved = true; t0 = k.t; }
      if (out.length > 3000) return out.slice(-3000);
    }
  }
  return out;
}
function kagiCols(d, meta, atrs) {
  if (d.length < 20) return [];
  let rv = 0, nk = 0; for (let i = Math.max(0, d.length - 100); i < d.length; i++) if (atrs[i]) { rv += atrs[i]; nk++; }
  rv = Math.max(meta.tick, +((nk ? rv / nk : 0) * 0.9).toPrecision(3));
  const cols = []; let dir = 0, ext = d[0].c, start = d[0].c, t0 = d[0].t;
  /* each column records st (its turn-in level) and end (its true tip), so the
     drawn vertical spans the full column instead of a reversed rv fragment */
  for (const k of d) {
    if (dir === 0) {
      if (k.c >= ext + rv) { dir = 1; start = ext; ext = k.c; t0 = k.t; }
      else if (k.c <= ext - rv) { dir = -1; start = ext; ext = k.c; t0 = k.t; }
      continue;
    }
    if (dir > 0) {
      if (k.c > ext) { ext = k.c; }
      else if (k.c <= ext - rv) { cols.push({ t: t0, dir: 1, st: start, top: Math.max(start, ext), bot: Math.min(start, ext), end: ext }); dir = -1; start = ext; ext = k.c; t0 = k.t; }
    } else {
      if (k.c < ext) { ext = k.c; }
      else if (k.c >= ext + rv) { cols.push({ t: t0, dir: -1, st: start, top: Math.max(start, ext), bot: Math.min(start, ext), end: ext }); dir = 1; start = ext; ext = k.c; t0 = k.t; }
    }
    if (cols.length > 2000) break;
  }
  if (cols.length) cols.push({ t: t0, dir, st: start, top: Math.max(start, ext), bot: Math.min(start, ext), end: ext, live: true });
  return cols;
}
function pnfCols(d, meta, atrs) {
  if (d.length < 20) return [];
  let bx = 0, np = 0; for (let i = Math.max(0, d.length - 100); i < d.length; i++) if (atrs[i]) { bx += atrs[i]; np++; }
  bx = Math.max(meta.tick, +((np ? bx / np : 0) * 0.25).toPrecision(3));
  const cols = []; let dir = 0, lo = Math.floor(d[0].c / bx), hi = lo;
  const toP = (n) => +(n * bx).toFixed(meta.digits + 2);
  for (const k of d) {
    const cb = Math.round(k.c / bx);
    if (dir === 0) {
      if (cb >= hi + 3) { dir = 1; hi = cb; lo = hi - 2; }
      else if (cb <= lo - 3) { dir = -1; lo = cb; hi = lo + 2; }
      continue;
    }
    /* from ≤ to is guaranteed on both phases; a new column starts one box
       past the previous extreme (standard P&F turn) */
    if (dir > 0) {
      if (cb > hi) { hi = cb; }
      else if (cb <= hi - 3) { cols.push({ t: k.t, dir: 1, from: lo, to: hi }); dir = -1; lo = cb; hi = hi - 1; }
    } else {
      if (cb < lo) { lo = cb; }
      else if (cb >= lo + 3) { cols.push({ t: k.t, dir: -1, from: lo, to: hi }); dir = 1; hi = cb; lo = lo + 1; }
    }
    if (cols.length > 300) break;
  }
  if (cols.length) cols.push({ t: d[d.length - 1].t, dir, from: Math.min(lo, hi), to: Math.max(lo, hi), live: true });
  /* top/bot mirror pTop/pBot so computeRanges scales the Y axis correctly */
  cols.forEach(c => { c.pTop = toP(c.to + (c.dir > 0 ? 0.5 : 0)); c.pBot = toP(c.from - (c.dir > 0 ? 0 : 0.5)); c.top = c.pTop; c.bot = c.pBot; });
  return cols;
}

/* ============================================================ */
class ChartPanel {
  constructor(host, id, cfg) {
    this.id = id;
    this.symbol = cfg.symbol || 'BTCUSDT';
    this.tf = cfg.tf || '15m';
    this.type = cfg.type || 'candles';
    this.data = []; this.rdata = []; this.mode = 'demo'; this.rev = 0; this._dataId = 0;
    this.view = { start: 0, bars: 130 };
    this.yManual = null;
    this.indicators = Array.isArray(cfg.indicators) ? cfg.indicators.slice() : [];
    this.showVolume = cfg.showVolume !== false;
    this.drawings = []; this.selected = null; this.tool = 'cursor'; this.pending = null; this.measure = null;
    this.hover = null; this.signals = []; this.smc = null;
    this._indCache = new Map();
    this.loading = false; this.loadingOlder = false; this._lastLight = 0; this._raf = 0;

    this.host = TM.el('div', { class: 'chart-panel focused' });
    host.appendChild(this.host);
    this.base = TM.el('canvas', { class: 'cp-base' });
    this.over = TM.el('canvas', { class: 'cp-over' });
    this.host.appendChild(this.base); this.host.appendChild(this.over);
    this.bctx = this.base.getContext('2d'); this.octx = this.over.getContext('2d');
    /* mobile OSes can drop a 2D canvas context under memory pressure: every
       draw call then silently no-ops and the panel shows a frozen frame until
       reload. preventDefault() asks the browser to restore the context, and on
       restore we rebuild the DPR transform and repaint from resize(). */
    for (const cv of [this.base, this.over]) {
      cv.addEventListener('contextlost', (e) => { e.preventDefault(); TM.log('Canvas context lost (' + this.symbol + ') — waiting for restore', 'warn'); });
      cv.addEventListener('contextrestored', () => { TM.log('Canvas context restored (' + this.symbol + ')', 'info'); this.resize(); });
    }
    this.lgMain = TM.el('div', { class: 'lg-main' });
    this.lgRows = TM.el('div', { class: 'lg-row' });
    const lg = TM.el('div', { class: 'cp-legend' }, this.lgMain, this.lgRows);
    this.host.appendChild(lg);
    const corner = TM.el('div', { class: 'cp-corner' },
      TM.el('button', { title: 'Auto scale', html: TM.icon('expand', 13), onclick: () => { this.yManual = null; this.defaultView(); } }));
    this.host.appendChild(corner);
    this.emptyEl = TM.el('div', { class: 'cp-empty', style: 'display:none' }, TM.el('div', { class: 'spin' }), TM.el('div', { text: TM.t('loading_data') }));
    this.host.appendChild(this.emptyEl);

    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.host);
    this.W = 0; this.H = 0;
    this.resize();
    this._bind();
    this.loadDrawings();
  }
  get meta() { return SYM_MAP[this.symbol] || SYMBOLS[0]; }
  get tfMin() { return TM.TF_MIN[this.tf]; }
  get tfMs() { return TM.TF_MS[this.tf]; }
  /* axis width adapts to the formatted last price so the live badge and the
     grid labels never crowd or clip (62px floor ≈ short prices, 96px cap). */
  get axW() {
    let last = this.data.length ? this.data[this.data.length - 1].c : this.meta.base;
    if (!isFinite(last)) last = this.meta.base;
    const d = this.meta.digits;
    const ip = Math.max(1, String(Math.floor(Math.abs(last))).length);
    const commas = Math.max(0, Math.floor((ip - 1) / 3));
    const chars = ip + commas + 1 + d; /* integer part + thousands separators + dot + decimals */
    return Math.round(TM.clamp(20 + chars * 6.3, 62, 96));
  }
  get axB() { return 26; }

  /* ---------- lifecycle ---------- */
  destroy() { if (this._rafTo) { clearTimeout(this._rafTo); this._rafTo = 0; } this._ro.disconnect(); TM.data.unsubscribePanel(this); this.host.remove(); }
  resize() {
    const r = this.host.getBoundingClientRect();
    if (r.width < 20 || r.height < 20) return;
    this.W = Math.round(r.width); this.H = Math.round(r.height);
    const dpr = window.devicePixelRatio || 1;
    for (const cv of [this.base, this.over]) { cv.width = Math.round(this.W * dpr); cv.height = Math.round(this.H * dpr); }
    this.bctx.setTransform(dpr, 0, 0, dpr, 0, 0); this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.invalidate();
  }

  /* ---------- data pipeline ---------- */
  setSeries(candles, mode) {
    this.data = candles; this.mode = mode; this.rev++; this._dataId++;
    this.view = { start: Math.max(0, candles.length - 122), bars: 130 };
    this.yManual = null;
    this.recomputeAll();
    this._updateBadge();
    /* bookTicker is a Binance stream — subscribe only for Binance symbols, and
       drop the previous subscription when the symbol or mode changes, so a
       re-pointed or deleted panel never leaks a stream (fixed in unsubscribePanel) */
    const isBnb = SYM_MAP[this.symbol] && SYM_MAP[this.symbol].src === 'binance';
    if (mode === 'live' && isBnb) {
      const bs = this.symbol.toLowerCase() + '@bookTicker';
      if (this._bookFn && this._bookSym !== this.symbol) { WS.unsub(this._bookSym.toLowerCase() + '@bookTicker', this._bookFn); this._bookFn = null; }
      if (!this._bookFn) {
        this._bookSym = this.symbol;
        this._bookFn = (d) => { const tk = TM.tickers[this.symbol] || (TM.tickers[this.symbol] = {}); tk.bid = +d.b; tk.ask = +d.a; tk.ts = Date.now(); TM.bus.emit('tick', this.symbol, +d.b); };
        WS.sub(bs, this._bookFn);
      }
    } else if (this._bookFn) {
      WS.unsub((this._bookSym || this.symbol).toLowerCase() + '@bookTicker', this._bookFn);
      this._bookFn = null; this._bookSym = null;
    }
    this.invalidate();
  }
  prepend(old) {
    if (!old.length) return;
    this.data = old.concat(this.data);
    this.view.start += old.length;
    this.rev++; this._dataId++;
    this.recomputeAll(); this._updateBadge();
    this.invalidate();
  }
  applyLive(bar, closed) {
    if (PRICE_TYPES.includes(this.type)) { if (closed) { this.rev++; this.recomputeAll(); this.invalidate(); } return; }
    const last = this.data[this.data.length - 1];
    if (!last) return;
    if (bar.t === last.t) { this.data[this.data.length - 1] = bar; }
    else if (bar.t > last.t) {
      const atRight = this.view.start + this.view.bars >= this.data.length - 1.5;
      this.data.push(bar);
      if (this.data.length > 6000) { this.data.shift(); this.view.start--; }
      if (atRight) this.view.start += 1;
    } else return;
    this.rev++;
    if (closed) {
      /* a throwing indicator/SMC pass must never break the update chain —
         the invalidate() below has to run so the chart keeps drawing even
         when a recompute hiccups (otherwise the panel froze on one frame) */
      try { this.recomputeAll(); TM.bus.emit('barclose', this); }
      catch (e) { TM.log('bar-close recompute failed (' + this.symbol + '): ' + e.message, 'warn'); }
    }
    else { try { this._light(); } catch (e) {} }   /* a light-update hiccup must not skip the invalidate() below (frozen frame) */
    this.invalidate();
  }
  applyTick(price) {
    if (PRICE_TYPES.includes(this.type)) return;
    const last = this.data[this.data.length - 1]; if (!last) return;
    last.c = price; if (price > last.h) last.h = price; if (price < last.l) last.l = price;
    /* Heikin Ashi renders a transform cached by rev, which ticks never bump —
       so update the live HA candle in place from the previous HA candle,
       otherwise it stayed frozen between closes */
    if (this.type === 'heikin' && this._rd && this._rdRev === this.rev && this._rdType === 'heikin' && this._rd.length) {
      const rd = this._rd, k = last, ha = rd[rd.length - 1], p = rd[rd.length - 2];
      const hc = (k.o + k.h + k.l + k.c) / 4;
      const ho = p ? (p.o + p.c) / 2 : (k.o + k.c) / 2;
      ha.o = ho; ha.c = hc; ha.h = Math.max(k.h, ho, hc); ha.l = Math.min(k.l, ho, hc);
    }
    this._light(); this.invalidate();
  }
  _light() {
    const now = Date.now();
    if (now - this._lastLight < 900) return;
    this._lastLight = now;
    try {
      if (TM.ind) TM.ind.recomputePanel(this);
      if (TM.signals) TM.signals.computePanel(this, false);
    } catch (e) { TM.log('live recompute failed (' + this.symbol + '): ' + e.message, 'warn'); }
  }
  recomputeAll() {
    this._getRData(true);
    if (TM.ind) TM.ind.recomputePanel(this);
    if (TM.smc) this.smc = TM.smc.compute(this);
    if (TM.signals) TM.signals.computePanel(this, true);
    TM.bus.emit('panelUpdate', this);
  }
  _getRData(force) {
    if (!force && this._rd && this._rdRev === this.rev && this._rdType === this.type) return this._rd;
    let out = this.data;
    if (this.type === 'heikin') out = heikinAshi(this.data);
    else if (this.type === 'renko') out = renkoBricks(this.data, this.meta, atrArr(this.data, 14));
    else if (this.type === 'kagi') out = kagiCols(this.data, this.meta, atrArr(this.data, 14));
    else if (this.type === 'pnf') out = pnfCols(this.data, this.meta, atrArr(this.data, 14));
    this._rd = out; this._rdRev = this.rev; this._rdType = this.type;
    return out;
  }
  getRData() { return this._getRData(false); }

  /* ---------- geometry ---------- */
  layout() {
    const plotH = this.H - this.axB;
    const subs = this.indicators.filter(i => i.visible !== false && i.pane === 'sub').slice(0, 3);
    let paneH = subs.length ? TM.clamp(plotH * 0.24, 60, 150) : 0;
    if (subs.length * paneH > plotH * 0.55) paneH = plotH * 0.55 / subs.length;
    const mainH = plotH - subs.length * paneH;
    this.panes = [{ key: 'main', y: 0, h: mainH, main: true }];
    let y = mainH;
    for (const ind of subs) { this.panes.push({ key: ind.id, y, h: paneH, ind }); y += paneH; }
    this.plotH = plotH;
  }
  mainPane() { return this.panes[0]; }
  barW() { return (this.W - this.axW) / this.view.bars; }
  xOfI(i) { return (i - this.view.start + 0.5) * this.barW(); }
  iOfX(x) { return x / this.barW() + this.view.start - 0.5; }
  yP(pane, p) { const [lo, hi] = pane.range; return pane.y + (hi - p) / (hi - lo) * pane.h; }
  pAtY(pane, y) { const [lo, hi] = pane.range; return hi - (y - pane.y) / pane.h * (hi - lo); }
  /* gap-safe time↔index mapping: Yahoo/ECB series skip weekends/holidays,
     so a linear (t − t0) / tfMs drifts on every gap. Built per data change. */
  _timeMap() {
    const rd = this.getRData();
    const last = rd.length ? rd[rd.length - 1].t : 0;
    if (this._tm && this._tmRd === rd && this._tmLen === rd.length && this._tmLast === last) return this._tm;
    const map = new Map(), times = new Array(rd.length);
    for (let i = 0; i < rd.length; i++) { map.set(rd[i].t, i); times[i] = rd[i].t; }
    this._tm = { map, times }; this._tmRd = rd; this._tmLen = rd.length; this._tmLast = last;
    return this._tm;
  }
  /* fractional index for a timestamp: exact hit, interpolated inside a gap,
     or extrapolated beyond the first/last bar */
  _timeIdx(t) {
    const { map, times } = this._timeMap();
    const exact = map.get(t);
    if (exact != null) return exact;
    const n = times.length;
    if (t <= times[0]) return (t - times[0]) / this.tfMs;
    if (t >= times[n - 1]) return (n - 1) + (t - times[n - 1]) / this.tfMs;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
    return lo + (t - times[lo]) / (times[hi] - times[lo]);
  }
  idxByTime(t) {
    const rd = this.getRData();
    if (!rd.length) return null;
    if (!PRICE_TYPES.includes(this.type)) return Math.round(this._timeIdx(t));
    let best = null, bd = Infinity;
    for (let i = 0; i < rd.length; i++) { const d = Math.abs(rd[i].t - t); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  timeByIdx(i) {
    const rd = this.getRData();
    if (i >= 0 && i < rd.length) return rd[Math.round(i)].t;
    if (!PRICE_TYPES.includes(this.type) && rd.length) {
      i = Math.round(i);
      return i < 0 ? rd[0].t + i * this.tfMs : rd[rd.length - 1].t + (i - (rd.length - 1)) * this.tfMs;
    }
    return null;
  }
  xOfTime(t) {
    if (PRICE_TYPES.includes(this.type)) { const i = this.idxByTime(t); return i == null ? null : this.xOfI(i); }
    const rd = this.getRData(); if (!rd.length) return null;
    return this.xOfI(this._timeIdx(t));
  }

  /* ---------- view ---------- */
  clampView() {
    const len = this.getRData().length;
    this.view.bars = TM.clamp(this.view.bars, 6, 1500);
    const maxStart = Math.max(0, len - 3);
    const minStart = -this.view.bars * 0.15;
    this.view.start = TM.clamp(this.view.start, minStart, maxStart);
    if (len < 2) this.view.start = 0;
  }
  defaultView() {
    const len = this.getRData().length;
    this.view.bars = Math.min(130, Math.max(20, len));
    this.view.start = Math.max(0, len - this.view.bars * 0.94);
    this.yManual = null;
    this.invalidate();
  }
  fitAll() {
    const len = this.getRData().length;
    this.view.bars = len + 12; this.view.start = -2;
    this.yManual = null;
    this.invalidate();
  }
  ensureTime(t) {
    const i = this.idxByTime(t); if (i == null) return;
    this.view.start = TM.clamp(i - this.view.bars / 2, -this.view.bars * 0.15, Math.max(0, this.data.length - 3));
    this.invalidate();
  }

  /* ---------- ranges ---------- */
  computeRanges() {
    const rd = this.getRData();
    const len = rd.length;
    const i0 = TM.clamp(Math.floor(this.view.start), 0, Math.max(0, len - 1));
    const i1 = TM.clamp(Math.ceil(this.view.start + this.view.bars), i0 + 1, Math.max(1, len));
    this.visI = [i0, i1];
    const useLine = ['line', 'area', 'baseline'].includes(this.type);
    let lo = Infinity, hi = -Infinity, vmax = 0;
    for (let i = i0; i < i1; i++) {
      const k = rd[i]; if (!k) continue;
      if (k.dir != null) { lo = Math.min(lo, k.bot != null ? k.bot : k.l); hi = Math.max(hi, k.top != null ? k.top : k.h); }
      else if (useLine) { lo = Math.min(lo, k.c); hi = Math.max(hi, k.c); }
      else { lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); }
      vmax = Math.max(vmax, k.v || 0);
    }
    if (this.panes) {
      for (const ind of this.indicators) {
        if (ind.pane !== 'main' || ind.visible === false) continue;
        const res = this._indCache.get(ind.id); if (!res) continue;
        for (const ln of (res.lines || [])) {
          const off = ln.offset || 0;
          for (let i = i0; i < Math.min(len, i1 + 1); i++) {
            const v = ln.data[i - off]; if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
          }
        }
      }
    }
    if (!isFinite(lo) || !isFinite(hi)) { lo = this.meta.base * 0.98; hi = this.meta.base * 1.02; }
    const mp = this.mainPane();
    if (this.yManual) { mp.range = this.yManual; }
    else {
      const pad = (hi - lo) * 0.07 || hi * 0.01 || 1;
      mp.range = [lo - pad, hi + pad];
    }
    mp.vmax = vmax;
    for (const p of this.panes) {
      if (p.main) continue;
      const res = this._indCache.get(p.ind.id); if (!res) { p.range = [0, 1]; continue; }
      let l2 = Infinity, h2 = -Infinity;
      for (const ln of (res.lines || [])) for (let i = i0; i < i1; i++) { const v = ln.data[i]; if (v != null && isFinite(v)) { l2 = Math.min(l2, v); h2 = Math.max(h2, v); } }
      if (res.hist) for (let i = i0; i < i1; i++) { const v = res.hist[i]; if (v != null && isFinite(v)) { l2 = Math.min(l2, v); h2 = Math.max(h2, v); } }
      if (res.shapes) for (const s of res.shapes) for (let i = i0; i < i1; i++) { const v = s.data[i]; if (v != null && isFinite(v)) { l2 = Math.min(l2, v); h2 = Math.max(h2, v); } }
      if (res.hlines) for (const h of res.hlines) { l2 = Math.min(l2, h.price); h2 = Math.max(h2, h.price); }
      if (res.zeroLine) { l2 = Math.min(l2, 0); h2 = Math.max(h2, 0); }
      if (!isFinite(l2) || !isFinite(h2)) { l2 = 0; h2 = 1; }
      if (h2 - l2 < 1e-12) { h2 = l2 + 1; }
      const pad2 = (h2 - l2) * 0.1;
      p.range = [l2 - pad2, h2 + pad2];
    }
  }

  /* ---------- interactions ---------- */
  _bind() {
    const ov = this.over;
    ov.style.touchAction = 'none';
    this._ptrs = new Map();
    ov.addEventListener('pointerdown', (e) => this._down(e));
    ov.addEventListener('pointermove', (e) => this._move(e));
    ov.addEventListener('pointerup', (e) => this._up(e));
    ov.addEventListener('pointercancel', (e) => this._up(e));
    ov.addEventListener('pointerleave', () => { if (!this._dragging && !this.pending) { this.hover = null; this._renderOverlay(); this._legend(); } });
    ov.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    ov.addEventListener('dblclick', (e) => this._dbl(e));
    ov.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  _pos(e) {
    const r = this.over.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  _down(e) {
    if (e.button === 2) return;
    const { x, y } = this._pos(e);
    TM.charts.setActive(this.id);
    this._ptrs.set(e.pointerId, { x, y });
    if (this._ptrs.size === 2) { this._pinch = { d: this._pinchDist(), bars: this.view.bars }; this._dragging = false; this._pan = null; return; }
    if (TM.draw && TM.draw.onDown(this, x, y, e)) { this._dragging = 'tool'; return; }
    this._pan = { x0: x, s0: this.view.start };
    this._dragging = 'pan';
    this.over.setPointerCapture(e.pointerId);
  }
  _pinchDist() {
    const a = Array.from(this._ptrs.values());
    return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
  }
  _move(e) {
    const { x, y } = this._pos(e);
    const prev = this._ptrs.get(e.pointerId);
    if (prev) this._ptrs.set(e.pointerId, { x, y });
    if (this._ptrs.size === 2 && this._pinch) {
      const d = this._pinchDist();
      const k = this._pinch.d / Math.max(10, d);
      const idx = this.view.start + this.view.bars / 2;
      this.view.bars = TM.clamp(this._pinch.bars * k, 6, 1500);
      this.view.start = idx - this.view.bars / 2;
      this.clampView(); this.invalidate();
      return;
    }
    if (this._dragging === 'tool') { if (TM.draw) TM.draw.onMove(this, x, y, e); return; }
    if (this._dragging === 'pan' && this._pan) {
      this.view.start = this._pan.s0 - (x - this._pan.x0) / this.barW();
      this.clampView();
      if (this.view.start < 25 && !this.loadingOlder && this.data.length) TM.data.loadOlder(this);
      this.invalidate(); this._legend();
      return;
    }
    this.hover = { x, y, i: this.iOfX(x), inPlot: x < this.W - this.axW && y < this.plotH };
    this._renderOverlay(); this._legend();
    TM.charts.syncCross(this, x, y);
  }
  _up(e) {
    const { x, y } = this._pos(e);
    this._ptrs.delete(e.pointerId);
    if (this._ptrs.size < 2) this._pinch = null;
    if (this._dragging === 'tool' && TM.draw) TM.draw.onUp(this, x, y, e);
    this._dragging = null; this._pan = null;
  }
  _wheel(e) {
    e.preventDefault();
    const { x, y } = this._pos(e);
    const k = e.deltaY > 0 ? 1.13 : 1 / 1.13;
    if (x > this.W - this.axW && y < this.plotH) {
      const mp = this.mainPane(); const [lo, hi] = mp.range;
      const c = (lo + hi) / 2, half = (hi - lo) / 2 * k;
      this.yManual = [c - half, c + half];
      this.invalidate(); return;
    }
    const idx = this.iOfX(x);
    this.view.bars = TM.clamp(this.view.bars * k, 6, 1500);
    this.view.start = idx + 0.5 - x * this.view.bars / (this.W - this.axW);
    this.clampView();
    if (this.view.start < 25 && !this.loadingOlder && this.data.length) TM.data.loadOlder(this);
    this.invalidate(); this._legend();
  }
  _dbl(e) {
    const { x, y } = this._pos(e);
    if (x > this.W - this.axW) { this.yManual = null; }
    else if (y > this.plotH) { this.fitAll(); return; }
    else { this.defaultView(); return; }
    this.invalidate();
  }

  /* ---------- scheduling ---------- */
  invalidate() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; if (this._rafTo) { clearTimeout(this._rafTo); this._rafTo = 0; } this.render(); });
    /* rAF can silently stop firing after a mobile background/resume (WebKit
       bug class): the pending callback is dropped, _raf stays set forever and
       every future invalidate() early-returns — the chart freezes until a
       manual reload while sockets and timers keep running. A wall-clock
       fallback re-arms rendering when the frame never lands within 400ms. */
    if (!this._rafTo) this._rafTo = setTimeout(() => { this._rafTo = 0; if (this._raf) { this._raf = 0; this.render(); } }, 400);
  }

  /* ---------- helpers for consumers ---------- */
  lastClose() { const d = this.data; return d.length ? d[d.length - 1].c : null; }
  findVisibleSignals() { return this.signals; }
  _updateBadge() {
    const b = this.lgMain.querySelector('.lg-src') || TM.el('span', { class: 'lg-src' });
    if (!b.parentElement) this.lgMain.appendChild(b);
    const meta = this.meta;
    if (this.mode === 'live') { b.textContent = 'LIVE · BINANCE'; b.className = 'lg-src b-live'; }
    else { b.textContent = TM.t('demo_data_note'); b.className = 'lg-src b-demo'; }
  }
  removeIndicator(instId) {
    const i = this.indicators.findIndex(x => x.id === instId);
    if (i >= 0) { this.indicators.splice(i, 1); this._indCache.delete(instId); this.recomputeAll(); this.invalidate(); }
  }
  loadDrawings() {
    const key = 'draw.' + this.symbol + '.' + this.tf;
    this.drawings = TM.store.get(key, []);
    this._drawKey = key;
  }
  saveDrawings() { TM.store.set(this._drawKey, this.drawings.filter(d => !d.ephemeral)); }
}

TM.ChartPanel = ChartPanel;
