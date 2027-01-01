/* ============================================================
   TRADEMASTER PRO — Telegram relay (WebCrypto only, no deps).
   Sends every fresh confirmed watchlist signal to a Telegram chat
   in a copy-ready format, plus order confirmations from the exec
   bridge. No-ops unless the TELEGRAM_BOT_TOKEN and
   TELEGRAM_CHAT_ID secrets are set on the worker.
   ============================================================ */

export const tgConfigured = (env) => !!(env && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);

/* price formatting: readable, no invented precision */
export const fpx = (v) => {
  v = +v;
  if (!isFinite(v)) return String(v);
  const a = Math.abs(v);
  const d = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 4 : 6;
  return String(+(v.toFixed(d)));
};

const DIR = (d) => (d === 1 ? 'BUY' : d === -1 ? 'SELL' : String(d));
const when = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

/* compact copy-ready order block — used by the app's copy button too.
   sym/tf fall back to the record itself so a single argument works. */
export function orderText(r, sym, tf) {
  sym = sym || r.sym; tf = tf || r.tf;
  return DIR(r.dir) + ' ' + sym + ' (' + tf + ')\n' +
    'Entry: ' + fpx(r.price) + ' | SL: ' + fpx(r.sl) + '\n' +
    'TP1: ' + fpx(r.tp1) + ' | TP2: ' + fpx(r.tp2) + ' | TP3: ' + fpx(r.tp3);
}

/* Arabic message for a fresh signal (Telegram) */
export function formatSignal(r, sym, tf, qty) {
  let t = 'إشارة جديدة — ' + DIR(r.dir) + ' ' + sym + ' (' + tf + ')\n' +
    'الدخول: ' + fpx(r.price) + '\n' +
    'وقف الخسارة: ' + fpx(r.sl) + '\n' +
    'الهدف 1: ' + fpx(r.tp1) + '\n' +
    'الهدف 2: ' + fpx(r.tp2) + '\n' +
    'الهدف 3: ' + fpx(r.tp3) + '\n' +
    'الدرجة: ' + r.score + ' — القوة: ' + r.strength + '\n' +
    'الوقت: ' + when(r.t);
  if (qty) t += '\nحجم مقترح: ' + qty;
  if (r.watchOnly) t += '\n⚠ متابعة فقط — معاكسة لاتجاه الفريم الأعلى، مش هتتنفذ آليًا';
  return t;
}

/* order placed / rejected note for the same chat */
export function formatExecNote(r, sym, tf, ok, detail) {
  return (ok ? 'تم إرسال أمر تجريبي: ' : 'لم يتم تنفيذ الأمر: ') +
    DIR(r.dir) + ' ' + sym + ' (' + tf + ') @ ' + fpx(r.price) + (detail ? '\n' + detail : '');
}

/* suggested size for a Bybit USDT-perp from the exec risk settings (informational) */
export function suggestQty(cfg, r) {
  const dist = Math.abs(+r.price - +r.sl);
  if (!(cfg && cfg.equityUsd > 0) || !(cfg.riskPct > 0) || !(dist > 0)) return null;
  const q = (cfg.equityUsd * cfg.riskPct / 100) / dist;
  if (!(q > 0) || !isFinite(q)) return null;
  return String(+(q.toPrecision(3)));
}

export async function sendTelegram(env, text) {
  if (!tgConfigured(env)) return { ok: false, skipped: true };
  try {
    const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true })
    });
    return { ok: r.status >= 200 && r.status < 300, status: r.status };
  } catch (e) { return { ok: false, status: 0, err: e.message }; }
}
