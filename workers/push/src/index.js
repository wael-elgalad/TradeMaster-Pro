/* ============================================================
   TRADEMASTER PRO — push server (Cloudflare Worker + Cron)
   Evaluates the alerts you enable "Push" on, every minute, and
   sends a Web Push notification to your phone — even when the
   app is closed. Single-user design, protected by PUSH_KEY.

   Endpoints (all JSON):
     GET  /health        → { ok }
     GET  /vapid         → { key }                  VAPID public key
     POST /sync          → save subscription + alerts  (X-TM-Key)
     POST /unsubscribe   → delete subscription          (X-TM-Key)
     POST /test          → send a test notification     (X-TM-Key)
     GET  /siglog        → live signal record + statistics (per factor / timeframe / symbol / combo) (X-TM-Key)
     POST /siglog/watch  → choose the pairs to record       (X-TM-Key)
     POST /siglog/config → custom TP ladder in R (r1<r2<r3) / stop-loss ATR multiple (atr)  (X-TM-Key)
     GET  /exec/status   → auto-execution config, day counters, log (X-TM-Key)
     POST /exec/config   → set auto-execution config / kill switch (X-TM-Key)
     POST /exec/test     → verify Bybit (demo) + Telegram connectivity (X-TM-Key)

   Telegram relay: every fresh confirmed signal is also sent to a
   Telegram chat in a copy-ready format (TELEGRAM_BOT_TOKEN +
   TELEGRAM_CHAT_ID secrets), and once per ISO week a digest of the
   closed signal record goes to the same chat. If Bybit keys are set
   AND execution is enabled in /exec/config, the signal is additionally
   executed on the Bybit DEMO/testnet API — never on live trading.
   ============================================================ */
import { sendPush, b64u } from './webpush.js';
import { evaluate, fetchSeries, supported } from './alerts.js';
import { setWatch, runSigLog, report, weeklyReport, setTpCfg, setSlCfg } from './siglog.js';
import { executeSignal, bookResult, getCfg, setCfg, testBybit, status as execStatus } from './exec.js';
import { tgConfigured, sendTelegram, formatSignal, suggestQty } from './telegram.js';

const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//i;
const MAX_SUBS = 5, MAX_ALERTS = 40, MAX_SERIES = 25;

const json = (o, status, cors) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json', ...cors } });

function corsFor(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = !allowed.length || allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? (allowed.length ? origin : '*') : 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-TM-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

async function sha(s) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, '0')).join(''); }
async function authed(request, env) {
  const k = request.headers.get('X-TM-Key') || '';
  if (!env.PUSH_KEY || !k) return false;
  return (await sha(k)) === (await sha(env.PUSH_KEY)); // equal-length digests
}
const subKey = async (endpoint) => 's:' + (await sha(endpoint)).slice(0, 32);

function cleanAlert(a) {
  if (!a || typeof a.id !== 'string' || typeof a.sym !== 'string' || typeof a.tf !== 'string' || typeof a.type !== 'string') return null;
  const p = a.params || {}, m = a.meta || {};
  const meta = { src: (m.src === 'binance' || m.src === 'yahoo') ? m.src : 'other', digits: Math.min(8, Math.max(0, +m.digits || 2)) };
  /* Yahoo alerts carry the chart URL the app built with its own provider code;
     the server re-validates it against a whitelist before any fetch happens */
  if (m.src === 'yahoo' && typeof m.yq === 'string') {
    meta.yq = m.yq.slice(0, 500);
    const yag = Math.round(+m.yag || 1);
    if (yag > 1 && yag <= 60) meta.yag = yag;
  }
  return {
    id: a.id.slice(0, 40), sym: a.sym.toUpperCase().slice(0, 20), tf: a.tf.slice(0, 4), type: a.type.slice(0, 20),
    params: { price: +p.price || 0, pct: +p.pct || 0, level: +p.level || 0, mult: +p.mult || 0 },
    cooldown: Math.min(1440, Math.max(1, +a.cooldown || 5)), note: String(a.note || '').slice(0, 80),
    label: String(a.label || '').slice(0, 120), active: a.active !== false,
    meta
  };
}
const sig = (a) => JSON.stringify([a.sym, a.tf, a.type, a.params]);

