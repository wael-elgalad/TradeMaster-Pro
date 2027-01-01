/* ============================================================
   TRADEMASTER PRO — signals.js
   BUY/SELL signal engine: multi-factor confluence scoring on
   closed candles (no look-ahead), dedupe, SL/TP1-3, explanations.
   ============================================================ */
TM.signals = {
  sens: TM.store.get('sigSens', 'med'),
  TH: { low: { sb: 32, b: 14, s: -14, ss: -32 }, med: { sb: 42, b: 20, s: -20, ss: -42 }, high: { sb: 52, b: 30, s: -30, ss: -52 } },
  /* per-timeframe threshold tuning: low timeframes are noisier, so the bar is
     higher there. Multiplies the sensitivity thresholds; tf keys not listed → 1. */
  TH_TUNE: { '1m': 1.35, '3m': 1.3, '5m': 1.25, '15m': 1.15, '30m': 1.08, '45m': 1.05, '1h': 1, '2h': 1, '4h': 1, '1d': 1, '1w': 1, '1M': 1 },
  thFor(tf) {
    const t = this.TH[this.sens], m = (this.TH_TUNE && this.TH_TUNE[tf]) || 1;
    return { sb: Math.round(t.sb * m), b: Math.round(t.b * m), s: Math.round(t.s * m), ss: Math.round(t.ss * m) };
  },
  setSens(s) { TM.signals.sens = s; TM.store.set('sigSens', s); },
  MIN_GAP: 12,   /* min candles between same-direction signals (was 5 — overtrading) */
  ADX_MIN: 20,   /* quality gate: no signal unless ADX shows a real trend */

  /* Every value at index i below is built from bars 0..i only, so a past
     signal is identical to what was visible when that bar closed.

     Performance: the three pipeline stages (_pre/_ctx/_htf) are computed over
     CLOSED bars only and cached under the closed-bar identity, while the
     forming bar contributes just its own cheap values on every tick batch —
     a 6000-candle panel no longer rebuilds the whole pipeline ~every 900 ms
     while ticks stream (historical values stay byte-identical). */
  _tfMs(panel) { return panel.tfMs || TM.TF_MS[panel.tf]; },
  _histKey(panel) {
    const d = panel.data;
    return [panel._dataId || 0, panel.tf, d.length - 1, d[0].t, d[d.length - 2].t].join('|');
  },

  _htfCache(panel) {
    const key = this._histKey(panel);
    if (panel._htf && panel._htfKey === key) return this._htfLive(panel);
    const f = 4, d = panel.data, tf = this._tfMs(panel);
    const d4 = TM.aggregate(d.slice(0, d.length - 1), f, tf);
    const closes = d4.map(k => k.c);
    const e21 = ema(closes, 21), e50 = ema(closes, 50);
    /* last higher-timeframe candle already CLOSED at the close of bar i */
    const at = new Array(d.length);
    let j = -1;
    for (let i = 0; i < d.length - 1; i++) {
      while (j + 1 < d4.length && d4[j + 1].t + f * tf <= d[i].t + tf) j++;
      at[i] = j;
    }
    panel._htf = { d4, e21, e50, at };
    panel._htfKey = key;
    return this._htfLive(panel);
  },

  /* forming bar only: merge its epoch bucket exactly (factor 4) and extend
     the HTF EMA arrays incrementally — no history rebuild on ticks */
  _htfLive(panel) {
    const f = 4, d = panel.data, tf = this._tfMs(panel);
    const h = panel._htf, step = f * tf, n = d.length;
    const bt = Math.floor(d[n - 1].t / step) * step;
    let a = n - 1;
    while (a > 0 && Math.floor(d[a - 1].t / step) * step === bt) a--;
    const bk = { t: bt, o: d[a].o, h: d[a].h, l: d[a].l, c: d[a].c, v: d[a].v };
    for (let i = a + 1; i < n; i++) { const k = d[i]; bk.h = Math.max(bk.h, k.h); bk.l = Math.min(bk.l, k.l); bk.c = k.c; bk.v += k.v; }
    const m = h.d4.length, mi = h.d4[m - 1] && h.d4[m - 1].t === bt ? m - 1 : m;
    if (mi === m) { h.d4.push(bk); }
    else { h.d4[mi] = bk; }
    /* EMA seeding needs the SMA of the first n closes — recompute fully in the
       warmup zone, extend incrementally (exact same recursion) afterwards */
    if (mi === 0 || h.e21[mi - 1] == null) {
      const closes = h.d4.map(k => k.c);
      h.e21 = ema(closes, 21); h.e50 = ema(closes, 50);
    } else {
      h.e21[mi] = bk.c * (2 / 21) + h.e21[mi - 1] * (1 - 2 / 21);
      h.e50[mi] = bk.c * (2 / 50) + h.e50[mi - 1] * (1 - 2 / 50);
    }
    h.at[n - 1] = mi;
    return h;
  },

  _ctx(panel) {
    const key = this._histKey(panel);
    if (panel._ctxC && panel._ctxKey === key) return this._ctxLive(panel);
    const d = panel.data, atr = this._pre(panel).atr, tf = this._tfMs(panel);
    const st = { trend: 0, lastSH: null, lastSL: null, ev: null, obs: [], fvgs: [], majors: [], watch: [], sweep: null, srs: [] };
    const out = new Array(d.length);
    for (let i = 0; i < d.length - 1; i++) out[i] = this._ctxStep(d, i, st, atr, tf);
    panel._ctxC = out; panel._ctxKey = key; panel._ctxSt = st;
    return this._ctxLive(panel);
  },

  /* recompute just the forming bar from a clone of the closed-bar state, so
     the cached state is never polluted by provisional values */
  _ctxLive(panel) {
    const d = panel.data, st = panel._ctxSt, n = d.length;
    const cl = { trend: st.trend, lastSH: st.lastSH, lastSL: st.lastSL, ev: st.ev, obs: st.obs.slice(), fvgs: st.fvgs.slice(), majors: st.majors.slice(), watch: st.watch.slice(), sweep: st.sweep, srs: st.srs.slice() };
    panel._ctxC[n - 1] = this._ctxStep(d, n - 1, cl, this._pre(panel).atr, this._tfMs(panel));
    return panel._ctxC;
  },

  _ctxStep(d, i, st, atr, tf) {
    const isPivot = (i, n, hi) => {
      for (let j = i - n; j <= i + n; j++) {
        if (j !== i && (hi ? d[j].h >= d[i].h : d[j].l <= d[i].l)) return false;
      }
      return true;
    };
    const k = d[i], a = atr[i] || (k.h - k.l) || 1;
    /* structure: a 3/3 pivot is known 3 bars later */
    const m = i - 3;
    if (m >= 3) {
      if (isPivot(m, 3, true)) st.lastSH = { i: m, p: d[m].h };
      if (isPivot(m, 3, false)) st.lastSL = { i: m, p: d[m].l };
    }
    /* mitigation / fill using the current bar */
    st.obs = st.obs.filter(z => z.dir === 1 ? k.c >= z.bot : k.c <= z.top);
    st.fvgs = st.fvgs.filter(g => g.dir === 1 ? k.l > g.bot : k.h < g.top);
    const brk = [];
    if (st.lastSH && k.c > st.lastSH.p) { brk.push({ i, dir: 1, kind: st.trend === -1 ? 'CHoCH' : 'BOS' }); st.trend = 1; st.lastSH = null; }
    if (st.lastSL && k.c < st.lastSL.p) { brk.push({ i, dir: -1, kind: st.trend === 1 ? 'CHoCH' : 'BOS' }); st.trend = -1; st.lastSL = null; }
    for (const e of brk) {
      st.ev = e;
      for (let j = i - 1; j >= Math.max(0, i - 12); j--) {
        if (e.dir === 1 ? d[j].c < d[j].o : d[j].c > d[j].o) { st.obs.push({ dir: e.dir, top: d[j].h, bot: d[j].l }); break; }
      }
    }
    st.obs = st.obs.slice(-10);
    if (i >= 2) {
      if (k.l - d[i - 2].h > a * 0.12) st.fvgs.push({ dir: 1, top: k.l, bot: d[i - 2].h });
      else if (d[i - 2].l - k.h > a * 0.12) st.fvgs.push({ dir: -1, top: d[i - 2].l, bot: k.h });
      st.fvgs = st.fvgs.slice(-40);
    }
    /* major 5/5 pivots, known 5 bars later: liquidity sweeps + S/R */
    const M = i - 5;
    let changed = false;
    if (M >= 5) {
      if (isPivot(M, 5, true)) { const pv = { i: M, p: d[M].h, type: 'H' }; st.majors.push(pv); st.watch.push(pv); changed = true; }
      if (isPivot(M, 5, false)) { const pv = { i: M, p: d[M].l, type: 'L' }; st.majors.push(pv); st.watch.push(pv); changed = true; }
    }
    st.watch = st.watch.filter(pv => {
      if (i >= pv.i + 40) return false;
      const hit = pv.type === 'H' ? (k.h > pv.p && k.c < pv.p) : (k.l < pv.p && k.c > pv.p);
      if (hit) st.sweep = { t: k.t, dir: pv.type === 'H' ? 1 : -1 };
      return !hit;
    });
    if (changed) {
      st.majors = st.majors.slice(-40);
      const clusters = [];
      for (const pv of st.majors) {
        const c = clusters.find(x => Math.abs(x.p - pv.p) < 0.3 * a);
        if (c) { c.n++; c.p = (c.p * (c.n - 1) + pv.p) / c.n; }
        else clusters.push({ p: pv.p, n: 1 });
      }
      st.srs = clusters.filter(c => c.n >= 2).slice(-6);
    }
    return { ev: st.ev, obs: st.obs, fvgs: st.fvgs, srs: st.srs, sweep: st.sweep && st.sweep.t >= k.t - 6 * tf ? st.sweep : null };
  },

  _pre(panel) {
    const key = this._histKey(panel);
    if (panel._sigPre && panel._sigPreKey === key) return this._preLive(panel);
    const d = panel.data;
    const cl = d.slice(0, d.length - 1);   /* closed bars only */
    const closes = cl.map(k => k.c);
    const pre = {
      e9: ema(closes, 9), e21: ema(closes, 21), e50: ema(closes, 50),
      rsi: rsi(closes, 14),
      macdH: macdCalc(closes, 12, 26, 9).hist,
      adx: adxCalc(cl, 14),
      volS: sma(cl.map(k => k.v), 20), atr: atrArr(cl, 14)
    };
    panel._sigPre = pre; panel._sigPreKey = key;
    return this._preLive(panel);
  },

  /* forming bar only: causal indicators over a short tail (320 bars cover the
     warm-up of every period used here, so values are converged) — the
     historical arrays above are never rebuilt while ticks stream */
  _preLive(panel) {
    const d = panel.data, pre = panel._sigPre, n = d.length, last = n - 1;
    const s = d.slice(Math.max(0, last - 320));
    const closes = s.map(k => k.c);
    const z = s.length - 1;
    pre.e9[last] = ema(closes, 9)[z];
    pre.e21[last] = ema(closes, 21)[z];
    pre.e50[last] = ema(closes, 50)[z];
    pre.rsi[last] = rsi(closes, 14)[z];
    pre.macdH[last] = macdCalc(closes, 12, 26, 9).hist[z];
    const ax = adxCalc(s, 14);
    pre.adx.adx[last] = ax.adx[z]; pre.adx.pdi[last] = ax.pdi[z]; pre.adx.ndi[last] = ax.ndi[z];
    pre.volS[last] = sma(s.map(k => k.v), 20)[z];
    pre.atr[last] = atrArr(s, 14)[z];
    return pre;
  },

  /* direction of the higher timeframe (4× aggregation): +1 bullish, −1 bearish, 0 mixed */
  htfDirOf(panel, i) {
    const htf = this._htfCache(panel), hi = htf.at[i];
    if (!(hi >= 0) || htf.e21[hi] == null || htf.e50[hi] == null) return 0;
    if (htf.e21[hi] > htf.e50[hi] && htf.d4[hi].c > htf.e21[hi]) return 1;
    if (htf.e21[hi] < htf.e50[hi] && htf.d4[hi].c < htf.e21[hi]) return -1;
    return 0;
  },

  /* Quality gates. A signal must have at least one CORE factor on its side —
     a structure break (BOS/CHoCH) in the same direction OR a higher timeframe
     that agrees; a bare score sum is not enough and lets chop through.
     When the higher timeframe is AGAINST the trade the signal is downgraded to
     watch-only (shown, pushed with a note, never auto-executed).
     There must also be room to run: the nearest OPPOSING S/R cluster has to be
     ≥ GATE_RR × R away, otherwise the first target has no space to fill. */
  GATE_RR: 1.5,
  gate(panel, i, dir) {
    const cx = this._ctx(panel)[i] || {};
    const htf = this.htfDirOf(panel, i), structDir = cx.ev ? cx.ev.dir : 0;
    if (htf !== dir && structDir !== dir) return { ok: false, why: 'no core confluence (structure & HTF both missing)' };
    const d = panel.data, k = d[i];
    const atrV = this._pre(panel).atr[i] || (k.h - k.l) || 1;
    const sl = dir === 1 ? Math.min(k.l, k.c - 1.2 * atrV) : Math.max(k.h, k.c + 1.2 * atrV);
    const R = Math.abs(k.c - sl) || atrV;
    if (cx.srs && cx.srs.length) {
      let near = Infinity;
      for (const sr of cx.srs) {
        const dist = dir === 1 ? sr.p - k.c : k.c - sr.p;
        if (dist > 0 && dist < near) near = dist;
      }
      if (near < R * this.GATE_RR) return { ok: false, why: 'no room to target: opposing S/R at ' + (near / R).toFixed(2) + 'R < ' + this.GATE_RR + 'R' };
    }
    return { ok: true, watchOnly: htf === -dir };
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

  _mkSignal(panel, i, sc, confirmed, watchOnly) {
    const d = panel.data, k = d[i];
    const atrV = (this._pre(panel).atr[i]) || (k.h - k.l) || k.c * 0.01;
    const dir = sc.score > 0 ? 1 : -1;
    const sl = dir === 1 ? Math.min(k.l, k.c - 1.2 * atrV) : Math.max(k.h, k.c + 1.2 * atrV);
    const R = Math.abs(k.c - sl) || atrV;
    const th = this.thFor(panel.tf);
    const label = sc.score >= th.sb ? 'sig_strong_buy' : sc.score >= th.b ? 'sig_buy' : sc.score <= th.ss ? 'sig_strong_sell' : 'sig_sell';
    return {
      id: TM.uid(), t: k.t, i, sym: panel.symbol, tf: panel.tf, dir, score: sc.score, strength: label,
      price: k.c, sl: +sl.toFixed(panel.meta.digits),
      tp1: +(k.c + dir * R).toFixed(panel.meta.digits), tp2: +(k.c + dir * 2 * R).toFixed(panel.meta.digits), tp3: +(k.c + dir * 3 * R).toFixed(panel.meta.digits),
      rr: 2.0, atr: atrV, confirmed, watchOnly: !!watchOnly, factors: sc.factors,
      invalidation: dir === 1 ? 'Close below ' + TM.fmt.price(sl, panel.meta.digits) + ' or opposite CHoCH'
        : 'Close above ' + TM.fmt.price(sl, panel.meta.digits) + ' or opposite CHoCH'
    };
  },

  computePanel(panel, confirmedPhase) {
    if (!panel.data || panel.data.length < 60 || PRICE_TYPES.includes(panel.type)) { panel.signals = []; panel.liveSignal = null; return; }
    const th = this.thFor(panel.tf);
    if (confirmedPhase) {
      const out = [];
      let lastDir = 0, lastI = -999;
      const start = Math.max(30, panel.data.length - 900);
      for (let i = start; i < panel.data.length - 1; i++) {
        const adxV = this._pre(panel).adx.adx[i];
        if (!(adxV >= this.ADX_MIN)) continue;             /* ADX gate: no trend → no signal */
        const sc = this.scoreAt(panel, i);
        const dir = sc.score >= th.b ? 1 : sc.score <= th.s ? -1 : 0;
        if (dir === 0) continue;
        if (dir === lastDir && i - lastI < this.MIN_GAP) continue;
        const g = this.gate(panel, i, dir);
        if (!g.ok) continue;
        out.push(this._mkSignal(panel, i, sc, true, g.watchOnly));
        lastDir = dir; lastI = i;
      }
      panel.signals = out.slice(-120);
    }
    /* live (provisional) on the forming bar */
    const last = panel.data.length - 1;
    const adxV = this._pre(panel).adx.adx[last];
    const sc = this.scoreAt(panel, last);
    const dir = adxV >= this.ADX_MIN ? (sc.score >= th.b ? 1 : sc.score <= th.s ? -1 : 0) : 0;
    const prevLive = panel.liveSignal;
    const g = dir === 0 ? null : this.gate(panel, last, dir);
    if (dir === 0 || !(g && g.ok)) panel.liveSignal = null;
    else if (!prevLive || prevLive.dir !== dir || panel.data[last].t !== prevLive.t) {
      const sig = this._mkSignal(panel, last, sc, false, g.watchOnly);
      const lastConf = panel.signals[panel.signals.length - 1];
      if (!(lastConf && lastConf.dir === sig.dir && lastConf.t === sig.t)) panel.liveSignal = sig;
    } else {
      prevLive.score = sc.score; prevLive.factors = sc.factors; prevLive.watchOnly = g.watchOnly;
    }
    if (!panel.silent) TM.bus.emit('signals', panel);
  },

  all(panel) { return panel.liveSignal ? panel.signals.concat([panel.liveSignal]) : panel.signals.slice(); }
};
