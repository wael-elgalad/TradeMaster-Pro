/* Unit tests for TM.sigstats (the same code runs in the app and in the push Worker). */
import { TM, computeSignals } from '../src/engine.generated.js';
const SS = TM.sigstats;
let pass = 0, fail = 0;
const T = (name, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok ? '' : ' — ' + (extra === undefined ? '' : JSON.stringify(extra)))); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

/* flat world: price 100, signal candle 0, then custom candles */
const bar = (i, o, h, l, c) => ({ t: 1000 + i * 60000, o, h, l, c, v: 1 });
const mk = (rest) => [bar(0, 100, 100, 100, 100), ...rest.map((x, n) => bar(n + 1, ...x))];
const long = { t: 1000, i: 0, dir: 1, score: 50, price: 100, sl: 95, tp1: 105, tp2: 110, tp3: 115 };
const short = { t: 1000, i: 0, dir: -1, score: -50, price: 100, sl: 105, tp1: 95, tp2: 90, tp3: 85 };
const free = { feePct: 0, slipPct: 0 };

console.log('Single trades');
{
  let r = SS.track(mk([[100, 106, 99, 105]]), long, { ...free, target: 'tp1' });
  T('long hits TP1 = +1R', r.state === 'closed' && near(r.trade.r, 1) && r.trade.reason === 'tp', r);
  r = SS.track(mk([[100, 112, 99, 111]]), long, { ...free, target: 'tp2' });
  T('long hits TP2 = +2R', near(r.trade.r, 2), r.trade);
  r = SS.track(mk([[100, 101, 94, 96]]), long, { ...free, target: 'tp1' });
  T('long stopped out = -1R', near(r.trade.r, -1) && r.trade.reason === 'sl');
  r = SS.track(mk([[100, 106, 94, 100]]), long, { ...free, target: 'tp1' });
  T('stop and target in the same candle: the stop wins', near(r.trade.r, -1) && r.trade.reason === 'sl');
  r = SS.track(mk([[100, 101, 99, 100], [90, 91, 89, 90]]), long, { ...free, target: 'tp1' });
  T('gap below the stop exits at the open (worse than -1R)', near(r.trade.r, -2), r.trade);
  r = SS.track(mk([[100, 101, 99, 100], [112, 113, 111, 112]]), long, { ...free, target: 'tp1' });
  T('gap above the target fills at the open (better than +1R)', near(r.trade.r, 2.4), r.trade);
  r = SS.track(mk([[100, 99, 94.5, 95]]), short, { ...free, target: 'tp1' });
  T('short: price falls to TP1 = +1R', (() => { const q = SS.track(mk([[100, 101, 94, 95]]), short, { ...free, target: 'tp1' }); return near(q.trade.r, 1); })());
  T('short stopped = -1R', near(SS.track(mk([[100, 106, 99, 104]]), short, { ...free, target: 'tp1' }).trade.r, -1));
}
console.log('Ladder (50% at 1R, 50% at 2R, stop to break-even)');
{
  let r = SS.track(mk([[100, 106, 100.5, 105], [105, 111, 104, 110]]), long, free);
  T('both targets = +1.5R', r.state === 'closed' && near(r.trade.r, 1.5) && r.trade.reason === 'tp', r.trade);
  r = SS.track(mk([[100, 106, 100.5, 105], [105, 106, 99, 100]]), long, free);
  T('first target then break-even = +0.5R', near(r.trade.r, 0.5) && r.trade.reason === 'be' && r.trade.partial, r.trade);
  r = SS.track(mk([[100, 106, 99.5, 105]]), long, free);
  T('first target and a dip back to entry in one candle: worst case +0.5R', near(r.trade.r, 0.5), r.trade);
  r = SS.track(mk([[100, 101, 94, 96]]), long, free);
  T('ladder stopped before any target = -1R', near(r.trade.r, -1));
}
console.log('Exits, costs and edge cases');
{
  let r = SS.track(mk([[100, 101, 99, 100.5], [100.5, 101, 99.5, 101], [101, 102, 100, 102]]), long, { ...free, target: 'tp3', maxBars: 3 });
  T('time exit at the close of the last allowed candle', r.trade.reason === 'time' && r.trade.bars === 3 && near(r.trade.r, 0.4), r.trade);
  r = SS.track(mk([[100, 101, 99, 100], [100, 101, 99, 100], [99, 99.5, 98, 98.5]]), long, { ...free, target: 'tp3', flipExit: true }, 3);
  T('opposite signal closes at the next open', r.trade.reason === 'flip' && near(r.trade.r, (99 - 100) / 5), r.trade);
  r = SS.track(mk([[100, 106, 99, 105]]), long, { target: 'tp1', feePct: 0.05, slipPct: 0.02 });
  const entry = 100 * 1.0002, risk = entry - 95, gross = (105 - entry) / risk, cost = 2 * 0.0005 * entry / risk;
  T('fees and slippage are charged', near(r.trade.r, gross - cost, 1e-9), [r.trade.r, gross - cost]);
  T('signal on the last candle is pending', SS.track([bar(0, 100, 100, 100, 100)], long).state === 'pending');
  T('entry already beyond the stop is skipped', SS.track(mk([[94, 95, 93, 94]]), long).state === 'skip');
  T('unknown signal is lost', SS.track(mk([[100, 101, 99, 100]]), { ...long, t: 5, i: 9 }).state === 'lost');
  T('still-running trade reports open', SS.track(mk([[100, 101, 99, 100.5]]), long, { ...free, target: 'tp3' }).state === 'open');
}
console.log('Sequences');
{
  const c = mk([[100, 106, 99, 105], [105, 105, 104, 105], [105, 105, 104, 105], [105, 105, 94, 95]]);
  const s2 = { ...long, t: c[2].t, i: 2, price: 105, sl: 100, tp1: 110 };
  const s3 = { ...long, t: c[3].t, i: 3, price: 105, sl: 100, tp1: 110 };
  const out = SS.simulate(c, [long, s2, s3], { ...free, target: 'tp1', flipExit: false });
  T('a signal while a trade is running is ignored; the next one is taken', out.trades.length === 2 && out.trades[0].si === 0 && out.trades[1].si === 2, out.trades.map(t => t.si));
  const f = SS.simulate(mk([[100, 101, 99, 100], [100, 101, 99, 100], [100, 101, 99, 100], [100, 106, 99, 104]]), [long, { ...short, t: bar(1, 0, 0, 0, 0).t, i: 1 }], { ...free, target: 'tp1', flipExit: true });
  T('flip exits, then trades the opposite signal from the same open', f.trades.length === 2 && f.trades[0].reason === 'flip' && f.trades[1].dir === -1, f.trades.map(t => [t.dir, t.reason]));
}
console.log('Summary statistics');
{
  const mkT = (rs) => rs.map((r, i) => ({ r, dir: i % 2 ? -1 : 1, bars: 4, reason: r > 0 ? 'tp' : 'sl' }));
  const s = SS.summarize(mkT([1, 1, -1, 2, -1]));
  T('win rate, average R, total R', s.n === 5 && s.wins === 3 && near(s.winRate, 0.6) && near(s.avgR, 0.4) && near(s.totalR, 2), s);
  T('profit factor and drawdown', near(s.pf, 2) && near(s.maxDD, 1) && s.maxLossStreak === 1, [s.pf, s.maxDD]);
  T('too few trades: verdict is "insufficient"', s.verdict === 'insufficient');
  T('40 winning trades: verdict is "positive"', SS.summarize(mkT(Array(40).fill(0.5))).verdict === 'positive');
  T('40 losing trades: verdict is "negative"', SS.summarize(mkT(Array(40).fill(-0.5))).verdict === 'negative');
  const mixed = SS.summarize(mkT(Array.from({ length: 40 }, (_, i) => (i % 2 ? 1 : -1))));
  T('break-even sample: verdict is "inconclusive"', mixed.verdict === 'inconclusive', mixed.verdict);
  const w = SS._wilson(50, 100);
  T('Wilson interval for 50/100 is about 40%–60%', w[0] > 0.39 && w[0] < 0.41 && w[1] > 0.59 && w[1] < 0.61, w);
  T('empty list', SS.summarize([]).n === 0);
}
console.log('Against the real signal engine');
{
  let seed = 7919, px = 100; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const walk = [];
  for (let i = 0; i < 700; i++) { const o = px, c = o * (1 + (rnd() - 0.5) * 0.012); walk.push({ t: 1700000100000 + i * 900000, o, c, h: Math.max(o, c) * (1 + rnd() * 0.003), l: Math.min(o, c) * (1 - rnd() * 0.003), v: 100 + rnd() * 200 }); px = c; }
  const panel = (data) => ({ data, symbol: 'BTCUSDT', tf: '15m', type: 'candles', meta: { digits: 2 }, rev: 0, signals: [], silent: true });
  const P = panel(walk.slice(0, 600)); TM.signals.computePanel(P, true);
  const full = SS.signalsFull(panel(walk.slice(0, 600)));
  T('signalsFull equals the chart engine on the same data', JSON.stringify(full.map(z => [z.i, z.dir, z.score])) === JSON.stringify(P.signals.map(z => [z.i, z.dir, z.score])), [full.length, P.signals.length]);
  const sigs = SS.signalsFull(panel(walk));
  const all = SS.simulate(walk, sigs, {});
  T('simulation over 700 candles produces trades', all.trades.length > 5, all.trades.length);
  T('trades never overlap', all.trades.every((t, i) => i === 0 || t.jEntry >= all.trades[i - 1].jExit), 'overlap');
  /* causality: a closed trade must not change when later candles are appended */
  const cut = walk.slice(0, 500), sigsCut = SS.signalsFull(panel(cut));
  const a = SS.simulate(cut, sigsCut, { flipExit: false }).trades, b = SS.simulate(walk, sigs.filter(z => z.i < 499), { flipExit: false }).trades;
  const stable = a.every((t) => { const u = b.find(x => x.si === t.si); return u && near(u.r, t.r, 1e-9) && u.reason === t.reason; });
  T('closed trades do not change when more candles arrive', a.length > 3 && stable, [a.length, b.length]);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
