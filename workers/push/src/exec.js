/* ============================================================
   TRADEMASTER PRO — Bybit execution bridge (DEMO / TESTNET ONLY).
   Turns a fresh confirmed signal into a Bybit USDT-perpetual order:
   market entry carrying the signal's stop-loss, then a reduce-only
   limit ladder at TP1/TP2/TP3.

   Safety rules baked into this module:
   - there is no live-trading path at all: the base URL can only be
     the demo or the testnet host, and setCfg() rejects anything else;
   - nothing happens unless BYBIT_API_KEY / BYBIT_API_SECRET are set,
     the config is explicitly enabled, and the symbol is a USDT/USDC
     perpetual;
   - one auto position per pair: a pair that already has an open
     auto-executed signal is not re-entered (same rule the back-test
     and the live record use, so the evidence stays meaningful);
   - every order carries the signal time in orderLinkId, and a
     record marked exec.placed is never sent again;
   - per-day entry cap, per-trade notional cap, min-score filter,
     and a daily realized-loss cap in R that trips an automatic
     kill switch (config.enabled = false + a Telegram note);
   - quality gates: only strong-tier signals auto-execute by default,
     a cooldown after a stop-out keeps a pair frozen for a while,
     and a wide bid/ask spread vs the SL distance skips the entry;
   - watch-only signals (against the higher timeframe) never execute;
   - every decision (place / reject / skip / killswitch) is appended
     to an execution log in KV ('x:log').
   See README-EXEC-AR.md for setup.
   ============================================================ */
import { sendTelegram, formatExecNote, tgConfigured } from './telegram.js';

const BASE = { demo: 'https://api-demo.bybit.com', testnet: 'https://api-testnet.bybit.com' };
const RECV = '10000';

export const DEFAULT_CFG = {
  enabled: false,            // master switch — also tripped automatically by the daily-loss guard
  mode: 'demo',              // 'demo' | 'testnet'
  riskPct: 1,                // % of equity risked per trade (entry-to-stop distance)
  equityUsd: 1000,           // demo account size used for sizing
  maxNotionalUsd: 500,       // hard cap on one trade's position value
  maxTrades: 3,              // max entries per UTC day
  minScore: 0,               // skip signals weaker than this (score points, 0..100)
  execTier: 'strong',        // 'strong' → only sig_strong_buy/sig_strong_sell auto-execute; 'all' → every recorded signal
  cooldownMin: 60,           // after an SL on a pair, no new entry on it for this many minutes (0 = off)
  maxSpreadPct: 2,           // skip entry when the bid/ask spread exceeds this % of the SL distance (0 = off)
  maxDailyLossR: -3,         // realized R total that trips the automatic kill switch
  tpSplit: [0.4, 0.3, 0.3]   // position share closed at TP1 / TP2 / TP3
};

const CFG_KEY = 'x:cfg', LOG_KEY = 'x:log', LOG_MAX = 60;
const DAY = (now) => 'x:day:' + new Date(now).toISOString().slice(0, 10);

/* a Bybit-executable symbol: USDT / USDC perpetuals only */
export const isCryptoPerp = (sym) => typeof sym === 'string' && /(USDT|USDC)$/.test(sym);

/* ---------------- config ---------------- */
export async function getCfg(env) {
  const s = await env.SUBS.get(CFG_KEY, 'json');
  const c = Object.assign({}, DEFAULT_CFG, s || {});
  if (!BASE[c.mode]) c.mode = 'demo';
  return c;
}

