/* Offline tests: encryption against the reference http_ece, VAPID signature, and a
   full sync → cron → push round trip with a fake KV, Binance and push service.   */
import { createECDH, webcrypto as crypto } from 'node:crypto';
import { createRequire } from 'node:module';
const ece = createRequire(import.meta.url)('http_ece');
import { encryptPayload, vapidHeader, b64u } from '../src/webpush.js';
import worker, { handleRequest, runCron } from '../src/index.js';

let pass = 0, fail = 0;
const T = (name, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok ? '' : ' — ' + (extra || ''))); };

/* ---- a subscriber (browser side) ---- */
const ua = createECDH('prime256v1'); ua.generateKeys();
const authSecret = crypto.getRandomValues(new Uint8Array(16));
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/test-device-1', keys: { p256dh: b64u.enc(ua.getPublicKey()), auth: b64u.enc(authSecret) } };
const decrypt = (buf) => ece.decrypt(Buffer.from(buf), { version: 'aes128gcm', privateKey: ua, authSecret: Buffer.from(authSecret) }).toString();

/* ---- VAPID keys ---- */
const vk = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const vpub = new Uint8Array(await crypto.subtle.exportKey('raw', vk.publicKey));
const env = { VAPID_PUBLIC: b64u.enc(vpub), VAPID_PRIVATE: (await crypto.subtle.exportKey('jwk', vk.privateKey)).d, VAPID_SUBJECT: 'mailto:t@example.com', PUSH_KEY: 'secret-key', ALLOWED_ORIGIN: 'https://app.example' };

console.log('Web Push primitives');
{
  const msg = JSON.stringify({ title: 'عنوان ✓', body: 'BUY @ 100.00' });
  const out = await encryptPayload(sub, msg);
  T('payload decrypts with the reference implementation (RFC 8291)', decrypt(out) === msg);
  const h = await vapidHeader(sub.endpoint, env);
  const [, jwt, k] = h.match(/^vapid t=([^,]+), k=(.+)$/) || [];
  const [hd, bd, sg] = (jwt || '..').split('.');
  const okSig = jwt && await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, vk.publicKey, b64u.dec(sg), new TextEncoder().encode(hd + '.' + bd));
  const claims = jwt ? JSON.parse(Buffer.from(bd, 'base64url')) : {};
  T('VAPID JWT signature verifies', okSig === true);
  T('VAPID claims: audience, subject, expiry', claims.aud === 'https://fcm.googleapis.com' && claims.sub === 'mailto:t@example.com' && claims.exp > Date.now() / 1000 && k === env.VAPID_PUBLIC);
}

/* ---- fakes ---- */
class KV {
  constructor() { this.m = new Map(); this.puts = 0; }
  async get(k, t) { const v = this.m.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); }
  async put(k, v) { this.m.set(k, v); this.puts++; }
  async delete(k) { this.m.delete(k); }
  async list({ prefix }) { return { keys: [...this.m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; }
}
let seed = 7919, px = 100;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const walk = [];
for (let i = 0; i < 700; i++) { const o = px, c = o * (1 + (rnd() - 0.5) * 0.012); walk.push({ t: 1700000100000 + i * 900000, o, c, h: Math.max(o, c) * (1 + rnd() * 0.003), l: Math.min(o, c) * (1 - rnd() * 0.003), v: 100 + rnd() * 200 }); px = c; }
let feed = walk.slice(0, 600), pushes = [], pushStatus = 201, binanceHits = 0;
let relayHits = 0, yFeed = walk.slice(0, 600).map((k) => ({ ...k }));
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.startsWith('https://data-api.binance.vision/api/v3/klines')) { binanceHits++; return new Response(JSON.stringify(feed.map((k) => [k.t, k.o, k.h, k.l, k.c, k.v])), { status: 200 }); }
  if (url.startsWith('https://yahoo-relay.waeldev.workers.dev/?q=')) {
    relayHits++;
    const q = decodeURIComponent(url.slice('https://yahoo-relay.waeldev.workers.dev/?q='.length));
    if (!/^https:\/\/query[12]\.finance\.yahoo\.com\/v8\/finance\/chart\//.test(q)) return new Response(JSON.stringify({ chart: { result: null, error: 'forbidden' } }), { status: 403 });
    return new Response(JSON.stringify({ chart: { result: [{ meta: { currency: 'USD' }, timestamp: yFeed.map((k) => Math.floor(k.t / 1000)), indicators: { quote: [{ open: yFeed.map((k) => k.o), high: yFeed.map((k) => k.h), low: yFeed.map((k) => k.l), close: yFeed.map((k) => k.c), volume: yFeed.map((k) => k.v) }] } }], error: null } }), { status: 200 });
  }
  if (url.startsWith('https://fcm.googleapis.com/')) { pushes.push({ url, headers: init.headers, body: init.body }); return new Response('', { status: pushStatus }); }
  throw new Error('unexpected fetch ' + url);
};
const call = (path, body, key = 'secret-key', origin = 'https://app.example') => handleRequest(new Request('https://push.example' + path, { method: 'POST', headers: { 'content-type': 'application/json', Origin: origin, ...(key ? { 'X-TM-Key': key } : {}) }, body: JSON.stringify(body) }), env);
const mk = () => { env.SUBS = new KV(); pushes = []; pushStatus = 201; };
const A = (o) => ({ id: 'a1', sym: 'BTCUSDT', tf: '15m', type: 'price_above', params: { price: 1 }, cooldown: 5, label: 'Alert — BTCUSDT', active: true, meta: { src: 'binance', digits: 2 }, ...o });

