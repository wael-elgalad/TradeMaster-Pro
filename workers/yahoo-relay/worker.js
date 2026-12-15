/* ============================================================
   TRADEMASTER PRO — Yahoo Finance relay (Cloudflare Worker)
   ------------------------------------------------------------
   Drop-in cloud twin of relay.mjs: same contract, no setup.
   Browsers cannot read Yahoo Finance directly (no CORS header),
   so this Worker forwards chart requests for you.

   Contract:  GET /?q=<url-encoded https://query1|2.finance.yahoo.com/... URL>
   Security:  forwards ONLY Yahoo Finance chart URLs (regex whitelist).
   Politeness: per-isolate memory cache, 30 s TTL, max 400 entries
              (mirrors relay.mjs). Zero bindings, zero secrets.
   Deploy:    see README.md next to this file or DEPLOY.md at repo root.
   ============================================================ */
const ALLOWED = /^https:\/\/query[12]\.finance\.yahoo\.com\//;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const cache = new Map();

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }
    const url = new URL(request.url);
    const q = url.searchParams.get('q') || '';
    if (request.method !== 'GET' || !ALLOWED.test(q)) {
      return new Response(JSON.stringify({
        relay: 'error',
        hint: 'GET /?q=<url-encoded https://query1.finance.yahoo.com/... URL>',
      }), { status: 403, headers: { ...CORS, 'content-type': 'application/json' } });
    }
    const hit = cache.get(q);
    if (hit && Date.now() - hit.t < 30000) {
      return new Response(hit.body, {
        status: 200,
        headers: { ...CORS, 'content-type': 'application/json', 'x-relay-cache': 'hit' },
      });
    }
    try {
      /* no AbortSignal.timeout here — Workers runtime differences; Yahoo answers fast */
      const r = await fetch(q, {
        headers: { 'User-Agent': UA, 'Accept': 'application/json,text/plain,*/*' },
      });
      const body = await r.text();
      if (cache.size > 400) cache.clear();
      if (r.status === 200) cache.set(q, { t: Date.now(), body });
      return new Response(body, {
        status: r.status,
        headers: { ...CORS, 'content-type': 'application/json', 'x-relay-cache': 'miss' },
      });
    } catch (e) {
      return new Response(JSON.stringify({ relay: 'error', message: String((e && e.message) || e) }), {
        status: 502,
        headers: { ...CORS, 'content-type': 'application/json' },
      });
    }
  },
};
