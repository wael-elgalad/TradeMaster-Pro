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

  _htfCache(panel) {
    if (panel._htf && panel._htfRev === panel.rev) return panel._htf;
    const f = 4;
    const d4 = TM.aggregate(panel.data, f);
    const closes = d4.map(k => k.c);
    const e21 = ema(closes, 21), e50 = ema(closes, 50);
    panel._htf = { d4, e21, e50, f };
    panel._htfRev = panel.rev;
    return panel._htf;
  },

  _pre(panel) {
    if (panel._sigPre && panel._sigPreRev === panel.rev) return panel._sigPre;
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
    panel._sigPre = pre; panel._sigPreRev = panel.rev;
    return pre;
  },

  scoreAt(panel, i) {
    const d = panel.data, p = this._pre(panel), smc = panel.smc;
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
    if (smc) {
      const ev = smc.events.filter(e => e.i <= i).slice(-1)[0];
      if (ev) {
        const f5 = ev.dir * (ev.kind === 'BOS' ? 16 : 14);
        add(f5, 'Structure: ' + ev.kind + ' ' + (ev.dir === 1 ? 'bullish' : 'bearish') + ' (' + (f5 > 0 ? '+' : '') + f5 + ')');
      }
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
    if (smc && smc.srs.length) {
      const atrV = p.atr[i] || 1;
      let near = null;
      for (const sr of smc.srs) if (Math.abs(c - sr.p) < atrV * 0.4) { if (!near || Math.abs(c - sr.p) < Math.abs(c - near.p)) near = sr; }
      if (near) {
        const isSupport = c > near.p;
        const f7 = (isSupport ? 1 : -1) * 10;
        add(f7, 'At ' + (isSupport ? 'support' : 'resistance') + ' cluster ×' + near.n + ' (' + (f7 > 0 ? '+' : '') + f7 + ')');
      }
    }
    /* 8 Order block / FVG confluence (8) */
    if (smc) {
      const atrV = p.atr[i] || 1;
      const ob = smc.obs.filter(z => !z.mitigated && c >= z.bot - atrV * 0.1 && c <= z.top + atrV * 0.1).slice(-1)[0];
      if (ob) add(ob.dir * 8, 'Price inside active ' + (ob.dir === 1 ? 'bullish' : 'bearish') + ' order block (' + (ob.dir > 0 ? '+' : '') + 8 + ')');
      else {
        const fg = smc.fvgs.filter(g => c >= g.bot && c <= g.top).slice(-1)[0];
        if (fg) add(fg.dir * 5, 'Price inside ' + (fg.dir === 1 ? 'bullish' : 'bearish') + ' FVG (' + (fg.dir > 0 ? '+' : '') + 5 + ')');
      }
    }
    /* 10 Liquidity sweep confluence (6) */
    if (smc && smc.sweeps.length) {
      const winT = k.t - 6 * panel.tfMs;
      const sw = smc.sweeps.filter(s2 => s2.t >= winT && s2.t <= k.t).slice(-1)[0];
      if (sw) add(sw.dir === -1 ? 6 : -6, 'Liquidity sweep of ' + (sw.dir === -1 ? 'lows (bullish reclaim)' : 'highs (bearish rejection)') + ' ' + (sw.dir === -1 ? '(+6)' : '(-6)'));
    }
    /* 9 Higher timeframe confirmation (12) */
    const htf = this._htfCache(panel);
    if (htf.d4.length > 51) {
      const hi = Math.min(Math.floor(i / htf.f), htf.d4.length - 1);
      if (htf.e21[hi] != null && htf.e50[hi] != null) {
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
    TM.bus.emit('signals', panel);
  },

  all(panel) { return panel.liveSignal ? panel.signals.concat([panel.liveSignal]) : panel.signals.slice(); }
};