export async function setCfg(env, patch) {
  const old = await getCfg(env);
  const c = Object.assign({}, old, patch || {});
  const bad = (error) => ({ error });
  if (typeof c.enabled !== 'boolean') return bad('enabled must be true/false');
  if (!BASE[c.mode]) return bad('mode must be demo or testnet (live is not available in this build)');
  if (!(c.riskPct >= 0.1 && c.riskPct <= 5)) return bad('riskPct must be 0.1..5');
  if (!(c.equityUsd >= 10 && c.equityUsd <= 1e9)) return bad('equityUsd must be 10..1000000000');
  if (!(c.maxNotionalUsd >= 5 && c.maxNotionalUsd <= 100000)) return bad('maxNotionalUsd must be 5..100000');
  if (!(Number.isInteger(c.maxTrades) && c.maxTrades >= 1 && c.maxTrades <= 20)) return bad('maxTrades must be an integer 1..20');
  if (!(c.minScore >= 0 && c.minScore <= 100)) return bad('minScore must be 0..100 score points');
  if (c.execTier !== 'strong' && c.execTier !== 'all') return bad("execTier must be 'strong' or 'all'");
  if (!(Number.isInteger(c.cooldownMin) && c.cooldownMin >= 0 && c.cooldownMin <= 1440)) return bad('cooldownMin must be an integer 0..1440 minutes');
  if (!(c.maxSpreadPct >= 0 && c.maxSpreadPct <= 10)) return bad('maxSpreadPct must be 0..10 (% of the SL distance, 0 = off)');
  if (!(c.maxDailyLossR <= -0.1 && c.maxDailyLossR >= -50)) return bad('maxDailyLossR must be between -50 and -0.1');
  if (!Array.isArray(c.tpSplit) || c.tpSplit.length !== 3 || c.tpSplit.some((x) => !(+x >= 0 && +x <= 1)) ||
    Math.abs(c.tpSplit[0] + c.tpSplit[1] + c.tpSplit[2] - 1) > 0.01) return bad('tpSplit must be 3 fractions that add up to 1');
  c.tpSplit = c.tpSplit.map((x) => +x);
  await env.SUBS.put(CFG_KEY, JSON.stringify(c));
  return { ok: true, cfg: c };
}

/* ---------------- execution log ---------------- */
export async function logExec(env, entry, meter) {
  const log = (await env.SUBS.get(LOG_KEY, 'json')) || [];
  log.push(Object.assign({ ts: Date.now() }, entry));
  await env.SUBS.put(LOG_KEY, JSON.stringify(log.slice(-LOG_MAX)));
  if (meter) meter.n += 2;
}

async function getDay(env, now) {
  const k = DAY(now), d = (await env.SUBS.get(k, 'json')) || { date: k.slice(6), trades: 0, lossR: 0 };
  return { k, d };
}

/* add the realized R of a closed auto-executed signal to the day's counter;
   trip the kill switch when the cap is reached */
export async function bookResult(env, rec, meter, now = Date.now()) {
  const { k, d } = await getDay(env, now);
  d.lossR = +(d.lossR + rec.r).toFixed(4);
  await env.SUBS.put(k, JSON.stringify(d));
  if (meter) meter.n += 2;
  const cfg = await getCfg(env);
  if (d.lossR <= cfg.maxDailyLossR && cfg.enabled) {
    const c = Object.assign({}, cfg, { enabled: false });
    await env.SUBS.put(CFG_KEY, JSON.stringify(c));
    if (meter) meter.n++;
    await logExec(env, { act: 'killswitch', sym: rec.sym, tf: rec.tf, detail: 'daily loss ' + d.lossR + 'R <= cap ' + cfg.maxDailyLossR + 'R — auto-execution disabled' });
    await sendTelegram(env, 'إيقاف تلقائي للتنفيذ الآلي: خسارة اليوم وصلت ' + d.lossR + 'R والحد المحدد ' + cfg.maxDailyLossR + 'R. راجع النتائج، وبعد كده شغّله تاني يدويًا من التطبيق.');
    return { tripped: true, day: d };
  }
  return { tripped: false, day: d };
}

