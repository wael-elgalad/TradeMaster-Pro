/* ============================================================
   Live signal record.
   Every confirmed BUY/SELL signal on the watchlist is recorded the
   moment it appears and then traded by the SAME code the app's
   backtest uses (TM.sigstats), one candle at a time. After a few
   weeks this is out-of-sample evidence, not a replay of the past.

   KV layout (same namespace as the push subscriptions):
     w                    { pairs:[{sym,tf}], since }
     l:<SYM>:<TF>         { sym, tf, since, lastT, signals:[record] }
     x:wk                 ISO week the last weekly Telegram digest was sent for
   ============================================================ */
import { TM } from './engine.generated.js';

export const SIG_TFS = ['5m', '15m', '30m', '1h', '2h', '4h', '1d'];
export const MAX_PAIRS = 10;
const KEEP = 400;                 // records kept per pair
const DUE_WINDOW = 150000;        // look again for 2.5 min after a candle closes (idempotent)

export const validPair = (p) => !!p && typeof p.sym === 'string' && /^[A-Z0-9]{5,20}$/.test(p.sym) && SIG_TFS.includes(p.tf);
const logKey = (p) => 'l:' + p.sym + ':' + p.tf;

/* ---------------- custom TP ladder ----------------
   Targets are set as multiples of R (the entry→stop distance) instead of
   the engine's fixed 1R/2R/3R. Applied to every NEWLY recorded signal:
   the live-record simulation, the Telegram message and the Bybit demo
   orders all read tp1/tp2/tp3 from the record, so one setting drives all
   three. Defaults below were chosen for a higher fill rate than 1/2/3
   while keeping TP2/TP3 far enough to stay worth taking. */
const DEF_TP = { r1: 0.8, r2: 1.5, r3: 2.5 };
const decOf = (v) => { const s = String(v), i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };
export const withTp = (z, c) => {
  const R = Math.abs(z.price - z.sl);
  if (!(R > 0)) return {};
  const dg = (v) => +(v.toFixed(decOf(z.price)));
  const m = (r) => dg(z.dir === 1 ? z.price + R * r : z.price - R * r);
  return { tp1: m(c.r1), tp2: m(c.r2), tp3: m(c.r3) };
};
export async function getTpCfg(env) { return Object.assign({}, DEF_TP, (await env.SUBS.get('tpcfg', 'json')) || {}); }
export async function setTpCfg(env, o, now = Date.now()) {
  const v = [+o.r1, +o.r2, +o.r3];
  if (v.some((x) => !isFinite(x) || x < 0.2 || x > 10) || !(v[0] < v[1] && v[1] < v[2])) return { error: 'tp ratios must be numbers in 0.2–10 and strictly ascending (r1 < r2 < r3)' };
  const c = { r1: v[0], r2: v[1], r3: v[2] };
  await env.SUBS.put('tpcfg', JSON.stringify(Object.assign({ updated: now }, c)));
  return { ok: true, tp: c };
}

/* ---------------- custom stop loss (ATR multiple) ----------------
   The engine's stop is: BUY → min(candle low, close − 1.2·ATR), SELL → the
   mirror. This setting picks the ATR multiple (0.5–5, engine default 1.2).
   Recomputed on the same closed candle exactly like the engine (_mkSignal),
   applied to every NEWLY recorded signal; the TP ladder then follows from the
   new R (the entry→stop distance), so the live-record simulation, Telegram and
   the Bybit demo orders all stay consistent. Wider stop = fewer stop-outs but
   a smaller position for the same risk %. */
const DEF_SL = { atr: 1.2 };
export async function getSlCfg(env) { return Object.assign({}, DEF_SL, (await env.SUBS.get('slcfg', 'json')) || {}); }
export async function setSlCfg(env, o, now = Date.now()) {
  const m = +o.atr;
  if (!isFinite(m) || m < 0.5 || m > 5) return { error: 'sl atr multiple must be a number in 0.5–5' };
  const c = { atr: m };
  await env.SUBS.put('slcfg', JSON.stringify(Object.assign({ updated: now }, c)));
  return { ok: true, sl: c };
}
export const withSl = (z, candles, c) => {
  const atrV = z.atr;
  if (!(atrV > 0) || !c || !Array.isArray(candles)) return {};
  const k = candles.find((x) => x.t === z.t);            // the closed candle that produced the signal
  if (!k) return {};
  const sl = z.dir === 1 ? Math.min(k.l, k.c - c.atr * atrV) : Math.max(k.h, k.c + c.atr * atrV);
  return { sl: +sl.toFixed(decOf(z.price)) };
};