export async function handleRequest(request, env) {
  const cors = corsFor(request, env), url = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (url.pathname === '/health') return json({ ok: true }, 200, cors);
  if (url.pathname === '/vapid') return json({ key: env.VAPID_PUBLIC || null }, 200, cors);
  if (url.pathname === '/siglog' && request.method === 'GET') {
    if (!(await authed(request, env))) return json({ error: 'unauthorized' }, 401, cors);
    return json(await report(env), 200, cors);
  }
  if (url.pathname === '/exec/status' && request.method === 'GET') {
    if (!(await authed(request, env))) return json({ error: 'unauthorized' }, 401, cors);
    return json(await execStatus(env), 200, cors);
  }
  if (request.method !== 'POST') return json({ error: 'not found' }, 404, cors);
  if (!(await authed(request, env))) return json({ error: 'unauthorized' }, 401, cors);
  let body; try { body = await request.json(); } catch (e) { return json({ error: 'bad json' }, 400, cors); }

  if (url.pathname === '/sync') {
    const sub = body.subscription;
    if (!sub || !PUSH_HOSTS.test(sub.endpoint || '') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json({ error: 'bad subscription' }, 400, cors);
    const key = await subKey(sub.endpoint);
    const old = await env.SUBS.get(key, 'json');
    if (!old) { const n = (await env.SUBS.list({ prefix: 's:' })).keys.length; if (n >= MAX_SUBS) return json({ error: 'too many devices' }, 429, cors); }
    const alerts = (Array.isArray(body.alerts) ? body.alerts : []).slice(0, MAX_ALERTS).map(cleanAlert).filter(Boolean);
    const state = {};
    for (const a of alerts) {
      const prev = old && old.state && old.state[a.id];
      const same = old && old.alerts && old.alerts.find((x) => x.id === a.id && sig(x) === sig(a));
      state[a.id] = same && prev ? prev : { armed: true, lastFired: 0 };
    }
    const sens = ['low', 'med', 'high'].includes(body.sens) ? body.sens : 'med';
    await env.SUBS.put(key, JSON.stringify({ sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, alerts, state, sens, updated: Date.now() }));
    return json({ ok: true, count: alerts.length, unsupported: alerts.filter((a) => a.active && !supported(a)).map((a) => a.id) }, 200, cors);
  }
  if (url.pathname === '/siglog/watch') {
    const r = await setWatch(env, Array.isArray(body.pairs) ? body.pairs : []);
    return json(r, r.error ? 400 : 200, cors);
  }
  if (url.pathname === '/siglog/config') {
    const r = body.atr !== undefined ? await setSlCfg(env, body) : await setTpCfg(env, body);
    return json(r, r.error ? 400 : 200, cors);
  }
  if (url.pathname === '/exec/config') {
    const r = await setCfg(env, body);
    return json(r, r.error ? 400 : 200, cors);
  }
  if (url.pathname === '/exec/test') {
    const meter = { n: 0, max: 1e9 };
    const cfg = await getCfg(env);
    const bybit = (env.BYBIT_API_KEY && env.BYBIT_API_SECRET) ? await testBybit(env, cfg, meter) : { ok: false, detail: 'Bybit API keys are not set' };
    const telegram = tgConfigured(env) ? await sendTelegram(env, 'اختبار اتصال من TRADEMASTER PRO — لو بتشوف الرسالة دي يبقى بوت التليجرام شغال.') : { ok: false, skipped: true, detail: 'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID are not set' };
    return json({ ok: bybit.ok && (telegram.ok || telegram.skipped), bybit, telegram }, bybit.ok ? 200 : 502, cors);
  }
  if (url.pathname === '/unsubscribe') {
    if (body.endpoint) await env.SUBS.delete(await subKey(body.endpoint));
    return json({ ok: true }, 200, cors);
  }
  if (url.pathname === '/test') {
    const rec = body.endpoint && (await env.SUBS.get(await subKey(body.endpoint), 'json'));
    if (!rec) return json({ error: 'not subscribed' }, 404, cors);
    const r = await sendPush(rec.sub, { title: 'TRADEMASTER PRO', body: body.text || 'Push notifications work ✓', tag: 'test', url: './' }, env);
    return json({ ok: r.ok, status: r.status }, r.ok ? 200 : 502, cors);
  }
  return json({ error: 'not found' }, 404, cors);
}

/* Telegram relay + optional Bybit demo execution for every fresh signal,
   and the daily-loss guard for every closed auto-executed one. Runs after
   the record is safely written; failures are logged, never thrown. */
async function relay(env, fresh, closedExec, now, meter) {
  const out = { notified: 0, placed: 0, closed: 0, killed: false };
  if (fresh.length) {
    const cfg = await getCfg(env);
    for (const rec of fresh) {
      if (tgConfigured(env)) {
        meter.n++;
        const r = await sendTelegram(env, formatSignal(rec, rec.sym, rec.tf, suggestQty(cfg, rec))).catch((e) => ({ ok: false, err: e.message }));
        if (r.ok) out.notified++;
      }
      if (meter.n + 8 < meter.max && !rec.watchOnly) {    // an order needs ~6 subrequests: keep inside the budget; watch-only signals are never executed
        try { const e = await executeSignal(env, rec, meter, now); if (e.placed) out.placed++; }
        catch (err) { console.log('exec ' + rec.sym + ': ' + err.message); }
      }
    }
  }
  for (const c of closedExec) {
    out.closed++;
    try { const b = await bookResult(env, c, meter, now); if (b.tripped) out.killed = true; }
    catch (err) { console.log('book ' + (c.sym || '') + ': ' + err.message); }
  }
  return out;
}

/* ---------------- cron: runs every minute ---------------- */
export async function runCron(env, now = Date.now()) {
  /* Cloudflare's free plan allows 50 subrequests (KV + fetch) per run: count them */
  const meter = { n: 0, max: +env.SUBREQUEST_BUDGET || 45 };
  const keys = (await env.SUBS.list({ prefix: 's:' })).keys.map((k) => k.name); meter.n++;
  const recs = [];
  for (const name of keys) { const v = await env.SUBS.get(name, 'json'); meter.n++; if (v) recs.push({ name, v }); }

  const want = new Map();
  for (const { v } of recs) for (const a of v.alerts) {
    if (!a.active || !supported(a)) continue;
    const st = v.state[a.id] || {};
    if (st.lastFired && now - st.lastFired < a.cooldown * 60000) continue;
    const k = a.sym + '|' + a.tf;
    if (!want.has(k)) want.set(k, a);   /* keep one alert per pair: it carries the yahoo URL if any */
  }
  /* one fetch per symbol/timeframe per run — the siglog below reuses the cached
     series instead of hitting Binance/Yahoo again for the same pair */
  const series = new Map(), runCache = new Map();
  const getSeries = async (sym, tf, a) => {
    const k = sym + '|' + tf;
    if (runCache.has(k)) return runCache.get(k);
    meter.n++;
    const bars = await fetchSeries(sym, tf, a);
    runCache.set(k, bars);
    return bars;
  };
  await Promise.all([...want.keys()].slice(0, MAX_SERIES).map(async (k) => {
    const [sym, tf] = k.split('|');
    try { series.set(k, await getSeries(sym, tf, want.get(k))); } catch (e) { console.log('series ' + k + ': ' + e.message); }
  }));

  const stats = { subs: recs.length, fired: 0, sent: 0, removed: 0 };
  for (const { name, v } of recs) {
    let dirty = false, dead = false;
    for (const a of v.alerts) {
      if (!a.active || !supported(a)) continue;
      const st = v.state[a.id] || (v.state[a.id] = { armed: true, lastFired: 0 });
      if (st.lastFired && now - st.lastFired < a.cooldown * 60000) continue;
      const candles = series.get(a.sym + '|' + a.tf);
      if (!candles) continue;
      let res;
      try { res = evaluate(a, candles, st, v.sens); } catch (e) { console.log('eval ' + a.id + ': ' + e.message); continue; }
      if (st.dirty) { delete st.dirty; dirty = true; }
      if (res.hit && (st.armed || a.type === 'signal')) {
        const before = { ...st };
        st.armed = false; st.lastFired = now; if (res.seenT != null) st.seenT = res.seenT; dirty = true; stats.fired++;
        meter.n++;
        const r = await sendPush(v.sub, { title: a.label || a.sym + ' ' + a.type, body: res.desc + (a.note ? ' — ' + a.note : ''), tag: a.id, url: './', t: now }, env).catch((e) => ({ ok: false, status: 0, err: e.message }));
        if (r.ok) stats.sent++;
        else { console.log('push failed ' + r.status + ' ' + (r.err || '')); if (!r.gone) { Object.assign(st, before); stats.fired--; } } /* transient failure: try again next minute */
        if (r.gone) { dead = true; break; }
      } else if (!res.hit && !st.armed) { st.armed = true; dirty = true; }
    }
    if (dead) { await env.SUBS.delete(name); stats.removed++; meter.n++; }
    else if (dirty) { await env.SUBS.put(name, JSON.stringify(v)); meter.n++; }
  }
  /* live signal record: never lets a problem here affect the alerts above */
  try {
    stats.siglog = await runSigLog(env, now, meter, (sym, tf) => getSeries(sym, tf, null));
    if (stats.siglog.fresh.length || stats.siglog.closedExec.length) stats.relay = await relay(env, stats.siglog.fresh, stats.siglog.closedExec, now, meter);
  } catch (e) { console.log('siglog: ' + e.message); }
  /* weekly digest of the closed signal record — once per ISO week, only when
     Telegram is configured and the subrequest budget still has room */
  try {
    if (tgConfigured(env) && meter.n + 20 < meter.max) stats.weekly = await weeklyReport(env, now, (txt) => sendTelegram(env, txt), meter);
  } catch (e) { console.log('weekly: ' + e.message); }
  stats.subrequests = meter.n;
  return stats;
}

export default {
  fetch: (request, env) => handleRequest(request, env),
  scheduled: (event, env, ctx) => { ctx.waitUntil(runCron(env).then((s) => console.log('cron', JSON.stringify(s)))); }
};
