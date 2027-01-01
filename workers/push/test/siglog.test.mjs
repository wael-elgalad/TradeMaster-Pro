/* The live record must equal the offline backtest of the same candles — if it does,
   neither one repaints or peeks at the future. Replays 150 candles one by one through the cron. */
import { webcrypto as crypto } from 'node:crypto';
import { handleRequest, runCron } from '../src/index.js';
import { report, due, weeklyReport } from '../src/siglog.js';
import { TM } from '../src/engine.generated.js';

let pass = 0, fail = 0;
const T = (name, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok ? '' : ' — ' + (extra || ''))); };

class KV {
  constructor() { this.m = new Map(); this.puts = 0; }
  async get(k, t) { const v = this.m.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); }
  async put(k, v) { this.m.set(k, v); this.puts++; }
  async delete(k) { this.m.delete(k); }
  async list({ prefix }) { return { keys: [...this.m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; }
}
const vk = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const b64u = (b) => Buffer.from(b).toString('base64url');
const env = { SUBS: new KV(), PUSH_KEY: 'k', VAPID_PUBLIC: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', vk.publicKey))), VAPID_PRIVATE: (await crypto.subtle.exportKey('jwk', vk.privateKey)).d };
/* pin the live ladder to the engine's offline 1R/2R/3R: the equality test below
   proves there is no drift between the live record and the back-test. The
   user-configurable ladder itself is covered by the 'Custom TP ladder' block. */
await env.SUBS.put('tpcfg', JSON.stringify({ r1: 1, r2: 2, r3: 3 }));

/* 900 candles of a seeded random walk with regime changes (so there are plenty of signals) */
let seed = 4242, px = 100;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const walk = [];
for (let i = 0; i < 900; i++) {
  const drift = Math.sin(i / 40) * 0.0018, o = px, c = o * (1 + drift + (rnd() - 0.5) * 0.01);
  walk.push({ t: 1700000100000 + i * 900000, o, c, h: Math.max(o, c) * (1 + rnd() * 0.003), l: Math.min(o, c) * (1 - rnd() * 0.003), v: 100 + rnd() * 200 });
  px = c;
}
const TF = 900000;
let feed = walk.slice(0, 700), hits = 0;
globalThis.fetch = async (url) => {
  if (String(url).includes('klines')) { hits++; return new Response(JSON.stringify(feed.map((k) => [k.t, k.o, k.h, k.l, k.c, k.v]))); }
  throw new Error('unexpected ' + url);
};
const call = (path, body, key = 'k', method = 'POST') => handleRequest(new Request('https://x.example' + path, { method, headers: { 'content-type': 'application/json', ...(key ? { 'X-TM-Key': key } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body) }), env);
const nowAt = (n) => walk[n - 1].t + 5000;           // 5 s after candle n-1 opened → candle n-2 just closed

console.log('Watchlist');
{
  T('watch requires the key', (await call('/siglog/watch', { pairs: [] }, null)).status === 401);
  T('rejects an invalid symbol', (await call('/siglog/watch', { pairs: [{ sym: 'btc/usdt', tf: '15m' }] })).status === 400);
  T('rejects an unsupported timeframe', (await call('/siglog/watch', { pairs: [{ sym: 'BTCUSDT', tf: '45m' }] })).status === 400);
  T('rejects more than 10 pairs', (await call('/siglog/watch', { pairs: Array.from({ length: 11 }, (_, i) => ({ sym: 'COIN' + i + 'USDT', tf: '15m' })) })).status === 400);
  T('accepts a valid watchlist', (await call('/siglog/watch', { pairs: [{ sym: 'BTCUSDT', tf: '15m' }, { sym: 'BTCUSDT', tf: '15m' }] })).status === 200);
  const r = await (await call('/siglog', null, 'k', 'GET')).json();
  T('duplicates are removed', r.watch.pairs.length === 1);
  T('report requires the key', (await call('/siglog', null, null, 'GET')).status === 401);
}

console.log('Replay: 150 candles through the cron');
const START = 700;
let firstStats;
for (let n = START; n <= START + 150; n++) {
  feed = walk.slice(0, n);
  const s = await runCron(env, nowAt(n));
  if (n === START) firstStats = s;
}
const log = await env.SUBS.get('l:BTCUSDT:15m', 'json');
T('first run only sets the baseline (no history imported)', firstStats.siglog.changed === 1 && log.signals.length > 0 && log.signals[0].t > walk[START - 1].t - 1);

/* the same candles, traded offline in one go, from the same starting point */
const full = walk.slice(0, START + 150);
const closedAll = full.slice(0, -1);
const P = { data: full, symbol: 'BTCUSDT', tf: '15m', type: 'candles', meta: { digits: 6 }, rev: 0, signals: [], silent: true };
const baseline = walk.slice(0, START);
const PB = { ...P, data: baseline };
const baseT = TM.sigstats.signalsFull(PB).at(-1).t;
const offlineSigs = TM.sigstats.signalsFull(P).filter((z) => z.t > baseT);
const offline = TM.sigstats.simulate(closedAll, offlineSigs, {});
const live = log.signals.filter((r) => r.st === 'closed');

T('the replay recorded signals', log.signals.length >= 3, 'signals=' + log.signals.length);
T('every offline signal is in the live record, same time and direction', offlineSigs.every((z) => log.signals.some((r) => r.t === z.t && r.dir === z.dir)) && log.signals.length === offlineSigs.length, log.signals.length + ' vs ' + offlineSigs.length);
T('live trades equal the offline backtest (time, result in R, reason)', live.length === offline.trades.length && live.every((r, i) => r.t === offline.trades[i].t && Math.abs(r.r - offline.trades[i].r) < 1e-3 && r.reason === offline.trades[i].reason),
  live.length + ' live / ' + offline.trades.length + ' offline');
T('at least a few trades closed', live.length >= 3, String(live.length));
console.log('    (' + log.signals.length + ' signals recorded, ' + live.length + ' closed, states: ' + JSON.stringify(log.signals.reduce((a, r) => (a[r.st] = (a[r.st] || 0) + 1, a), {})) + ')');

console.log('Custom TP ladder (×R)');
{
  const env3 = { ...env, SUBS: new KV() };
  const call3 = (path, body, key = 'k', method = 'POST') => handleRequest(new Request('https://x.example' + path, { method, headers: { 'content-type': 'application/json', ...(key ? { 'X-TM-Key': key } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body) }), env3);
  T('config requires the key', (await call3('/siglog/config', { r1: 0.8, r2: 1.5, r3: 2.5 }, null)).status === 401);
  T('config rejects non-ascending ratios', (await call3('/siglog/config', { r1: 2, r2: 1.5, r3: 2.5 })).status === 400);
  T('config rejects out-of-range ratios', (await call3('/siglog/config', { r1: 0.05, r2: 1.5, r3: 2.5 })).status === 400);
  const cfg = await (await call3('/siglog/config', { r1: 0.8, r2: 1.5, r3: 2.5 })).json();
  T('config accepts and stores the ladder', cfg.ok === true && cfg.tp.r1 === 0.8 && cfg.tp.r2 === 1.5 && cfg.tp.r3 === 2.5, JSON.stringify(cfg));
  await call3('/siglog/watch', { pairs: [{ sym: 'BTCUSDT', tf: '15m' }] });
  let rec = null;
  for (let n = START; n <= START + 150 && !rec; n++) {
    feed = walk.slice(0, n);
    const s = await runCron(env3, nowAt(n));
    rec = (s.siglog && s.siglog.fresh.find((f) => f.sym === 'BTCUSDT' && f.tf === '15m')) || null;
  }
  T('a fresh signal was recorded with the custom ladder', !!rec, 'none in 150 candles');
  if (rec) {
    const R = Math.abs(rec.price - rec.sl);
    const mult = (tp) => (rec.dir === 1 ? tp - rec.price : rec.price - tp) / R;
    T('targets sit at 0.8/1.5/2.5 ×R of the entry', Math.abs(mult(rec.tp1) - 0.8) < 5e-3 && Math.abs(mult(rec.tp2) - 1.5) < 5e-3 && Math.abs(mult(rec.tp3) - 2.5) < 5e-3, JSON.stringify({ price: rec.price, sl: rec.sl, tp1: rec.tp1, tp2: rec.tp2, tp3: rec.tp3 }));
  }
  const rep = await (await call3('/siglog', null, 'k', 'GET')).json();
  T('report echoes the active ladder', rep.tp && rep.tp.r1 === 0.8 && rep.tp.r2 === 1.5 && rep.tp.r3 === 2.5, JSON.stringify(rep.tp));
}

console.log('A trade never closes on a candle that is still forming');
{
  const x = live.find((r) => r.reason === 'sl' || r.reason === 'tp');
  const jx = Math.round((x.tX - walk[0].t) / TF);                 // candle in which the trade exited
  const env2 = { ...env, SUBS: new KV() };
  await env2.SUBS.put('tpcfg', JSON.stringify({ r1: 1, r2: 2, r3: 3 }));   // same ladder as the main replay
  await handleRequest(new Request('https://x.example/siglog/watch', { method: 'POST', headers: { 'X-TM-Key': 'k' }, body: JSON.stringify({ pairs: [{ sym: 'BTCUSDT', tf: '15m' }] }) }), env2);
  for (let n = START; n <= jx + 1; n++) { feed = walk.slice(0, n); await runCron(env2, nowAt(n)); }      // last step: candle jx is the forming one
  const mid = (await env2.SUBS.get('l:BTCUSDT:15m', 'json')).signals.find((r) => r.t === x.t);
  T('while its exit candle is forming the trade is still open', mid && mid.st !== 'closed', mid && mid.st);
  feed = walk.slice(0, jx + 2); await runCron(env2, nowAt(jx + 2));                                       // candle jx has now closed
  const end = (await env2.SUBS.get('l:BTCUSDT:15m', 'json')).signals.find((r) => r.t === x.t);
  T('…and closes, with the same result, once that candle closed', end && end.st === 'closed' && end.reason === x.reason && Math.abs(end.r - x.r) < 1e-3, end && end.st + ' ' + end.reason);
}

console.log('Report');
{
  const rep = await (await call('/siglog', null, 'k', 'GET')).json();
  T('report summary matches the closed trades', rep.total && rep.total.n === live.length && Math.abs(rep.total.totalR - live.reduce((a, r) => a + r.r, 0)) < 1e-2);
  T('report lists per-pair figures and recent signals', rep.pairs[0].n === live.length && rep.recent.length > 0 && rep.recent[0].t >= rep.recent.at(-1).t);
  T('verdict is never "positive" on a handful of trades', rep.total.n >= 30 || rep.total.verdict === 'insufficient');
}

console.log('Quality rows + weekly digest');
{
  const rep = await (await call('/siglog', null, 'k', 'GET')).json();
  T('report carries per-symbol rows with CI and PF', Array.isArray(rep.perSym) && rep.perSym.length === 1 && rep.perSym[0].k === 'BTCUSDT' && Array.isArray(rep.factors[0].ci) && rep.factors[0].ci.length === 2 && ('pf' in rep.factors[0]) && Array.isArray(rep.combos));
  const env4 = { ...env, SUBS: new KV(), TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' };
  const now4 = 1730000000000;                          // fixed instant so the ISO week is deterministic
  const mk = (i, r, f) => ({ t: now4 - 6 * 86400000 + i * 3600000, dir: i % 2 ? 1 : -1, score: 60, strength: 'strong', price: 100, sl: 99, tp1: 101, tp2: 102, tp3: 103, st: 'closed', r, rg: r, reason: r > 0 ? 'tp' : 'sl', bars: 5, tE: now4 - 6 * 86400000 + i * 3600000 + 900000, tX: now4 - 6 * 86400000 + i * 3600000 + 5 * 900000, entry: 100, f });
  const recs = [mk(0, 1, ['ema+', 'struct+']), mk(1, 1, ['ema+', 'htf+']), mk(2, -1, ['ema+']), mk(3, 1, ['ema+', 'struct+']), mk(4, -1, ['sweep-']), mk(5, 1, ['ema+'])];
  const seedLog = (e) => Promise.all([
    e.SUBS.put('w', JSON.stringify({ pairs: [{ sym: 'TESTUSDT', tf: '15m' }], since: now4 - 6 * 86400000 })),
    e.SUBS.put('l:TESTUSDT:15m', JSON.stringify({ sym: 'TESTUSDT', tf: '15m', since: now4 - 6 * 86400000, lastT: recs.at(-1).t, signals: recs }))
  ]);
  await seedLog(env4);
  const sends = [];
  const w1 = await weeklyReport(env4, now4, async (txt) => { sends.push(txt); return { ok: true }; });
  T('digest sends once over 6 closed trades', w1 && w1.sent === true && w1.trades === 6 && sends.length === 1, JSON.stringify(w1));
  T('digest text carries totals, factors and per-symbol lines', /67%/.test(sends[0]) && /ema\+/.test(sends[0]) && /TESTUSDT/.test(sends[0]) && /PF/.test(sends[0]), sends[0]);
  const w2 = await weeklyReport(env4, now4 + 60000, async (txt) => { sends.push(txt); return { ok: true }; });
  T('a second call in the same week is a no-op', w2 === null && sends.length === 1);
  const env5 = { ...env, SUBS: new KV(), TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' };
  await env5.SUBS.put('w', JSON.stringify({ pairs: [{ sym: 'TESTUSDT', tf: '15m' }], since: now4 - 6 * 86400000 }));
  await env5.SUBS.put('l:TESTUSDT:15m', JSON.stringify({ sym: 'TESTUSDT', tf: '15m', since: now4 - 6 * 86400000, lastT: recs[0].t, signals: recs }));
  let tries = 0;
  const w3 = await weeklyReport(env5, now4, async () => { tries++; return { ok: false }; });
  T('a failed send is not marked (retries next minute)', w3 && w3.sent === false && tries === 1 && (await env5.SUBS.get('x:wk')) === null);
  const w4 = await weeklyReport(env5, now4, async () => ({ ok: true }));
  T('the retry succeeds and marks the week', w4 && w4.sent === true && (await env5.SUBS.get('x:wk')) != null);
  const env6 = { ...env, SUBS: new KV(), TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' };
  await env6.SUBS.put('w', JSON.stringify({ pairs: [], since: now4 }));
  const w5 = await weeklyReport(env6, now4, async () => ({ ok: true }));
  T('an empty week is marked without sending', w5 && w5.sent === false && w5.trades === 0 && (await env6.SUBS.get('x:wk')) != null);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => (String(url).includes('api.telegram.org') ? new Response(JSON.stringify({ ok: true }), { status: 200 }) : realFetch(url, init));
  try {
    const env8 = { ...env, SUBS: new KV(), TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' };
    await seedLog(env8);
    const cronStats = await runCron(env8, now4);
    T('runCron sends the weekly digest once Telegram is configured', cronStats.weekly && cronStats.weekly.sent === true && cronStats.weekly.trades === 6, JSON.stringify(cronStats.weekly));
  } finally { globalThis.fetch = realFetch; }
}

console.log('Efficiency and limits');
{
  feed = walk.slice(0, START + 150);
  const puts = env.SUBS.puts, h = hits;
  await runCron(env, nowAt(START + 150) + 8 * 60000);           // 8 min after a close: not due
  T('nothing is fetched or written between candle closes', hits === h && env.SUBS.puts === puts);
  await runCron(env, nowAt(START + 150) + 30000);               // same candle again (idempotent)
  T('repeating the same candle changes nothing', env.SUBS.puts === puts);
  T('due(): 15m window opens at the boundary only', due('15m', 900000 * 5 + 1000) && !due('15m', 900000 * 5 + 400000));
  const small = { ...env, SUBREQUEST_BUDGET: '3' };
  const s = await runCron(small, nowAt(START + 151));
  T('subrequest budget is respected (pair skipped, alerts unaffected)', s.siglog.skipped === 1 && s.siglog.processed === 0, JSON.stringify(s.siglog));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