export async function getWatch(env) { return (await env.SUBS.get('w', 'json')) || { pairs: [], since: null }; }

export async function setWatch(env, pairs, now = Date.now()) {
  const seen = new Set(), clean = [];
  for (const p of pairs) { if (!validPair(p)) return { error: 'bad pair: ' + JSON.stringify(p) }; const k = logKey(p); if (!seen.has(k)) { seen.add(k); clean.push({ sym: p.sym, tf: p.tf }); } }
  if (clean.length > MAX_PAIRS) return { error: 'at most ' + MAX_PAIRS + ' pairs' };
  const old = await getWatch(env);
  const w = { pairs: clean, since: old.since || now };
  await env.SUBS.put('w', JSON.stringify(w));
  return { ok: true, watch: w };
}

/* a candle of this timeframe closed within the last couple of minutes */
export const due = (tf, now) => (now % TM.TF_MS[tf]) < DUE_WINDOW;

const toSignal = (r) => ({ t: r.t, dir: r.dir, sl: r.sl, tp1: r.tp1, tp2: r.tp2, tp3: r.tp3, score: r.score });

/* factor fingerprint: a compact per-signal list of which confluence factors
   were present and on which side ('ema+', 'htf-', …). Kept on every record so
   the report can later correlate factor presence with trade outcomes — this is
   what turns the fixed engine weights into measured ones. */
const FKEY = [['EMA', 'ema'], ['MACD', 'macd'], ['RSI', 'rsi'], ['ADX', 'adx'], ['Structure', 'struct'], ['Volume', 'vol'], ['At support', 'sr'], ['At resistance', 'sr'], ['Price inside active', 'ob'], ['Price inside', 'fvg'], ['Liquidity sweep', 'sweep'], ['HTF', 'htf']];
const fKeys = (factors) => (Array.isArray(factors) ? factors : []).map((f) => {
  const txt = String((f && f.txt) || '');
  const hit = FKEY.find(([p]) => txt.startsWith(p));
  return (hit ? hit[1] : 'other') + ((f && f.w) >= 0 ? '+' : '-');
});

const record = (z) => ({ t: z.t, dir: z.dir, score: z.score, strength: z.strength, watchOnly: !!z.watchOnly, f: fKeys(z.factors), price: z.price, sl: z.sl, tp1: z.tp1, tp2: z.tp2, tp3: z.tp3, st: 'pending' });

/* one pair: record new signals, advance the state of the open ones. Returns true when the log changed.
   fresh: signals recorded for the first time this run (for Telegram / exec relay).
   closedExec: records that just closed while carrying exec.placed (for the daily-loss guard). */
export async function processPair(env, pair, now, fetchSeries, meter, fresh, closedExec, tpCfg, slCfg) {
  const tfMs = TM.TF_MS[pair.tf], key = logKey(pair);
  const old = await env.SUBS.get(key, 'json'); meter.n++;
  const candles = await fetchSeries(pair.sym, pair.tf);   /* meter is counted inside the cron's getSeries */
  if (candles.length < 120) return false;
  const closed = candles.filter((k) => k.t + tfMs <= now);
  const P = { data: candles, symbol: pair.sym, tf: pair.tf, type: 'candles', meta: { digits: 8 }, rev: 0, signals: [], silent: true };
  const found = TM.sigstats.signalsFull(P);            // confirmed signals, the forming candle excluded

  const log = old ? JSON.parse(JSON.stringify(old)) : { sym: pair.sym, tf: pair.tf, since: now, lastT: found.length ? found[found.length - 1].t : 0, signals: [] };
  if (old) for (const z of found) if (z.t > log.lastT) {
    const rec = Object.assign(Object.assign(record(z), slCfg ? withSl(z, candles, slCfg) : {}), tpCfg ? withTp(z, tpCfg) : {});   // custom stop, then the ladder follows from the new R
    log.signals.push(rec); log.lastT = z.t;
    if (fresh) fresh.push(Object.assign({}, rec, { sym: pair.sym, tf: pair.tf }));
  }

  /* trade every record that can still be seen in the candle window, exactly like the backtest does */
  const win = log.signals.filter((r) => r.t >= candles[0].t);
  const sim = TM.sigstats.simulate(closed, win.map(toSignal), {});
  const byT = new Map(sim.trades.map((t) => [t.t, t]));
  const openT = sim.open ? win.find((r) => !byT.has(r.t) && r.st !== 'closed' && r.st !== 'skip') : null;
  for (const r of win) {
    if (r.st === 'closed' || r.st === 'skip' || r.st === 'lost') continue;
    const t = byT.get(r.t);
    if (t) {
      Object.assign(r, { st: 'closed', r: +t.r.toFixed(4), rg: +t.rGross.toFixed(4), reason: t.reason, bars: t.bars, tE: t.tEntry, tX: t.tExit, entry: t.entry });
      if (closedExec && r.exec && r.exec.placed) closedExec.push(Object.assign({}, r, { sym: pair.sym, tf: pair.tf }));
    }
    else {
      const idx = closed.findIndex((k) => k.t === r.t);
      if (idx >= 0 && idx + 1 >= closed.length) r.st = 'pending';          // entry candle still forming
      else if (sim.open && openT && openT.t === r.t) r.st = 'open';
      else r.st = r.st === 'open' ? 'open' : 'skip';                        // overlapped by another position
    }
  }
  for (const r of log.signals) if (r.t < candles[0].t && r.st !== 'closed' && r.st !== 'skip') r.st = 'lost';
  log.signals = log.signals.slice(-KEEP);
  log.checked = Math.floor(now / tfMs) * tfMs;

  const changed = !old || JSON.stringify(old.signals) !== JSON.stringify(log.signals) || old.lastT !== log.lastT;
  if (changed) { await env.SUBS.put(key, JSON.stringify(log)); meter.n++; }
  return changed;
}