console.log('HTTP API');
{
  mk();
  T('unauthorized without key', (await call('/sync', { subscription: sub, alerts: [] }, null)).status === 401);
  T('unauthorized with wrong key', (await call('/sync', { subscription: sub, alerts: [] }, 'nope')).status === 401);
  T('rejects a push endpoint that is not a known push service', (await call('/sync', { subscription: { ...sub, endpoint: 'https://evil.example/x' }, alerts: [] })).status === 400);
  const r = await call('/sync', { subscription: sub, alerts: [A({}), A({ id: 'a2', type: 'script' }), A({ id: 'a3', meta: { src: 'yahoo' } })] });
  const j = await r.json();
  T('sync stores subscription; flags unsupported alerts', r.status === 200 && j.count === 3 && j.unsupported.join() === 'a2,a3', JSON.stringify(j));
  T('CORS only for the configured origin', r.headers.get('Access-Control-Allow-Origin') === 'https://app.example' && (await call('/sync', { subscription: sub, alerts: [] }, 'secret-key', 'https://evil.example')).headers.get('Access-Control-Allow-Origin') === 'null');
  const t = await call('/test', { endpoint: sub.endpoint });
  const p = pushes.at(-1);
  T('test push is delivered and decrypts', t.status === 200 && JSON.parse(decrypt(p.body)).tag === 'test');
  T('push headers: VAPID, aes128gcm, TTL', /^vapid t=/.test(p.headers.Authorization) && p.headers['Content-Encoding'] === 'aes128gcm' && p.headers.TTL);
  for (let i = 0; i < 5; i++) await call('/sync', { subscription: { ...sub, endpoint: sub.endpoint + i }, alerts: [] });
  T('device limit enforced', (await call('/sync', { subscription: { ...sub, endpoint: sub.endpoint + 'x' }, alerts: [] })).status === 429);
}

