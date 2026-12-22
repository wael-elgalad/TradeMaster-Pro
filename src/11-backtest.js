/* ============================================================
   TRADEMASTER PRO — backtest.js
   Strategy tester: historical simulation (no look-ahead: signals
   fill at NEXT bar open), commission, slippage, partial TPs,
   trailing stop, leverage, full metrics + CSV export.
   ============================================================ */
TM.bt = {
  BUILTIN: {
    emaCross: { name: 'EMA Cross', params: [['fast', 21], ['slow', 50]], plan(c, p) {
      const cl = c.map(k => k.c), ef = ema(cl, p.fast), es = ema(cl, p.slow), cmds = [];
      for (let i = 1; i < c.length; i++) {
        if (ef[i] == null || es[i] == null || ef[i - 1] == null || es[i - 1] == null) continue;
        if (ef[i] > es[i] && ef[i - 1] <= es[i - 1]) cmds.push({ i, action: 'entry', id: 'L', dir: 'long' });
        if (ef[i] < es[i] && ef[i - 1] >= es[i - 1]) cmds.push({ i, action: 'entry', id: 'S', dir: 'short' });
      }
      return cmds;
    } },
    rsiRev: { name: 'RSI Reversion', params: [['len', 14], ['os', 30], ['exit', 55]], plan(c, p) {
      const cl = c.map(k => k.c), r = rsi(cl, p.len), cmds = [];
      for (let i = 1; i < c.length; i++) {
        if (r[i] == null || r[i - 1] == null) continue;
        if (r[i - 1] <= p.os && r[i] > p.os) cmds.push({ i, action: 'entry', id: 'L', dir: 'long' });
        if (r[i - 1] < p.exit && r[i] >= p.exit) cmds.push({ i, action: 'close', id: 'L' });
        if (r[i - 1] >= 70 && r[i] < 70) cmds.push({ i, action: 'entry', id: 'S', dir: 'short' });
        if (r[i - 1] > 45 && r[i] <= 45) cmds.push({ i, action: 'close', id: 'S' });
      }
      return cmds;
    } },
    macdCross: { name: 'MACD Signal Cross', params: [['fast', 12], ['slow', 26], ['sig', 9]], plan(c, p) {
      const cl = c.map(k => k.c), m = macdCalc(cl, p.fast, p.slow, p.sig), cmds = [];
      for (let i = 1; i < c.length; i++) {
        if (m.hist[i] == null || m.hist[i - 1] == null) continue;
        if (m.hist[i - 1] <= 0 && m.hist[i] > 0) cmds.push({ i, action: 'entry', id: 'L', dir: 'long' });
        if (m.hist[i - 1] >= 0 && m.hist[i] < 0) cmds.push({ i, action: 'close', id: 'L' });
        if (m.hist[i - 1] >= 0 && m.hist[i] < 0) cmds.push({ i, action: 'entry', id: 'S', dir: 'short' });
        if (m.hist[i - 1] <= 0 && m.hist[i] > 0) cmds.push({ i, action: 'close', id: 'S' });
      }
      return cmds;
    } },
    supertrend: { name: 'Supertrend Flip', params: [['len', 10], ['mult', 3]], plan(c, p) {
      const st = supertrendCalc(c, p.len, p.mult), cmds = [];
      for (let i = 1; i < c.length; i++) {
        if (st.colors[i] == null || st.colors[i - 1] == null) continue;
        if (st.colors[i] !== st.colors[i - 1]) {
          cmds.push({ i, action: 'close', id: 'any' });
          cmds.push({ i, action: 'entry', id: st.colors[i] === '#26a69a' ? 'L' : 'S', dir: st.colors[i] === '#26a69a' ? 'long' : 'short' });
        }
      }
      return cmds;
    } }
  },
  defaults: { capital: 10000, commission: 0.05, slippage: 0.02, sizing: 'pct', qtyPct: 25, fixedQty: 1, leverage: 1, slMult: 1.5, tpR: 2, trail: 0 },

  optsFromUI() {
    const g = (id, d) => { const n = TM.$('#' + id); return n && n.value !== '' ? +n.value : d; };
    const gk = (id, d) => { const n = TM.$('#' + id); return n && n.value ? n.value : d; };
    return {
      capital: g('bt-capital', 10000), commission: g('bt-commission', 0.05), slippage: g('bt-slippage', 0.02),
      sizing: gk('bt-sizing', 'pct'), qtyPct: g('bt-qty', 25), fixedQty: g('bt-fixedqty', 1),
      leverage: g('bt-leverage', 1), slMult: g('bt-sl', 1.5), tpR: g('bt-tp', 2),
      trail: g('bt-trail', 0)
    };
  },

  planFor(candles, strat, opts) {
    if (strat.kind === 'script') {
      /* script already produced cmds; add sl/tp from ATR if not set */
      const a = atrArr(candles, 14);
      return strat.cmds.map(cm => {
        if (cm.action === 'entry') {
          const k = candles[cm.i];
          const av = a[cm.i] || (k.h - k.l) || k.c * 0.01;
          const dirS = cm.dir === 'long' ? 1 : -1;
          return Object.assign({}, cm, {
            sl: cm.sl != null ? +cm.sl : k.c - dirS * opts.slMult * av,
            tp: cm.tp != null ? +cm.tp : k.c + dirS * opts.tpR * opts.slMult * av
          });
        }
        return cm;
      });
    }
    const def = this.BUILTIN[strat.kind]; if (!def) return [];
    const pp = strat.params || {};
    const params = {};
    def.params.forEach(([k, d]) => { params[k] = pp[k] != null ? pp[k] : d; });
    const raw = def.plan(candles, params);
    const a = atrArr(candles, 14);
    return raw.map(cm => {
      if (cm.action === 'entry') {
        const k = candles[cm.i];
        const av = a[cm.i] || (k.h - k.l) || k.c * 0.01;
        const dirS = cm.dir === 'long' ? 1 : -1;
        return Object.assign({}, cm, { sl: k.c - dirS * opts.slMult * av, tp: k.c + dirS * opts.tpR * opts.slMult * av });
      }
      return cm;
    });
  },

  run(candles, strat, opts) {
    opts = Object.assign({}, this.defaults, opts || {});
    const N = candles.length;
    const cmds = this.planFor(candles, strat, opts);
    const byBar = new Map();
    for (const cm of cmds) { if (!byBar.has(cm.i)) byBar.set(cm.i, []); byBar.get(cm.i).push(cm); }
    let cash = opts.capital, realized = 0;
    let pos = null;
    const trades = [];
    const equity = new Array(N);
    const commF = opts.commission / 100, slipF = opts.slippage / 100;

    const openPos = (bar, cm) => {
      if (cash <= 0) return; /* account blown — no new exposure */
      const side = cm.dir === 'short' ? -1 : 1;
      const fill = bar.o * (1 + side * slipF);
      const notional = opts.sizing === 'pct' ? (cash * opts.qtyPct / 100) * opts.leverage : opts.fixedQty * fill;
      const qty = opts.sizing === 'pct' ? notional / fill : opts.fixedQty;
      const fee = Math.abs(notional) * commF;
      /* entry commission is charged proportionally on each partial/full close (pos.feeIn) */
      pos = { side, qty, entry: fill, entryT: bar.t, ibar: bar._i, sl: cm.sl != null ? (side === 1 ? Math.min(cm.sl, fill) : Math.max(cm.sl, fill)) : null, tp: [], trailPeak: fill, id: cm.id, feeIn: fee };
      if (cm.tp != null) pos.tp.push({ price: cm.tp, frac: 1 });
    };
    const closePos = (bar, price, reason, frac) => {
      const q = pos.qty * (frac == null ? 1 : frac);
      const fee = Math.abs(q * price) * commF;
      const gross = (price - pos.entry) * q * pos.side;
      realized += gross - fee - pos.feeIn * (frac == null ? 1 : frac);
      cash += gross - fee - pos.feeIn * (frac == null ? 1 : frac);
      trades.push({ tIn: pos.entryT, tOut: bar.t, side: pos.side, qty: q, entry: pos.entry, exit: price, pnl: gross - fee - pos.feeIn * (frac == null ? 1 : frac), reason, sym: strat.sym || '' });
      pos.feeIn = pos.feeIn * (1 - (frac == null ? 1 : frac));
      pos.qty -= q;
      if (pos.qty <= 1e-12 || frac == null) pos = null;
    };

    for (let i = 0; i < N; i++) {
      const bar = candles[i];
      bar._i = i;
      /* commands from the PREVIOUS bar fill here (no look-ahead) */
      const todo = byBar.get(i - 1) || [];
      for (const cm of todo) {
        if (cm.action === 'close') { if (pos && (cm.id === 'any' || cm.id === pos.id)) closePos(bar, bar.o * (1 - pos.side * slipF), 'signal'); }
        else if (cm.action === 'entry') {
          if (pos && pos.id !== cm.id) closePos(bar, bar.o * (1 - pos.side * slipF), 'reverse');
          if (!pos) openPos(bar, cm);
        }
      }
      /* then intrabar exits, INCLUDING the bar the position was opened on */
      if (pos) {
        /* 1) stop loss (conservative: SL checked first). A stop is a market
           order: it fills at the stop (or the worse gap open) PLUS slippage */
        if (pos.sl != null) {
          if (pos.side === 1 && bar.l <= pos.sl) closePos(bar, Math.min(pos.sl, bar.o) * (1 - slipF), 'SL');
          else if (pos.side === -1 && bar.h >= pos.sl) closePos(bar, Math.max(pos.sl, bar.o) * (1 + slipF), 'SL');
        }
        /* 2) take profit levels: first TPs close 50% each, the last closes the rest */
        if (pos && pos.tp.length) {
          while (pos && pos.tp.length) {
            const tp = pos.tp[0];
            const hit = pos.side === 1 ? bar.h >= tp.price : bar.l <= tp.price;
            if (!hit) break;
            const px = pos.side === 1 ? Math.max(tp.price, bar.o) : Math.min(tp.price, bar.o);
            const frac = pos.tp.length === 1 ? 1 : 0.5;
            closePos(bar, px, 'TP', frac);
            if (pos) pos.tp.shift();
          }
        }
        /* 3) trailing stop update */
        if (pos && opts.trail > 0) {
          pos.trailPeak = pos.side === 1 ? Math.max(pos.trailPeak, bar.h) : Math.min(pos.trailPeak, bar.l);
          const ts = pos.side === 1 ? pos.trailPeak * (1 - opts.trail / 100) : pos.trailPeak * (1 + opts.trail / 100);
          if (pos.side === 1 && ts > (pos.sl == null ? -Infinity : pos.sl)) pos.sl = ts;
          if (pos.side === -1 && (pos.sl == null || ts < pos.sl)) pos.sl = ts;
        }
      }
      const unreal = pos ? (bar.c - pos.entry) * pos.qty * pos.side : 0;
      equity[i] = cash + unreal;
      /* margin call: leveraged positions are wiped out when equity is gone */
      if (pos && equity[i] <= 0) {
        closePos(bar, bar.c * (1 - pos.side * slipF), 'liq');
        equity[i] = cash;
      }
    }
    if (pos) { closePos(candles[N - 1], candles[N - 1].c * (1 - pos.side * slipF), 'end'); }
    if (N) equity[N - 1] = cash;

    /* metrics */
    const wins = trades.filter(t => t.pnl > 0), losses = trades.filter(t => t.pnl <= 0);
    const gp = wins.reduce((a, t) => a + t.pnl, 0), gl = Math.abs(losses.reduce((a, t) => a + t.pnl, 0));
    let peak = opts.capital, dd = 0;
    for (const e of equity) { peak = Math.max(peak, e); dd = Math.max(dd, (peak - e) / peak); }
    const metrics = {
      net: cash, netPct: (cash / opts.capital - 1) * 100, total: trades.length,
      winRate: trades.length ? wins.length / trades.length * 100 : 0,
      pf: gl > 0 ? gp / gl : (gp > 0 ? Infinity : 0),
      maxDD: dd * 100, avgWin: wins.length ? gp / wins.length : 0, avgLoss: losses.length ? gl / losses.length : 0,
      expectancy: trades.length ? trades.reduce((a, t) => a + t.pnl, 0) / trades.length : 0,
      gp, gl
    };
    /* monthly */
    const monthly = [];
    const mm = new Map();
    for (const t of trades) {
      const d = new Date(t.tOut);
      const key = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
      if (!mm.has(key)) mm.set(key, { key, pnl: 0, n: 0 });
      mm.get(key).pnl += t.pnl; mm.get(key).n++;
    }
    Array.from(mm.values()).sort((a, b) => a.key.localeCompare(b.key)).forEach(m => monthly.push({ month: m.key, pnl: m.pnl, pct: m.pnl / opts.capital * 100, n: m.n }));

    return { metrics, trades, equity, monthly, opts, candles, strat };
  }
};
