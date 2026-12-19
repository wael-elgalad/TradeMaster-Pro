/* The live record must equal the offline backtest of the same candles — if it does,
   neither one repaints or peeks at the future. Replays 150 candles one by one through the cron. */
import { webcrypto as crypto } from 'node:crypto';
import { handleRequest, runCron } from '../src/index.js';
import { report, due } from '../src/siglog.js';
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

console.log('A trade never closes on a candle that is still forming');
{
  const x = live.find((r) => r.reason === 'sl' || r.reason === 'tp');
  const jx = Math.round((x.tX - walk[0].t) / TF);                 // candle in which the trade exited
  const env2 = { ...env, SUBS: new KV() };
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
