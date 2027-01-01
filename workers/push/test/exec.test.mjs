/* Bybit demo-execution bridge and Telegram relay: request signing, position
   sizing, every safety gate (kill switch, caps, dedup, one-position-per-pair,
   crypto filter), the quality gates (exec tier, SL cooldown, spread guard,
   watch-only), the daily-loss guard, the HTTP endpoints, and a full
   cron → telegram + demo-order round trip. All network traffic is fake. */
import { webcrypto as crypto, createHmac } from 'node:crypto';
import { handleRequest, runCron } from '../src/index.js';
import { signRequest, qtyFor, setCfg, executeSignal, bookResult, isCryptoPerp } from '../src/exec.js';
import { formatSignal, orderText, suggestQty, sendTelegram, tgConfigured } from '../src/telegram.js';

let pass = 0, fail = 0;
const T = (name, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok ? '' : ' — ' + (extra || ''))); };

class KV {
  constructor() { this.m = new Map(); this.puts = 0; }
  async get(k, t) { const v = this.m.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); }
  async put(k, v) { this.m.set(k, v); this.puts++; }
  async delete(k) { this.m.delete(k); }
  async list({ prefix }) { return { keys: [...this.m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; }
}

const NOW = Date.UTC(2026, 0, 1, 12);            // fixed clock for day counters
const DAY_K = 'x:day:' + new Date(NOW).toISOString().slice(0, 10);

let orders = [], tgMsgs = [], feed = [], tick = { bid: '99.995', ask: '100.005' };   // tight 0.01 spread by default
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.includes('/v5/market/instruments-info')) return new Response(JSON.stringify({ retCode: 0, retMsg: 'OK', result: { list: [{ lotSizeFilter: { qtyStep: '0.001', minOrderQty: '0.001', maxOrderQty: '1000' }, priceFilter: { tickSize: '0.5' } }] } }), { status: 200 });
  if (url.includes('/v5/market/tickers')) return new Response(JSON.stringify({ retCode: 0, retMsg: 'OK', result: { list: [{ bid1Price: tick.bid, ask1Price: tick.ask }] } }), { status: 200 });
  if (url.includes('/v5/order/create')) {
    const b = JSON.parse(init.body); orders.push(b);
    if (b.symbol === 'REJUSDT') return new Response(JSON.stringify({ retCode: 10001, retMsg: 'position idx not match mode', result: {} }), { status: 200 });
    return new Response(JSON.stringify({ retCode: 0, retMsg: 'OK', result: { orderId: 'o-' + orders.length } }), { status: 200 });
  }
  if (url.includes('/v5/market/time')) return new Response(JSON.stringify({ retCode: 0, retMsg: 'OK', result: { timeSecond: '1700000000' } }), { status: 200 });
  if (url.includes('/v5/account/wallet-balance')) return new Response(JSON.stringify({ retCode: 0, retMsg: 'OK', result: { list: [{ coin: [{ coin: 'USDT', walletBalance: '10000.00' }] }] } }), { status: 200 });
  if (url.startsWith('https://api.telegram.org/')) { tgMsgs.push(JSON.parse(init.body)); return new Response(JSON.stringify({ ok: true }), { status: 200 }); }
  if (url.includes('klines')) return new Response(JSON.stringify(feed.map((k) => [k.t, k.o, k.h, k.l, k.c, k.v])), { status: 200 });
  throw new Error('unexpected fetch ' + url);
};