export async function runSigLog(env, now, meter, fetchSeries) {
  const w = await getWatch(env); meter.n++;
  const tpCfg = await getTpCfg(env); meter.n++;
  const slCfg = await getSlCfg(env); meter.n++;
  const fresh = [], closedExec = [];
  const out = { pairs: w.pairs.length, processed: 0, changed: 0, skipped: 0, tp: tpCfg, sl: slCfg, fresh, closedExec };
  for (const p of w.pairs) {
    if (!due(p.tf, now)) continue;
    if (meter.n + 4 > meter.max) { out.skipped++; continue; }   // keep within the subrequest budget
    try { if (await processPair(env, p, now, fetchSeries, meter, fresh, closedExec, tpCfg, slCfg)) out.changed++; out.processed++; }
    catch (e) { console.log('siglog ' + p.sym + ' ' + p.tf + ': ' + e.message); }
  }
  return out;
}

/* quality reports over the CLOSED trades: per factor (which confluence factors
   actually correlate with wins), per timeframe, per symbol and per factor
   combination (2+ factors seen on the same signal). Every row carries the
   win rate with its Wilson 95% interval and the profit factor (gross wins /
   gross losses in R, null while no loss happened yet). Factors without enough
   trades are noise — the interval shows exactly how noisy. */
const wilson = (w, n) => {
  if (!n) return [0, 1];
  const z = 1.959964, p = w / n, d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n), r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [+((c - r) / d).toFixed(3), +((c + r) / d).toFixed(3)];
};
function qualityStats(all) {
  const fac = {}, tfs = {}, syms = {}, comb = {};
  for (const r of all) {
    const win = r.r > 0, R = +r.r || 0;
    const fk = [...new Set(r.f || [])].sort();
    const bump = (m, k) => { const b = m[k] || (m[k] = { n: 0, win: 0, gw: 0, gl: 0, sumR: 0 }); b.n++; if (win) b.win++; b.sumR += R; if (R > 0) b.gw += R; else if (R < 0) b.gl -= R; };
    for (const k of fk) bump(fac, k);
    bump(tfs, r.tf); bump(syms, r.sym);
    if (fk.length > 1) bump(comb, fk.join('+'));
  }
  const row = ([k, b]) => ({ k, n: b.n, win: b.win, pct: Math.round((100 * b.win) / b.n), ci: wilson(b.win, b.n), pf: b.gl > 0 ? +(b.gw / b.gl).toFixed(2) : null, sumR: +b.sumR.toFixed(2), avgR: +(b.sumR / b.n).toFixed(2) });
  return {
    factors: Object.entries(fac).map(row).sort((a, b) => b.n - a.n),
    perTf: Object.entries(tfs).map(row).sort((a, b) => b.n - a.n),
    perSym: Object.entries(syms).map(row).sort((a, b) => b.n - a.n),
    combos: Object.entries(comb).filter(([, b]) => b.n >= 3).map(row).sort((a, b) => b.n - a.n).slice(0, 12)
  };
}