console.log('Cron');
{
  mk(); feed = walk.slice(0, 600);
  const last = feed.at(-1).c;
  await call('/sync', { subscription: sub, alerts: [A({ params: { price: last * 0.9 } }), A({ id: 'b', type: 'price_below', params: { price: last * 1.1 } , cooldown: 1 })] });
  let s = await runCron(env, 1e12);
  T('price alerts fire and are pushed', s.fired === 2 && s.sent === 2 && pushes.length === 2, JSON.stringify(s));
  const body = JSON.parse(decrypt(pushes[0].body));
  T('payload has title, body, tag', body.title === 'Alert — BTCUSDT' && /> /.test(body.body) && body.tag === 'a1');
  pushes = []; s = await runCron(env, 1e12 + 30000);
  T('cooldown: nothing re-sent', pushes.length === 0 && s.fired === 0);
  s = await runCron(env, 1e12 + 3600000);
  T('stays quiet while the condition holds (not re-armed)', pushes.length === 0);
  feed = [...walk.slice(0, 599), { ...walk[599], c: last * 0.8, l: last * 0.79 }];
  await runCron(env, 1e12 + 7200000);
  feed = walk.slice(0, 600);
  s = await runCron(env, 1e12 + 10800000);
  T('re-arms after the condition clears, then fires again', pushes.some((p) => JSON.parse(decrypt(p.body)).tag === 'a1'));
}
{
  mk(); pushes = [];
  const last = walk[599].c;
  await call('/sync', { subscription: sub, alerts: [A({ params: { price: last * 0.9 } })] });
  pushStatus = 503; let s = await runCron(env, 2e12);
  T('transient push failure is retried next minute', s.sent === 0);
  pushStatus = 201; s = await runCron(env, 2e12 + 60000);
  T('…and delivered once the push service recovers', s.sent === 1, JSON.stringify(s));
  pushStatus = 410; await call('/sync', { subscription: sub, alerts: [A({ id: 'z', params: { price: last * 0.9 } })] });
  s = await runCron(env, 3e12);
  T('expired subscription (410) is removed', s.removed === 1 && (await env.SUBS.list({ prefix: 's:' })).keys.length === 0);
}
{
  mk();
  /* signal alert: silent first, then exactly one push per new confirmed signal */
  const engine = await import('../src/engine.generated.js');
  const sg = engine.computeSignals(walk.slice(0, 700), 'BTCUSDT', '15m', 2).filter((z) => z.i >= 200 && z.i < 650)[0];
  await call('/sync', { subscription: sub, alerts: [A({ id: 'sig', type: 'signal', params: {}, label: 'Signal — BTCUSDT' })] });
  feed = walk.slice(0, sg.i + 1);
  await runCron(env, 4e12);
  T('signal alert does not fire for history', pushes.length === 0);
  feed = walk.slice(0, sg.i + 2);
  await runCron(env, 4e12 + 6 * 60000);
  const m = pushes.length === 1 && JSON.parse(decrypt(pushes[0].body));
  T('signal alert fires once on a new confirmed signal', m && /^(BUY|SELL) @ /.test(m.body) && /TP1/.test(m.body), JSON.stringify(m));
  await runCron(env, 4e12 + 12 * 60000);
  T('…and not again for the same signal', pushes.length === 1);
  { const n = env.SUBS.puts; await runCron(env, 4e12 + 18 * 60000); T('no KV write when nothing changed', env.SUBS.puts === n, env.SUBS.puts + ' vs ' + n); }
}
{
  mk(); binanceHits = 0;
  await call('/sync', { subscription: sub, alerts: [A({ id: 'x1', params: { price: 1e9 } }), A({ id: 'x2', type: 'price_below', params: { price: 1 } }), A({ id: 'x3', type: 'rsi_above', params: { level: 99 } })] });
  await runCron(env, 5e12);
  T('one Binance request per symbol/timeframe', binanceHits === 1, String(binanceHits));
}
console.log('Yahoo alerts (server-side stocks / gold / FX)');
{
  const al = await import('../src/alerts.js');
  const YQ = 'https://query1.finance.yahoo.com/v8/finance/chart/XAUUSD%3DF?interval=15m&range=60d&includePrePost=false';
  T('yahoo URL whitelist: canonical rebuild, extra params dropped', al.yahooUrlOf({ meta: { yq: 'https://query2.finance.yahoo.com/v8/finance/chart/%5EGSPC?interval=1h&range=6mo&includePrePost=false&evil=1' } }) === 'https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?interval=1h&range=6mo&includePrePost=false');
  T('yahoo URL whitelist: foreign host and bogus interval rejected', al.yahooUrlOf({ meta: { yq: 'https://evil.example/x?interval=15m&range=60d' } }) == null && al.yahooUrlOf({ meta: { yq: YQ.replace('interval=15m', 'interval=999x') } }) == null);
  mk(); pushes = []; relayHits = 0;
  const last = walk[599].c;
  const r = await call('/sync', { subscription: sub, alerts: [
    A({ id: 'y1', sym: 'XAUUSD', type: 'price_above', params: { price: last * 0.9 }, label: 'Alert — XAUUSD', meta: { src: 'yahoo', digits: 2, yq: YQ } }),
    A({ id: 'y2', sym: 'AAPL', tf: '45m', type: 'price_above', params: { price: 1 }, meta: { src: 'yahoo', digits: 2, yq: 'https://query1.finance.yahoo.com/v8/finance/chart/AAPL?interval=15m&range=60d&includePrePost=false', yag: 3 } }),
    A({ id: 'y3', sym: 'EVIL', type: 'price_above', params: { price: 1 }, meta: { src: 'yahoo', digits: 2, yq: 'https://evil.example/x?interval=15m&range=60d' } }),
  ] });
  const j = await r.json();
  T('yahoo alerts sync: gold + aggregated TF accepted, bad URL flagged', j.count === 3 && !j.unsupported.includes('y1') && !j.unsupported.includes('y2') && j.unsupported.join() === 'y3', JSON.stringify(j));
  yFeed = walk.slice(0, 600).map((k) => ({ ...k }));
  const s = await runCron(env, 6e12);
  T('yahoo alert evaluated via the relay and pushed', s.fired >= 1 && pushes.some((p) => JSON.parse(decrypt(p.body)).tag === 'y1') && relayHits >= 1, JSON.stringify(s) + ' relayHits=' + relayHits);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
