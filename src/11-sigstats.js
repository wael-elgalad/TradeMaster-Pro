/* ============================================================
   TRADEMASTER PRO — sigstats.js
   Signal statistics. Trades every BUY/SELL signal the engine
   produces and reports win rate, average R, profit factor, drawdown
   and an honest verdict. Pure functions (no DOM): the push Worker
   bundles this same code to keep its live signal record.

   Rules (all deliberately pessimistic):
   · entry at the OPEN of the candle after the signal, plus slippage
   · stop checked before targets inside a candle
   · fees on both sides, slippage on every market-type exit
   · one position at a time; an opposite signal closes it ("flip")
   · results are in R: 1R = distance from entry to stop
   ============================================================ */
TM.sigstats = {
  DEFAULTS: { target: 'ladder', maxBars: 100, feePct: 0.05, slipPct: 0.02, flipExit: true, minScore: 0 },
  _opts(o) { return Object.assign({}, this.DEFAULTS, o || {}); },

  _find(candles, z) {
    if (z.i != null && candles[z.i] && candles[z.i].t === z.t) return z.i;
    for (let i = candles.length - 1; i >= 0; i--) { if (candles[i].t === z.t) return i; if (candles[i].t < z.t) break; }
    return -1;
  },

  /* Every confirmed signal over the WHOLE history (the chart itself only keeps the last 900 bars).
     Same loop as TM.signals.computePanel — a test keeps the two identical. */
  signalsFull(panel) {
    const S = TM.signals, th = S.thFor(panel.tf), out = [];
    let lastDir = 0, lastI = -999;
    for (let i = 30; i < panel.data.length - 1; i++) {
      const adxV = S._pre(panel).adx.adx[i];
      if (!(adxV >= S.ADX_MIN)) continue;                 /* ADX gate — mirrors TM.signals.computePanel */
      const sc = S.scoreAt(panel, i);
      const dir = sc.score >= th.b ? 1 : sc.score <= th.s ? -1 : 0;
      if (dir === 0) continue;
      if (dir === lastDir && i - lastI < S.MIN_GAP) continue;
      const g = S.gate(panel, i, dir);
      if (!g.ok) continue;
      out.push(S._mkSignal(panel, i, sc, true, g.watchOnly));
      lastDir = dir; lastI = i;
    }
    return out;
  },

  /* One signal. state: lost | pending | skip | open | closed.  flipOpenIdx = candle at whose open an opposite signal closes it. */
  track(candles, z, o, flipOpenIdx) {
    o = this._opts(o);
    const si = this._find(candles, z);
    if (si < 0) return { state: 'lost' };
    const j0 = si + 1;
    if (j0 >= candles.length) return { state: 'pending' };
    const dir = z.dir, slip = o.slipPct / 100, fee = o.feePct / 100;
    const entry = candles[j0].o * (1 + dir * slip);
    const risk = dir * (entry - z.sl);
    if (!(risk > 0)) return { state: 'skip', why: 'gap' };
    const R = (p) => dir * (p - entry) / risk;
    const parts = (o.target === 'ladder' ? [{ f: 0.5, tp: z.tp1 }, { f: 0.5, tp: z.tp2 }] : [{ f: 1, tp: z[o.target] }]).map(p => ({ f: p.f, tp: p.tp, done: false }));
    let stop = z.sl, rem = 1, r = 0, be = false, filledAny = false, exitJ = -1, reason = '';
    const exits = [];
    const market = (price) => price * (1 - dir * slip);
    for (let j = j0; j < candles.length; j++) {
      const k = candles[j];
      let px = null;
      if (flipOpenIdx != null && j === flipOpenIdx) { px = market(k.o); reason = 'flip'; }
      else if (dir === 1 ? k.l <= stop : k.h >= stop) {
        px = market(dir === 1 ? Math.min(stop, k.o) : Math.max(stop, k.o));
        reason = be ? 'be' : 'sl';
      } else {
        for (const p of parts) {
          if (p.done || !(dir === 1 ? k.h >= p.tp : k.l <= p.tp)) continue;
          const fill = dir === 1 ? Math.max(p.tp, k.o) : Math.min(p.tp, k.o);
          p.done = true; filledAny = true; r += p.f * R(fill); rem -= p.f; exits.push({ p: fill, f: p.f, why: 'tp' });
          if (o.target === 'ladder' && !be) { be = true; stop = entry; }
        }
        if (rem > 1e-9 && be && (dir === 1 ? k.l <= entry : k.h >= entry)) { px = market(entry); reason = 'be'; }   // worst case after the first target
        else if (rem <= 1e-9) { exitJ = j; reason = 'tp'; }
      }
      if (px != null && rem > 1e-9) { r += rem * R(px); exits.push({ p: px, f: rem, why: reason }); rem = 0; exitJ = j; }
      if (exitJ < 0 && j - j0 + 1 >= o.maxBars) { px = market(k.c); r += rem * R(px); exits.push({ p: px, f: rem, why: 'time' }); rem = 0; exitJ = j; reason = 'time'; }
      if (exitJ >= 0) {
        const cost = 2 * fee * entry / risk;
        return { state: 'closed', trade: { si, jEntry: j0, jExit: exitJ, t: z.t, tEntry: candles[j0].t, tExit: k.t, dir, entry, sl: z.sl, risk, score: z.score,
          r: r - cost, rGross: r, bars: exitJ - j0 + 1, reason, partial: filledAny && reason !== 'tp', exits } };
      }
    }
    return { state: 'open', unrealized: r + rem * R(candles[candles.length - 1].c) };
  },

  /* Trades a list of signals one after another. */
  simulate(candles, signals, o) {
    o = this._opts(o);
    const sigs = signals.filter(z => Math.abs(z.score) >= o.minScore).map(z => ({ z, si: this._find(candles, z) })).filter(x => x.si >= 0).sort((a, b) => a.si - b.si);
    const trades = []; let skipped = 0, open = null, minEntry = 0;
    for (let n = 0; n < sigs.length; n++) {
      const { z, si } = sigs[n];
      if (si + 1 < minEntry) continue;
      let flip = null;
      if (o.flipExit) for (let m = n + 1; m < sigs.length; m++) if (sigs[m].z.dir !== z.dir && sigs[m].si > si) { flip = sigs[m].si + 1; break; }
      const res = this.track(candles, z, o, flip);
      if (res.state === 'closed') { trades.push(res.trade); minEntry = res.trade.reason === 'flip' ? res.trade.jExit : res.trade.jExit + 1; }
      else if (res.state === 'skip') skipped++;
      else if (res.state === 'open') { open = res; break; }
    }
    return { trades, skipped, open, summary: this.summarize(trades) };
  },

  _wilson(w, n) {
    if (!n) return [0, 0];
    const z = 1.96, p = w / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  },

  summarize(trades) {
    const n = trades.length;
    const empty = { n: 0, wins: 0, winRate: 0, winCI: [0, 0], avgR: 0, avgCI: [0, 0], totalR: 0, pf: null, maxDD: 0, maxLossStreak: 0, avgBars: 0, long: { n: 0, avgR: 0 }, short: { n: 0, avgR: 0 }, reasons: {}, curve: [], verdict: 'insufficient' };
    if (!n) return empty;
    let wins = 0, total = 0, gw = 0, gl = 0, peak = 0, dd = 0, streak = 0, maxStreak = 0, bars = 0;
    const reasons = {}, curve = [], sd = { long: [0, 0], short: [0, 0] };
    for (const t of trades) {
      total += t.r; bars += t.bars || 0;
      if (t.r > 0) { wins++; gw += t.r; streak = 0; } else { gl += -t.r; streak++; maxStreak = Math.max(maxStreak, streak); }
      peak = Math.max(peak, total); dd = Math.max(dd, peak - total);
      reasons[t.reason] = (reasons[t.reason] || 0) + 1;
      const s = sd[t.dir === 1 ? 'long' : 'short']; s[0]++; s[1] += t.r;
      curve.push(total);
    }
    const avg = total / n;
    const sdev = n > 1 ? Math.sqrt(trades.reduce((a, t) => a + (t.r - avg) * (t.r - avg), 0) / (n - 1)) : 0;
    const se = sdev / Math.sqrt(n), avgCI = [avg - 1.96 * se, avg + 1.96 * se];
    const step = Math.max(1, Math.ceil(n / 80));
    return {
      n, wins, winRate: wins / n, winCI: this._wilson(wins, n), avgR: avg, avgCI, totalR: total, pf: gl > 0 ? gw / gl : null, maxDD: dd, maxLossStreak: maxStreak,
      avgBars: bars / n, long: { n: sd.long[0], avgR: sd.long[0] ? sd.long[1] / sd.long[0] : 0 }, short: { n: sd.short[0], avgR: sd.short[0] ? sd.short[1] / sd.short[0] : 0 },
      reasons, curve: curve.filter((_, i) => i % step === 0 || i === n - 1),
      verdict: n < 30 ? 'insufficient' : avgCI[0] > 0 ? 'positive' : avgCI[1] < 0 ? 'negative' : 'inconclusive'
    };
  }
};