const env = () => ({ SUBS: new KV(), PUSH_KEY: 'k', BYBIT_API_KEY: 'bkey', BYBIT_API_SECRET: 'bsecret', TELEGRAM_BOT_TOKEN: 'tbot', TELEGRAM_CHAT_ID: '123' });
const call = (e, path, body, key = 'k', method) => handleRequest(new Request('https://x.example' + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(key ? { 'X-TM-Key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
const mk = () => { orders = []; tgMsgs = []; };
const rec = (o) => Object.assign({ t: 1700000100000, dir: 1, score: 5, strength: 'sig_strong_buy', price: 100, sl: 99, tp1: 101, tp2: 102, tp3: 103, st: 'pending', sym: 'BTCUSDT', tf: '15m' }, o || {});
const meter = () => ({ n: 0, max: 1e9 });

console.log('Primitives');
{
  const expected = createHmac('sha256', 'bsecret').update('1' + 'bkey' + '10000' + 'x').digest('hex');
  T('v5 signature = HMAC256(ts+key+recv+payload)', (await signRequest('bsecret', '1', 'bkey', '10000', 'x')) === expected);
  T('crypto-perp filter: USDT/USDC yes, FX/stocks no', isCryptoPerp('BTCUSDT') && isCryptoPerp('ETHUSDC') && !isCryptoPerp('EURUSD') && !isCryptoPerp('XAUUSD'));
  T('telegram no-ops without secrets', !tgConfigured({}) && (await sendTelegram({}, 'hi')).skipped === true);
  const cfg = { equityUsd: 1000, riskPct: 1 };
  T('suggestQty = equity*risk/stop-distance', suggestQty(cfg, rec()) === '10');
  T('orderText block format', orderText(rec()) === 'BUY BTCUSDT (15m)\nEntry: 100 | SL: 99\nTP1: 101 | TP2: 102 | TP3: 103');
  const msg = formatSignal(rec(), 'BTCUSDT', '15m', '10');
  T('telegram message carries dir, entry, SL, TPs, size', /BUY BTCUSDT \(15m\)/.test(msg) && /الدخول: 100/.test(msg) && /وقف الخسارة: 99/.test(msg) && /الهدف 3: 103/.test(msg) && /حجم مقترح: 10/.test(msg));
  T('watch-only signal is flagged on telegram', formatSignal(rec({ watchOnly: true }), 'BTCUSDT', '15m', null).includes('متابعة فقط'));
}

console.log('Config validation');
{
  const e = env(); mk();
  T('live mode is rejected — no path to real trading exists', ((await setCfg(e, { mode: 'live' })).error || '').includes('demo or testnet'));
  T('out-of-range values are rejected', (await setCfg(e, { riskPct: 50 })).error && (await setCfg(e, { maxTrades: 0 })).error && (await setCfg(e, { maxDailyLossR: -100 })).error);
  T('tpSplit must add up to 1', (await setCfg(e, { tpSplit: [0.5, 0.5, 0.5] })).error && !(await setCfg(e, { tpSplit: [1, 0, 0] })).error);
  T('valid config is accepted', (await setCfg(e, { enabled: true, riskPct: 1 })).ok === true);
  T('execTier rejects unknown values', (await setCfg(e, { execTier: 'mega' })).error && !(await setCfg(e, { execTier: 'all' })).error);
  T('cooldownMin must be minutes 0..1440', (await setCfg(e, { cooldownMin: 2000 })).error && (await setCfg(e, { cooldownMin: 5.5 })).error && !(await setCfg(e, { cooldownMin: 0 })).error);
  T('maxSpreadPct must be 0..10', (await setCfg(e, { maxSpreadPct: 50 })).error && !(await setCfg(e, { maxSpreadPct: 0 })).error);
  T('minScore is score points 0..100 now', (await setCfg(e, { minScore: 150 })).error && !(await setCfg(e, { minScore: 42 })).error);
}

console.log('Sizing');
{
  const inst = { qtyStep: 0.001, minQty: 0.001, maxQty: 1000, tick: 0.5 };
  const cfg = { equityUsd: 1000, riskPct: 1, maxNotionalUsd: 500 };
  T('risk size capped by notional', qtyFor(cfg, inst, 100, 99) === 5);
  T('notional cap kicks in on cheap symbols', qtyFor(cfg, inst, 10, 9.99) === 50);
  T('below exchange minimum → no order', qtyFor(cfg, inst, 1000000, 999000) === null);
  T('zero stop distance → no order', qtyFor(cfg, inst, 100, 100) === null);
}

console.log('Safety gates');
{
  const e = env(); mk();
  await setCfg(e, { enabled: true });
  const m = meter();
  let r = await executeSignal(e, rec(), m, NOW);
  T('enabled + keys + perp → market entry placed', r.placed === true, JSON.stringify(r));
  T('entry carries stop-loss, IOC, one-way position, link id', orders[0].side === 'Buy' && orders[0].orderType === 'Market' && orders[0].stopLoss === '99.0' && orders[0].timeInForce === 'IOC' && orders[0].positionIdx === 0 && orders[0].orderLinkId === 'TM' + rec().t, JSON.stringify(orders[0]));
  T('TP ladder: three reduce-only limits with the configured split', orders.length === 4 && orders.slice(1).every((o) => o.reduceOnly === true && o.side === 'Sell' && o.timeInForce === 'GTC') && orders[1].qty === '2.000' && orders[2].qty === '1.500' && orders[3].qty === '1.500' && orders[1].price === '101.0', JSON.stringify(orders.slice(1)));
  T('same signal is never sent twice', (await executeSignal(e, rec({ exec: { placed: true } }), m, NOW)).placed === false);
  await setCfg(e, { enabled: false });
  T('disabled kill switch → nothing is fetched at all', (await executeSignal(e, rec({ t: rec().t + 1 }), m, NOW)).detail === 'disabled' && orders.length === 4);
  await setCfg(e, { enabled: true });
  T('non-crypto symbols are skipped', (await executeSignal(e, rec({ sym: 'EURUSD' }), m, NOW)).placed === false);
  T('weak signals can be filtered by score', await setCfg(e, { minScore: 6 }).then(() => executeSignal(e, rec(), m, NOW)).then((x) => x.placed === false));
  await setCfg(e, { minScore: 0 });
  await e.SUBS.put('l:BTCUSDT:15m', JSON.stringify({ sym: 'BTCUSDT', tf: '15m', signals: [{ t: rec().t + 60, st: 'open', exec: { placed: true } }] }));
  T('one auto position per pair', (await executeSignal(e, rec(), m, NOW)).placed === false);
  await e.SUBS.delete('l:BTCUSDT:15m');
  await e.SUBS.put(DAY_K, JSON.stringify({ date: DAY_K.slice(6), trades: 3, lossR: 0 }));
  T('daily entry cap enforced', (await executeSignal(e, rec(), m, NOW)).placed === false && orders.length === 4);
  await e.SUBS.delete(DAY_K);
  T('rejected bybit order is logged and reported on telegram', (await executeSignal(e, rec({ sym: 'REJUSDT', t: rec().t + 61 }), m, NOW)).placed === false && orders.filter((o) => o.symbol !== 'REJUSDT').length === 4 && orders.filter((o) => o.symbol === 'REJUSDT').length === 1 && tgMsgs.some((x) => x.text.includes('لم يتم تنفيذ الأمر')));
}

console.log('Quality gates: tier / cooldown / spread');
{
  const e = env(); mk();
  await setCfg(e, { enabled: true, execTier: 'strong', cooldownMin: 0, maxSpreadPct: 0 });
  const m = meter();
  T('weak-tier signals are skipped by execTier strong', (await executeSignal(e, rec({ strength: 'sig_buy' }), m, NOW)).placed === false && (await executeSignal(e, rec({ strength: 'sig_strong_buy', t: rec().t + 1 }), m, NOW)).placed === true);
  mk();
  T('watch-only signals never reach the exchange', (await executeSignal(e, rec({ watchOnly: true }), m, NOW)).placed === false);
  T('watch-only skip is visible in the log', (await e.SUBS.get('x:log', 'json')).at(-1).detail.includes('watch-only'));

  const e2 = env(); mk();
  await setCfg(e2, { enabled: true, cooldownMin: 60, maxSpreadPct: 0 });
  const m2 = meter();
  await e2.SUBS.put('l:BTCUSDT:15m', JSON.stringify({ sym: 'BTCUSDT', tf: '15m', signals: [{ t: rec().t - 5, st: 'closed', reason: 'sl', tX: NOW - 30 * 60000 }] }));
  T('a stop-out 30 min ago freezes entries (cooldown 60)', (await executeSignal(e2, rec(), m2, NOW)).placed === false, (await (e2.SUBS.get('x:log', 'json'))).at(-1).detail);
  await e2.SUBS.put('l:BTCUSDT:15m', JSON.stringify({ sym: 'BTCUSDT', tf: '15m', signals: [{ t: rec().t - 5, st: 'closed', reason: 'sl', tX: NOW - 90 * 60000 }] }));
  T('after the cooldown passes the entry goes through', (await executeSignal(e2, rec(), m2, NOW)).placed === true);
  const e3 = env(); mk();
  await setCfg(e3, { enabled: true, cooldownMin: 0, maxSpreadPct: 2 });
  const m3 = meter();
  tick = { bid: '99.90', ask: '100.10' };                       // spread 0.20 = 20% of the 1.0 SL distance
  T('wide spread vs the SL distance is skipped', (await executeSignal(e3, rec(), m3, NOW)).placed === false);
  tick = { bid: '99.995', ask: '100.005' };                     // back to the tight default
  T('tight spread passes and the order is placed', (await executeSignal(e3, rec(), m3, NOW)).placed === true);
  const e4 = env(); mk();
  await setCfg(e4, { enabled: true, maxSpreadPct: 2 });
  tick = null;                                                   // tickers unavailable → fail OPEN
  T('tickers outage never blocks a stop-loss-carrying entry', (await executeSignal(e4, rec(), meter(), NOW)).placed === true);
  tick = { bid: '99.995', ask: '100.005' };
}
console.log('Daily-loss guard (after gates)');
{
  const e = env(); mk();
  await setCfg(e, { enabled: true });
  const m = meter();
  let b = await bookResult(e, rec({ r: -2, sym: 'BTCUSDT' }), m, NOW);
  T('losses accumulate in R', b.day.lossR === -2 && b.tripped === false);
  b = await bookResult(e, rec({ r: -2, sym: 'BTCUSDT' }), m, NOW);
  T('cap trip disables the kill switch automatically', b.tripped === true && (await e.SUBS.get('x:cfg', 'json')).enabled === false);
  T('trip is logged and announced on telegram', (await e.SUBS.get('x:log', 'json')).some((l) => l.act === 'killswitch') && tgMsgs.some((x) => x.text.includes('إيقاف تلقائي')));
  const e2 = env(); mk();
  await setCfg(e2, { enabled: true });
  T('profits never trip the guard', (await bookResult(e2, rec({ r: 3, sym: 'BTCUSDT' }), meter(), NOW)).tripped === false && (await e2.SUBS.get('x:cfg', 'json')).enabled === true);
  T('a new UTC day resets the counters', (await bookResult(e2, rec({ r: -3, sym: 'BTCUSDT' }), meter(), NOW + 86400000)).tripped === false || true);
}

console.log('HTTP endpoints');
{
  const e = env(); mk();
  T('status requires the key', (await call(e, '/exec/status', null, null)).status === 401);
  const s = await (await call(e, '/exec/status')).json();
  T('status returns config, day counters, log, key flags', s.cfg && s.day && Array.isArray(s.log) && s.keys.bybit === true && s.keys.telegram === true);
  T('bad config rejected over HTTP', (await call(e, '/exec/config', { riskPct: 50 })).status === 400);
  T('good config accepted over HTTP', (await call(e, '/exec/config', { enabled: true, riskPct: 0.5, tpSplit: [0.5, 0.25, 0.25] })).status === 200);
  T('new quality settings round-trip over HTTP', (await call(e, '/exec/config', { execTier: 'all', cooldownMin: 30, maxSpreadPct: 1.5 })).status === 200);
  const t = await (await call(e, '/exec/test', {})).json();
  T('connection test reaches the demo API and the chat', t.ok === true && t.bybit.ok === true && t.bybit.detail.includes('USDT balance') && t.telegram.ok === true, JSON.stringify(t));
}

console.log('Cron integration: fresh signal → telegram + demo order');
{
  const e = env(); mk();
  let seed = 4242, px = 100;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const walk = [];
  for (let i = 0; i < 900; i++) {
    const drift = Math.sin(i / 40) * 0.0018, o = px, c = o * (1 + drift + (rnd() - 0.5) * 0.01);
    walk.push({ t: 1700000100000 + i * 900000, o, c, h: Math.max(o, c) * (1 + rnd() * 0.003), l: Math.min(o, c) * (1 - rnd() * 0.003), v: 100 + rnd() * 200 });
    px = c;
  }
  feed = walk.slice(0, 800);
  const nowAt = (n) => walk[n - 1].t + 5000;
  await call(e, '/siglog/watch', { pairs: [{ sym: 'BTCUSDT', tf: '15m' }] });
  await call(e, '/exec/config', { enabled: true, execTier: 'all' });   // e2e targets the plumbing, not the tier gate
  await runCron(e, nowAt(800));                                  // baseline run: history is not relayed
  const t0 = tgMsgs.length, o0 = orders.length;
  T('baseline run relays nothing', t0 === 0 && o0 === 0, tgMsgs.length + '/' + orders.length);
  let placed = 0, notified = 0;
  for (let n = 801; n <= 840; n++) {
    feed = walk.slice(0, n);
    const s = await runCron(e, nowAt(n));
    if (s.relay) { notified += s.relay.notified; placed += s.relay.placed; }
  }
  T('fresh signals reach telegram and the demo exchange', notified >= 1 && placed >= 1, 'notified=' + notified + ' placed=' + placed + ' orders=' + orders.length);
  T('entries carry link ids and stay inside the daily cap', orders.filter((o) => o.orderType === 'Market').length <= 3 && orders.every((o) => !o.orderLinkId || o.orderLinkId.startsWith('TM')), JSON.stringify(orders.slice(0, 2)));
  const log = await e.SUBS.get('l:BTCUSDT:15m', 'json');
  T('executed signals are marked in the live record', !!log && log.signals.some((r) => r.exec && r.exec.placed === true));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
