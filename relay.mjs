#!/usr/bin/env node
/* ============================================================
   TRADEMASTER PRO — local data relay (zero dependencies, Node 18+)
   ------------------------------------------------------------
   Browsers cannot read Yahoo Finance directly (no CORS header).
   This tiny relay runs on YOUR machine and forwards chart requests
   to Yahoo for you, so the terminal can show real prices for
   stocks, indices, commodities, futures and FX pairs.

   Usage:   node relay.mjs [port]        (default 8787)
   Test:    http://127.0.0.1:8787/?q=<url-encoded Yahoo chart URL>
   Then in the terminal: profile menu → "Data relay" →
   http://127.0.0.1:8787 → Test → Save.

   Security: binds to 127.0.0.1 only, forwards ONLY Yahoo Finance
   chart URLs, caches each answer for 30s to stay polite.
   ============================================================ */
import http from 'node:http';

const PORT = Number(process.argv[2]) || 8787;
const ALLOWED = /^https:\/\/query[12]\.finance\.yahoo\.com\//;
const cache = new Map();

http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url, 'http://127.0.0.1');
  const q = url.searchParams.get('q') || '';
  if (req.method !== 'GET' || !ALLOWED.test(q)) {
    res.writeHead(403, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ relay: 'error', hint: 'GET /?q=<url-encoded https://query1.finance.yahoo.com/... URL>' }));
    return;
  }
  const hit = cache.get(q);
  if (hit && Date.now() - hit.t < 30000) {
    res.writeHead(200, { 'content-type': 'application/json', 'x-relay-cache': 'hit' });
    res.end(hit.body);
    return;
  }
  try {
    const r = await fetch(q, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', 'Accept': 'application/json,text/plain,*/*' },
      signal: AbortSignal.timeout(15000)
    });
    const body = await r.text();
    if (cache.size > 400) cache.clear();
    cache.set(q, { t: Date.now(), body });
    res.writeHead(r.status, { 'content-type': 'application/json', 'x-relay-cache': 'miss' });
    res.end(body);
  } catch (e) {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ relay: 'error', message: String(e && e.message || e) }));
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log('TRADEMASTER PRO data relay → http://127.0.0.1:' + PORT + '/?q=<yahoo-url>');
  console.log('Keep this window open while the terminal uses the relay.');
});
