/* local harness: the real Worker code behind http://localhost:8787 with a fake KV, Binance and push service */
import http from 'node:http';
import { createECDH, webcrypto as crypto } from 'node:crypto';
import { createRequire } from 'node:module';
import { handleRequest, runCron } from '../src/index.js';
import { b64u } from '../src/webpush.js';
const ece = createRequire(import.meta.url)('http_ece');
const ua = createECDH('prime256v1'); ua.generateKeys();
const authSecret = crypto.getRandomValues(new Uint8Array(16));
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-device', keys: { p256dh: b64u.enc(ua.getPublicKey()), auth: b64u.enc(authSecret) } };
const vk = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const env = { VAPID_PUBLIC: b64u.enc(new Uint8Array(await crypto.subtle.exportKey('raw', vk.publicKey))), VAPID_PRIVATE: (await crypto.subtle.exportKey('jwk', vk.privateKey)).d, PUSH_KEY: 'e2e-key', ALLOWED_ORIGIN: 'http://localhost:8765',
  SUBS: new (class { m = new Map(); async get(k, t) { const v = this.m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; } async put(k, v) { this.m.set(k, v); } async delete(k) { this.m.delete(k); } async list({ prefix }) { return { keys: [...this.m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; } })() };
const pushes = [];
const candles = Array.from({ length: 300 }, (_, i) => { const c = 100 + Math.sin(i / 9) * 5; return [1700000000000 + i * 900000, c, c + 1, c - 1, c, 100]; });
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.includes('binance.vision')) return new Response(JSON.stringify(candles));
  if (url.startsWith('https://fcm.googleapis.com/')) { pushes.push(JSON.parse(ece.decrypt(Buffer.from(init.body), { version: 'aes128gcm', privateKey: ua, authSecret: Buffer.from(authSecret) }).toString())); return new Response('', { status: 201 }); }
  throw new Error('unexpected ' + url);
};
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const url = 'http://localhost:8787' + req.url;
  if (req.url === '/__sub') { res.setHeader('access-control-allow-origin', '*'); return res.end(JSON.stringify(sub)); }
  if (req.url === '/__cron') { const s = await runCron(env); res.setHeader('access-control-allow-origin', '*'); return res.end(JSON.stringify({ s, pushes })); }
  const r = await handleRequest(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log('ready'));