/* ---------------- Bybit v5 client ---------------- */
export async function signRequest(secret, ts, apiKey, recv, payload) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ts + apiKey + recv + payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function bybit(env, cfg, meter, method, path, body) {
  const ts = String(Date.now());
  const payload = body ? JSON.stringify(body) : (path.split('?')[1] || '');
  const headers = { 'content-type': 'application/json' };
  if (env.BYBIT_API_KEY && env.BYBIT_API_SECRET) {
    headers['X-BAPI-API-KEY'] = env.BYBIT_API_KEY;
    headers['X-BAPI-TIMESTAMP'] = ts;
    headers['X-BAPI-RECV-WINDOW'] = RECV;
    headers['X-BAPI-SIGN-TYPE'] = '2';
    headers['X-BAPI-SIGN'] = await signRequest(env.BYBIT_API_SECRET, ts, env.BYBIT_API_KEY, RECV, payload);
  }
  if (meter) meter.n++;
  const r = await fetch(BASE[cfg.mode] + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  return { status: r.status, retCode: j ? j.retCode : null, retMsg: (j && j.retMsg) || ('HTTP ' + r.status), result: j ? j.result : null };
}

/* instrument rules (qty step / min-max qty / tick) cached for 10 minutes */
const instCache = new Map();
export async function instrument(env, cfg, sym, meter) {
  const hit = instCache.get(sym);
  if (hit && Date.now() - hit.ts < 600000) return hit.v;
  const r = await bybit(env, cfg, meter, 'GET', '/v5/market/instruments-info?category=linear&symbol=' + sym, null);
  const row = r.retCode === 0 && r.result && r.result.list && r.result.list[0];
  if (!row) throw new Error('unknown Bybit symbol ' + sym + ': ' + r.retMsg);
  const v = {
    qtyStep: +row.lotSizeFilter.qtyStep || 0.001,
    minQty: +row.lotSizeFilter.minOrderQty || 0,
    maxQty: +row.lotSizeFilter.maxOrderQty || 1e9,
    tick: +row.priceFilter.tickSize || 0.01
  };
  instCache.set(sym, { ts: Date.now(), v });
  return v;
}

/* risk-based size capped by notional and exchange limits; null when it does not fit */
export function qtyFor(cfg, inst, price, sl) {
  const dist = Math.abs(price - sl);
  if (!(dist > 0) || !(price > 0)) return null;
  let q = (cfg.equityUsd * cfg.riskPct / 100) / dist;
  q = Math.min(q, cfg.maxNotionalUsd / price, inst.maxQty);
  q = Math.floor(q / inst.qtyStep) * inst.qtyStep;
  if (!(q >= inst.minQty) || !(q > 0)) return null;
  return +q.toPrecision(10);
}

const fmtQty = (q, step) => q.toFixed(Math.max(0, (String(step).split('.')[1] || '').length));
const fmtPx = (p, tick) => (+p).toFixed(Math.min(8, Math.max(0, (String(tick).split('.')[1] || '').length)));

/* bid/ask spread from the public tickers endpoint, null when unavailable */
async function spreadOf(env, cfg, sym, meter) {
  const r = await bybit(env, cfg, meter, 'GET', '/v5/market/tickers?category=linear&symbol=' + sym, null);
  const t = r.retCode === 0 && r.result && r.result.list && r.result.list[0];
  if (!t) return null;
  const bid = +t.bid1Price, ask = +t.ask1Price;
  if (!(bid > 0) || !(ask >= bid)) return null;
  return ask - bid;
}

/* ---------------- the entry point the cron calls ---------------- */
export async function executeSignal(env, rec, meter, now = Date.now()) {
  const sym = rec.sym, tf = rec.tf, link = 'TM' + rec.t;
  const cfg = await getCfg(env);
  if (meter) meter.n++;
  if (!cfg.enabled) return { placed: false, detail: 'disabled' };
  const skip = async (detail, act) => { await logExec(env, { act: act || 'skip', sym, tf, sig: rec.t, detail }, meter); return { placed: false, detail }; };

  if (!env.BYBIT_API_KEY || !env.BYBIT_API_SECRET) return skip('Bybit API keys are not set');
  if (!isCryptoPerp(sym)) return skip('not a USDT/USDC perpetual');
  if (rec.watchOnly) return skip('watch-only signal (against the higher timeframe) — not auto-executed');
  if (!(Math.abs(rec.score) >= cfg.minScore)) return skip('score ' + rec.score + ' < minScore ' + cfg.minScore);
  if (cfg.execTier === 'strong' && !/strong/i.test(String(rec.strength || ''))) return skip('tier ' + (rec.strength || 'n/a') + ' < execTier strong');
  if (rec.exec && rec.exec.placed) return skip('already executed', 'dup');
  if (!(rec.price > 0) || !(rec.sl > 0) || rec.price === rec.sl) return skip('bad entry/stop levels');

  const plog = await env.SUBS.get('l:' + sym + ':' + tf, 'json');
  if (plog && plog.signals.some((x) => x.t !== rec.t && x.st === 'open' && x.exec && x.exec.placed)) return skip('one auto position per pair');

  /* cooldown after a stop-out on this pair: give the market time to prove a
     new leg instead of re-entering into the same hostile conditions */
  if (cfg.cooldownMin > 0 && plog && Array.isArray(plog.signals)) {
    for (let i = plog.signals.length - 1; i >= 0; i--) {
      const x = plog.signals[i];
      if (x.st === 'closed' && x.reason === 'sl' && x.tX) {
        const mins = (now - x.tX) / 60000;
        if (mins < cfg.cooldownMin) return skip('cooldown: SL hit ' + Math.round(mins) + ' min ago < ' + cfg.cooldownMin + ' min');
        break;                                  // only the most recent SL matters
      }
    }
  }

  const { d } = await getDay(env, now);
  if (d.trades >= cfg.maxTrades) return skip('daily entry cap reached (' + d.trades + '/' + cfg.maxTrades + ')');

  let inst;
  try { inst = await instrument(env, cfg, sym, meter); }
  catch (e) { return skip(e.message); }

  /* spread guard: a wide bid/ask spread eats the R before the trade even starts.
     Diagnostic fetch — if tickers are unavailable we fail OPEN so a flaky
     endpoint can never block the stop-loss-carrying entry. */
  if (cfg.maxSpreadPct > 0) {
    let sp = null;
    try { sp = await spreadOf(env, cfg, sym, meter); } catch (e) { sp = null; }
    if (sp != null) {
      const dist = Math.abs(rec.price - rec.sl);
      if (sp > dist * cfg.maxSpreadPct / 100) return skip('spread ' + sp + ' > ' + cfg.maxSpreadPct + '% of SL distance ' + dist);
    }
  }

  const qty = qtyFor(cfg, inst, rec.price, rec.sl);
  if (!qty) return skip('size below exchange minimum — raise equityUsd/riskPct or lower maxNotionalUsd');

  const side = rec.dir === 1 ? 'Buy' : 'Sell', close = rec.dir === 1 ? 'Sell' : 'Buy';
  const entry = { category: 'linear', symbol: sym, side, orderType: 'Market', qty: fmtQty(qty, inst.qtyStep), timeInForce: 'IOC', stopLoss: fmtPx(rec.sl, inst.tick), orderLinkId: link, positionIdx: 0 };
  const r = await bybit(env, cfg, meter, 'POST', '/v5/order/create', entry);
  if (r.retCode !== 0) {
    await logExec(env, { act: 'reject', sym, tf, sig: rec.t, detail: r.retCode + ' ' + r.retMsg }, meter);
    await sendTelegram(env, formatExecNote(rec, sym, tf, false, 'Bybit: ' + r.retCode + ' ' + r.retMsg));
    return { placed: false, detail: r.retMsg };
  }

  /* mark the signal as executed inside the live record — this is what powers
     the dedup gate, the one-position-per-pair gate and the daily-loss guard */
  const plog2 = await env.SUBS.get('l:' + sym + ':' + tf, 'json');
  if (plog2 && Array.isArray(plog2.signals)) {
    const row = plog2.signals.find((x) => x.t === rec.t);
    if (row) {
      row.exec = { placed: true, ts: Date.now(), qty: entry.qty, mode: cfg.mode, orderId: (r.result && r.result.orderId) || null };
      await env.SUBS.put('l:' + sym + ':' + tf, JSON.stringify(plog2));
      if (meter) meter.n += 2;
    }
  }

  /* TP ladder: reduce-only limits at TP1..TP3. A ladder failure does not
     touch the entry — the stop-loss is already live on the position. */
  const ladders = [];
  const tps = [rec.tp1, rec.tp2, rec.tp3];
  for (let i = 0; i < 3; i++) {
    const tp = +tps[i];
    if (!(tp > 0)) continue;
    const q = Math.floor(qty * cfg.tpSplit[i] / inst.qtyStep) * inst.qtyStep;
    if (!(q > 0)) continue;
    const body = { category: 'linear', symbol: sym, side: close, orderType: 'Limit', qty: fmtQty(q, inst.qtyStep), price: fmtPx(tp, inst.tick), timeInForce: 'GTC', reduceOnly: true, orderLinkId: link + 'T' + (i + 1), positionIdx: 0 };
    const tr = await bybit(env, cfg, meter, 'POST', '/v5/order/create', body);
    ladders.push({ tp, qty: q, ok: tr.retCode === 0, msg: tr.retCode === 0 ? '' : tr.retCode + ' ' + tr.retMsg });
  }

  const detail = 'qty ' + entry.qty + ' · SL ' + fmtPx(rec.sl, inst.tick) + (ladders.length ? ' · TP ' + ladders.map((l) => (l.ok ? '' : 'FAIL ') + fmtPx(l.tp, inst.tick) + ' × ' + fmtQty(l.qty, inst.qtyStep)).join(' | ') : ' · no TP ladder — set targets manually');
  await logExec(env, { act: 'place', sym, tf, sig: rec.t, detail: detail + ' · ' + cfg.mode }, meter);
  const dk = DAY(now), dd = (await env.SUBS.get(dk, 'json')) || { date: dk.slice(6), trades: 0, lossR: 0 };
  dd.trades++;
  await env.SUBS.put(dk, JSON.stringify(dd));
  if (meter) meter.n += 2;
  await sendTelegram(env, formatExecNote(rec, sym, tf, true, detail));
  return { placed: true, qty: entry.qty, detail };
}

/* ---------------- diagnostics ---------------- */
export async function testBybit(env, cfg, meter) {
  const t = await bybit(env, cfg, meter, 'GET', '/v5/market/time', null);
  if (t.retCode !== 0) return { ok: false, detail: 'market/time: ' + t.retMsg };
  const w = await bybit(env, cfg, meter, 'GET', '/v5/account/wallet-balance?accountType=UNIFIED', null);
  const coins = w.retCode === 0 && w.result && w.result.list && w.result.list[0] && w.result.list[0].coin;
  const usdt = coins && coins.find((c) => c.coin === 'USDT');
  return { ok: w.retCode === 0, detail: w.retCode === 0 ? cfg.mode + ' · USDT balance ' + (usdt ? usdt.walletBalance : 'n/a') : 'wallet-balance: ' + w.retCode + ' ' + w.retMsg };
}

export async function status(env, now = Date.now()) {
  const cfg = await getCfg(env);
  const { d } = await getDay(env, now);
  const log = (await env.SUBS.get(LOG_KEY, 'json')) || [];
  return { cfg, day: { trades: d.trades, lossR: d.lossR }, log: log.slice(-20).reverse(),
    keys: { bybit: !!(env.BYBIT_API_KEY && env.BYBIT_API_SECRET), telegram: tgConfigured(env) } };
}
