/* ============================================================
   TRADEMASTER PRO — signals.js
   BUY/SELL signal engine: multi-factor confluence scoring on
   closed candles (no look-ahead), dedupe, SL/TP1-3, explanations.
   ============================================================ */
TM.signals = {
  sens: TM.store.get('sigSens', 'med'),
  TH: { low: { sb: 32, b: 14, s: -14, ss: -32 }, med: { sb: 42, b: 20, s: -20, ss: -42 }, high: { sb: 52, b: 30, s: -30, ss: -52 } },
  setSens(s) { TM.signals.sens = s; TM.store.set('sigSens', s); },
  MIN_GAP: 5,

  /* Every value at index i below is built from bars 0..i only, so a past
     signal is identical to what was visible when that bar closed. */
  _tfMs(panel) { return panel.tfMs || TM.TF_MS[panel.tf]; },
  _key(panel) { const d = panel.data, k = d[d.length - 1]; return [panel.rev, panel.tf, d.length, d[0].t, k.h, k.l, k.c, k.v].join('|'); },

  _htfCache(panel) {
    const key = this._key(panel);
    if (panel._htf && panel._htfKey === key) return panel._htf;
    const f = 4, d = panel.data, tf = this._tfMs(panel);
    const d4 = TM.aggregate(d, f, tf);
    const closes = d4.map(k => k.c);
    const e21 = ema(closes, 21), e50 = ema(closes, 50);
    /* last higher-timeframe candle already CLOSED at the close of bar i */
    const at = new Array(d.length);
    let j = -1;
    for (let i = 0; i < d.length; i++) {
      while (j + 1 < d4.length && d4[j + 1].t + f * tf <= d[i].t + tf) j++;
      at[i] = j;
    }
    panel._htf = { d4, e21, e50, at };
    panel._htfKey = key;
    return panel._htf;
  },

  _ctx(panel) {
    const key = this._key(panel);
    if (panel._ctxC && panel._ctxKey === key) return panel._ctxC;
    const d = panel.data, atr = this._pre(panel).atr, tf = this._tfMs(panel);
    const isPivot = (i, n, hi) => {
      for (let j = i - n; j <= i + n; j++) {
        if (j !== i && (hi ? d[j].h >= d[i].h : d[j].l <= d[i].l)) return false;
      }
      return true;
    };
    const out = new Array(d.length);
    let trend = 0, lastSH = null, lastSL = null, ev = null, obs = [], fvgs = [], majors = [], watch = [], sweep = null, srs = [];
    for (let i = 0; i < d.length; i++) {
      const k = d[i], a = atr[i] || (k.h - k.l) || 1;
      /* structure: a 3/3 pivot is known 3 bars later */
      const m = i - 3;
      if (m >= 3) {
        if (isPivot(m, 3, true)) lastSH = { i: m, p: d[m].h };
        if (isPivot(m, 3, false)) lastSL = { i: m, p: d[m].l };
      }
      /* mitigation / fill using the current bar */
      obs = obs.filter(z => z.dir === 1 ? k.c >= z.bot : k.c <= z.top);
      fvgs = fvgs.filter(g => g.dir === 1 ? k.l > g.bot : k.h < g.top);
      const brk = [];
      if (lastSH && k.c > lastSH.p) { brk.push({ i, dir: 1, kind: trend === -1 ? 'CHoCH' : 'BOS' }); trend = 1; lastSH = null; }
      if (lastSL && k.c < lastSL.p) { brk.push({ i, dir: -1, kind: trend === 1 ? 'CHoCH' : 'BOS' }); trend = -1; lastSL = null; }
      for (const e of brk) {
        ev = e;
        for (let j = i - 1; j >= Math.max(0, i - 12); j--) {
          if (e.dir === 1 ? d[j].c < d[j].o : d[j].c > d[j].o) { obs.push({ dir: e.dir, top: d[j].h, bot: d[j].l }); break; }
        }
      }
      obs = obs.slice(-10);
      if (i >= 2) {
        if (k.l - d[i - 2].h > a * 0.12) fvgs.push({ dir: 1, top: k.l, bot: d[i - 2].h });
        else if (d[i - 2].l - k.h > a * 0.12) fvgs.push({ dir: -1, top: d[i - 2].l, bot: k.h });
        fvgs = fvgs.slice(-40);
      }
      /* major 5/5 pivots, known 5 bars later: liquidity sweeps + S/R */
      const M = i - 5;
      let changed = false;
      if (M >= 5) {
        if (isPivot(M, 5, true)) { const pv = { i: M, p: d[M].h, type: 'H' }; majors.push(pv); watch.push(pv); changed = true; }
        if (isPivot(M, 5, false)) { const pv = { i: M, p: d[M].l, type: 'L' }; majors.push(pv); watch.push(pv); changed = true; }
      }
      watch = watch.filter(pv => {
        if (i >= pv.i + 40) return false;
        const hit = pv.type === 'H' ? (k.h > pv.p && k.c < pv.p) : (k.l < pv.p && k.c > pv.p);
        if (hit) sweep = { t: k.t, dir: pv.type === 'H' ? 1 : -1 };
        return !hit;
      });
      if (changed) {
        majors = majors.slice(-40);
        const cl = [];
        for (const pv of majors) {
          const c = cl.find(x => Math.abs(x.p - pv.p) < 0.3 * a);
          if (c) { c.n++; c.p = (c.p * (c.n - 1) + pv.p) / c.n; }
          else cl.push({ p: pv.p, n: 1 });
        }
        srs = cl.filter(c => c.n >= 2).slice(-6);
      }
      out[i] = { ev, obs, fvgs, srs, sweep: sweep && sweep.t >= k.t - 6 * tf ? sweep : null };
    }
    panel._ctxC = out; panel._ctxKey = key;
    return out;
  },

  _pre(panel) {
    const key = this._key(panel);
    if (panel._sigPre && panel._sigPreKey === key) return panel._sigPre;
    const d = panel.data;
    const closes = d.map(k => k.c);
    const volS = sma(d.map(k => k.v), 20);
    const pre = {
      e9: ema(closes, 9), e21: ema(closes, 21), e50: ema(closes, 50),
      rsi: rsi(closes, 14),
      macdH: macdCalc(closes, 12, 26, 9).hist,
      adx: adxCalc(d, 14),
      volS, atr: atrArr(d, 14)
    };
    panel._sigPre = pre; panel._sigPreKey = key;
    return pre;
  },

  scoreAt(panel, i) {
    const d = panel.data, p = this._pre(panel), cx = this._ctx(panel)[i];
    const k = d[i], c = k.c;
    const factors = [];
    let s = 0;
    const add = (w, txt) => { s += w; if (txt) factors.push({ w, txt }); };
    /* 1 EMA alignment (18) */
    if (p.e21[i] != null && p.e50[i] != null) {
      let f1 = 0;
      if (c > p.e21[i]) f1 += 6; else f1 -= 6;
      if (p.e21[i] > p.e50[i]) f1 += 6; else f1 -= 6;
      if (c > p.e50[i]) f1 += 6; else f1 -= 6;
      add(f1, 'EMA alignment ' + (f1 > 0 ? 'bullish' : 'bearish') + ' (' + (f1 > 0 ? '+' : '') + f1 + ')');
    }
    /* 2 MACD (14) */
    const h = p.macdH[i], hp = p.macdH[i - 1];
    if (h != null && hp != null) {
      let f2 = h > 0 ? (h >= hp ? 14 : 7) : (h <= hp ? -14 : -7);
      add(f2, 'MACD ' + (h > 0 ? 'bullish' : 'bearish') + (h >= hp ? ' & expanding' : ' & fading') + ' (' + (f2 > 0 ? '+' : '') + f2 + ')');
    }
    /* 3 RSI (14) */
    const r = p.rsi[i];
    if (r != null) {
      let f3 = TM.clamp((r - 50) * 0.8, -14, 14);
      if (r > 78) f3 = 4;
      if (r < 22) f3 = -4;
      add(f3, 'RSI ' + r.toFixed(1) + ' ' + (r > 70 ? '(overbought — reduced)' : r < 30 ? '(oversold — reduced)' : r > 55 ? 'bullish momentum' : r < 45 ? 'bearish momentum' : 'neutral') + ' (' + (f3 >= 0 ? '+' : '') + f3.toFixed(0) + ')');
    }
    /* 4 ADX (10) */
    const a = p.adx.adx[i], pdi = p.adx.pdi[i], ndi = p.adx.ndi[i];
    if (a != null && pdi != null) {
      const strength = a >= 25 ? 1 : (a >= 18 ? 0.5 : 0);
      const f4 = strength * (pdi > ndi ? 10 : -10);
      add(f4, 'ADX ' + a.toFixed(0) + ' ' + (strength === 0 ? '(no trend — 0)' : strength < 1 ? '(building trend)' : '(strong trend)') + ' (' + (f4 > 0 ? '+' : '') + f4.toFixed(0) + ')');
    }
    /* 5 Market structure (16) */
    if (cx.ev) {
      const ev = cx.ev, f5 = ev.dir * (ev.kind === 'BOS' ? 16 : 14);
      add(f5, 'Structure: ' + ev.kind + ' ' + (ev.dir === 1 ? 'bullish' : 'bearish') + ' (' + (f5 > 0 ? '+' : '') + f5 + ')');
    }
    /* 6 Volume confirmation (8) */
    const vs = p.volS[i];
    if (vs) {
      const ratio = k.v / vs;
      let f6 = ratio > 1.4 ? 8 : (ratio > 1.05 ? 4 : 0);
      f6 *= (k.c >= k.o ? 1 : -1);
      if (f6) add(f6, 'Volume ' + ratio.toFixed(1) + '× avg ' + (f6 > 0 ? 'confirming buyers' : 'confirming sellers') + ' (' + (f6 > 0 ? '+' : '') + f6 + ')');
    }
    /* 7 S/R proximity (10) */
    if (cx.srs.length) {
      const atrV = p.atr[i] || 1;
      let near = null;
      for (const sr of cx.srs) if (Math.abs(c - sr.p) < atrV * 0.4) { if (!near || Math.abs(c - sr.p) < Math.abs(c - near.p)) near = sr; }
      if (near) {
        const isSupport = c > near.p;
        const f7 = (isSupport ? 1 : -1) * 10;
        add(f7, 'At ' + (isSupport ? 'support' : 'resistance') + ' cluster ×' + near.n + ' (' + (f7 > 0 ? '+' : '') + f7 + ')');
      }
    }
    /* 8 Order block / FVG confluence (8) */
    {
      const atrV = p.atr[i] || 1;
      const ob = cx.obs.filter(z => c >= z.bot - atrV * 0.1 && c <= z.top + atrV * 0.1).slice(-1)[0];
      if (ob) add(ob.dir * 8, 'Price inside active ' + (ob.dir === 1 ? 'bullish' : 'bearish') + ' order block (' + (ob.dir > 0 ? '+' : '') + 8 + ')');
      else {
        const fg = cx.fvgs.filter(g => c >= g.bot && c <= g.top).slice(-1)[0];
        if (fg) add(fg.dir * 5, 'Price inside ' + (fg.dir === 1 ? 'bullish' : 'bearish') + ' FVG (' + (fg.dir > 0 ? '+' : '') + 5 + ')');
      }
    }
    /* 10 Liquidity sweep confluence (6) */
    if (cx.sweep) {
      const sw = cx.sweep;
      add(sw.dir === -1 ? 6 : -6, 'Liquidity sweep of ' + (sw.dir === -1 ? 'lows (bullish reclaim)' : 'highs (bearish rejection)') + ' ' + (sw.dir === -1 ? '(+6)' : '(-6)'));
    }
    /* 9 Higher timeframe confirmation (12) */
    const htf = this._htfCache(panel);
    {
      const hi = htf.at[i];
      if (hi >= 0 && htf.e21[hi] != null && htf.e50[hi] != null) {
        const bull = htf.e21[hi] > htf.e50[hi] && htf.d4[hi].c > htf.e21[hi];
        const bear = htf.e21[hi] < htf.e50[hi] && htf.d4[hi].c < htf.e21[hi];
        add(bull ? 12 : bear ? -12 : 0, 'HTF (4×) ' + (bull ? 'bullish' : bear ? 'bearish' : 'mixed') + ' (' + (bull ? '+12' : bear ? '-12' : '0') + ')');
      }
    }
    const score = Math.round(s * (100 / 116));
    return { score, factors };
  },

  _mkSignal(panel, i, sc, confirmed) {
    const d = panel.data, k = d[i];
    const atrV = (this._pre(panel).atr[i]) || (k.h - k.l) || k.c * 0.01;
    const dir = sc.score > 0 ? 1 : -1;
    const sl = dir === 1 ? Math.min(k.l, k.c - 1.2 * atrV) : Math.max(k.h, k.c + 1.2 * atrV);
    const R = Math.abs(k.c - sl) || atrV;
    const th = this.TH[this.sens];
    const label = sc.score >= th.sb ? 'sig_strong_buy' : sc.score >= th.b ? 'sig_buy' : sc.score <= th.ss ? 'sig_strong_sell' : 'sig_sell';
    return {
      id: TM.uid(), t: k.t, i, sym: panel.symbol, tf: panel.tf, dir, score: sc.score, strength: label,
      price: k.c, sl: +sl.toFixed(panel.meta.digits),
      tp1: +(k.c + dir * R).toFixed(panel.meta.digits), tp2: +(k.c + dir * 2 * R).toFixed(panel.meta.digits), tp3: +(k.c + dir * 3 * R).toFixed(panel.meta.digits),
      rr: 2.0, atr: atrV, confirmed, factors: sc.factors,
      invalidation: dir === 1 ? 'Close below ' + TM.fmt.price(sl, panel.meta.digits) + ' or opposite CHoCH'
        : 'Close above ' + TM.fmt.price(sl, panel.meta.digits) + ' or opposite CHoCH'
    };
  },

  computePanel(panel, confirmedPhase) {
    if (!panel.data || panel.data.length < 60 || PRICE_TYPES.includes(panel.type)) { panel.signals = []; panel.liveSignal = null; return; }
    const th = this.TH[this.sens];
    if (confirmedPhase) {
      const out = [];
      let lastDir = 0, lastI = -999;
      const start = Math.max(30, panel.data.length - 900);
      for (let i = start; i < panel.data.length - 1; i++) {
        const sc = this.scoreAt(panel, i);
        const dir = sc.score >= th.b ? 1 : sc.score <= th.s ? -1 : 0;
        if (dir === 0) continue;
        if (dir === lastDir && i - lastI < this.MIN_GAP) continue;
        out.push(this._mkSignal(panel, i, sc, true));
        lastDir = dir; lastI = i;
      }
      panel.signals = out.slice(-120);
    }
    /* live (provisional) on the forming bar */
    const last = panel.data.length - 1;
    const sc = this.scoreAt(panel, last);
    const dir = sc.score >= th.b ? 1 : sc.score <= th.s ? -1 : 0;
    const prevLive = panel.liveSignal;
    if (dir === 0) panel.liveSignal = null;
    else if (!prevLive || prevLive.dir !== dir || panel.data[last].t !== prevLive.t) {
      const sig = this._mkSignal(panel, last, sc, false);
      const lastConf = panel.signals[panel.signals.length - 1];
      if (!(lastConf && lastConf.dir === sig.dir && lastConf.t === sig.t)) panel.liveSignal = sig;
    } else {
      prevLive.score = sc.score; prevLive.factors = sc.factors;
    }
    if (!panel.silent) TM.bus.emit('signals', panel);
  },

  all(panel) { return panel.liveSignal ? panel.signals.concat([panel.liveSignal]) : panel.signals.slice(); }
};