/* what the app shows */
export async function report(env, now = Date.now()) {
  const w = await getWatch(env);
  const pairs = [], all = [], recent = [];
  for (const p of w.pairs) {
    const log = await env.SUBS.get(logKey(p), 'json');
    if (!log) { pairs.push({ sym: p.sym, tf: p.tf, waiting: true, n: 0, open: 0, pending: 0, skipped: 0, summary: null }); continue; }
    const closed = log.signals.filter((r) => r.st === 'closed');
    all.push(...closed.map((r) => ({ ...r, sym: p.sym, tf: p.tf })));
    for (const r of log.signals.slice(-30)) recent.push({ sym: p.sym, tf: p.tf, ...r });
    pairs.push({
      sym: p.sym, tf: p.tf, since: log.since, n: closed.length,
      open: log.signals.filter((r) => r.st === 'open').length, pending: log.signals.filter((r) => r.st === 'pending').length, skipped: log.signals.filter((r) => r.st === 'skip').length,
      summary: closed.length ? TM.sigstats.summarize(closed) : null
    });
  }
  all.sort((a, b) => a.tX - b.tX);
  recent.sort((a, b) => b.t - a.t);
  const q = qualityStats(all);
  return { now, watch: w, tp: await getTpCfg(env), sl: await getSlCfg(env), pairs, total: all.length ? TM.sigstats.summarize(all) : null, factors: q.factors, perTf: q.perTf, perSym: q.perSym, combos: q.combos, recent: recent.slice(0, 40) };
}

/* ---------------- weekly Telegram digest ----------------
   Once per ISO week: a report over the closed trades of the trailing
   7 days — totals (win rate, average R, profit factor) plus the strongest
   and weakest factors, and the breakdown per timeframe and per symbol.
   `send` is injected so tests (and the cron) control the transport; the
   week marker is written ONLY after a successful send, so a Telegram
   outage just retries the next minute instead of losing the report. */
const isoWeek = (now) => {
  const d = new Date(now);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0');
};
const WDAY = 7 * 86400000;
const fRow = (r) => '· ' + r.k + ': ' + r.pct + '% (n=' + r.n + ', PF ' + (r.pf == null ? '—' : r.pf) + ')';
export async function weeklyReport(env, now, send, meter) {
  const m = meter || { n: 0, max: 1e9 };
  const wk = isoWeek(now);
  if ((await env.SUBS.get('x:wk')) === wk) return null;   /* already sent this week */
  m.n++;
  const w = await getWatch(env); m.n++;
  const rows = [];
  for (const p of w.pairs) {
    const log = await env.SUBS.get(logKey(p), 'json'); m.n++;
    if (!log) continue;
    for (const r of log.signals) if (r.st === 'closed' && r.tX >= now - WDAY) rows.push(Object.assign({}, r, { sym: p.sym, tf: p.tf }));
  }
  if (!rows.length) { await env.SUBS.put('x:wk', wk); m.n++; return { sent: false, week: wk, trades: 0 }; }
  rows.sort((a, b) => a.tX - b.tX);
  const s = TM.sigstats.summarize(rows);
  const q = qualityStats(rows);
  const sgn = (v) => (v >= 0 ? '+' : '');
  let txt = 'التقرير الأسبوعي — سجل الإشارات (' + wk + ')\n' +
    'آخر 7 أيام: ' + s.n + ' صفقة مغلقة | رابحة ' + s.wins + ' (' + Math.round(100 * s.winRate) + '%) | متوسط R: ' + sgn(s.avgR) + s.avgR.toFixed(2) + ' | PF: ' + (s.pf == null ? '—' : s.pf) + '\n' +
    'إجمالي R: ' + sgn(s.totalR) + s.totalR.toFixed(2) + '\n';
  const strong = q.factors.filter((r) => r.n >= 5);
  if (strong.length) {
    const best = [...strong].sort((a, b) => b.pct - a.pct).slice(0, 3);
    const worst = [...strong].sort((a, b) => a.pct - b.pct).slice(0, 3).filter((r) => r.pct < 50);
    txt += '\nأقوى العوامل (5 صفقات أو أكثر):\n' + best.map(fRow).join('\n');
    if (worst.length) txt += '\nأضعف العوامل:\n' + worst.map(fRow).join('\n');
  }
  txt += '\nحسب الفريم: ' + q.perTf.map((r) => r.k + ' ' + r.pct + '% (n=' + r.n + ')').join(' | ');
  txt += '\nحسب الرمز: ' + q.perSym.map((r) => r.k + ' ' + r.pct + '% (n=' + r.n + ')').join(' | ');
  const r = await send(txt); m.n++;
  if (!(r && r.ok)) return { sent: false, week: wk, trades: rows.length };
  await env.SUBS.put('x:wk', wk); m.n++;
  return { sent: true, week: wk, trades: rows.length };
}
