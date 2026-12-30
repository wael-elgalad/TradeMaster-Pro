/* ============================================================
   TRADEMASTER PRO — enhance.js
   Sound alerts (WebAudio), PNG snapshots, share links,
   JSON backup/restore, position-size calculator,
   candlestick-pattern layer. All client-side, no host access.
   ============================================================ */

/* ---------------- sound alerts ---------------- */
TM.sound = {
  enabled: TM.store.get('sound', true),
  _ctx: null,
  _ensure() {
    if (!this._ctx) { try { this._ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (this._ctx.state === 'suspended') { try { this._ctx.resume(); } catch (e) { /* autoplay policy */ } }
    return this._ctx.state === 'running' ? this._ctx : null;
  },
  tone(ctx, t0, freq, dur, gain, type) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },
  play(kind) {
    if (!this.enabled) return;
    const ctx = this._ensure(); if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    try {
      if (kind === 'buy') { this.tone(ctx, t, 660, 0.12); this.tone(ctx, t + 0.13, 880, 0.16); }
      else if (kind === 'sell') { this.tone(ctx, t, 620, 0.12); this.tone(ctx, t + 0.13, 440, 0.16); }
      else if (kind === 'alert') { this.tone(ctx, t, 740, 0.09, 0.07, 'triangle'); this.tone(ctx, t + 0.11, 740, 0.09, 0.07, 'triangle'); }
      else this.tone(ctx, t, 880, 0.07, 0.05);
    } catch (e) { /* audio unavailable */ }
  },
  toggle() { this.enabled = !this.enabled; TM.store.set('sound', this.enabled); if (this.enabled) this.play('ok'); return this.enabled; }
};

/* ---------------- chart snapshot (PNG) ---------------- */
TM.snapshot = {
  take() {
    const p = TM.charts && TM.charts.active();
    if (!p || !p.data.length) { TM.toast(TM.t('no_data'), 'warn'); return; }
    const capH = 30;
    const cv = document.createElement('canvas');
    cv.width = Math.max(320, p.W); cv.height = p.H + capH;
    const c = cv.getContext('2d');
    const cs = getComputedStyle(document.documentElement);
    const bg = cs.getPropertyValue('--panel').trim() || '#10141c';
    const fg = cs.getPropertyValue('--text').trim() || '#e6ebf2';
    const dim = cs.getPropertyValue('--text-faint').trim() || '#7c8798';
    c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height);
    try { c.drawImage(p.base, 0, 0); c.drawImage(p.over, 0, 0); } catch (e) { TM.toast('Snapshot failed', 'warn'); return; }
    /* caption bar */
    c.save();
    c.direction = 'ltr';
    const k = p.data[p.data.length - 1];
    const tk = TM.tickers[p.symbol] || {};
    const typeLbl = TM.t(CT_LABEL[p.type] || p.type);
    c.strokeStyle = cs.getPropertyValue('--border').trim() || '#263042';
    c.beginPath(); c.moveTo(0, 0.5 + p.H); c.lineTo(cv.width, 0.5 + p.H); c.stroke();
    c.font = '700 11px system-ui'; c.fillStyle = fg; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(p.symbol + ' · ' + p.tf + ' · ' + typeLbl, 10, p.H + capH / 2);
    c.font = '500 10.5px system-ui'; c.fillStyle = dim;
    const chg = tk.pct != null ? ' (' + (tk.pct >= 0 ? '+' : '') + tk.pct.toFixed(2) + '%)' : '';
    const midTxt = 'O ' + TM.fmt.price(k.o, p.meta.digits) + '  H ' + TM.fmt.price(k.h, p.meta.digits) + '  L ' + TM.fmt.price(k.l, p.meta.digits) + '  C ' + TM.fmt.price(k.c, p.meta.digits) + chg;
    c.fillText(midTxt, cv.width / 2 - c.measureText(midTxt).width / 2, p.H + capH / 2);
    c.font = '700 10px system-ui'; c.textAlign = 'right';
    c.fillStyle = dim;
    c.fillText('TRADEMASTER PRO · ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', cv.width - 10, p.H + capH / 2);
    c.restore();
    const a = document.createElement('a');
    a.download = 'TM-' + p.symbol + '-' + p.tf + '-' + new Date().toISOString().slice(0, 10) + '.png';
    a.href = cv.toDataURL('image/png');
    a.click();
    TM.toast(TM.t('snap_saved'), 'ok', 2200, TM.icon('download'));
  }
};

/* ---------------- share link (deep-link state) ---------------- */
TM.share = {
  parse(search) {
    const q = new URLSearchParams(search != null ? search : location.search);
    const out = {};
    const sym = q.get('sym'); if (sym && SYM_MAP[sym]) out.sym = sym;
    const tf = q.get('tf'); if (tf && TM.TF_LIST.includes(tf)) out.tf = tf;
    const type = q.get('type'); if (type && CHART_TYPES.includes(type)) out.type = type;
    const layout = q.get('layout'); if (['1', '2h', '2v', '3', '4'].includes(layout)) out.layout = layout;
    return out;
  },
  build() {
    const p = TM.charts && TM.charts.active(); if (!p) return '';
    const q = new URLSearchParams();
    q.set('sym', p.symbol); q.set('tf', p.tf); q.set('type', p.type);
    if (TM.charts.layout && TM.charts.layout !== '1') q.set('layout', TM.charts.layout);
    return location.href.split('?')[0] + '?' + q.toString();
  },
  copy() {
    const url = this.build(); if (!url) return;
    const done = () => TM.toast(TM.t('url_copied'), 'ok', 2200, TM.icon('link'));
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => this._fallback(url, done));
    else this._fallback(url, done);
  },
  _fallback(text, done) {
    try {
      const ta = TM.el('textarea', { style: 'position:fixed;top:-100px;opacity:0', value: text });
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove(); done();
    } catch (e) { TM.toast(text, 'info', 9000); }
  },
  apply() {
    const st = this.parse();
    if (st.layout && TM.charts.layout !== st.layout) TM.charts.setLayout(st.layout);
    const p = TM.charts && TM.charts.active(); if (!p) return;
    if (st.sym && p.symbol !== st.sym) p.setSymbol(st.sym);
    if (st.tf && p.tf !== st.tf) p.setTF(st.tf);
    if (st.type && p.type !== st.type) p.setType(st.type);
  },
  syncUrl: null /* assigned below (needs TM.debounce at load) */
};
TM.share.syncUrl = TM.debounce(() => { try { const u = TM.share.build(); if (u) history.replaceState(null, '', u); } catch (e) { /* file:// or restricted */ } }, 900);
TM.bus.on('wsLayout', () => TM.share.syncUrl());

/* ---------------- backup export / import (JSON) ---------------- */
TM.backup = {
  exportData() {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('tmpro.') === 0) { try { data[k.slice(6)] = JSON.parse(localStorage.getItem(k)); } catch (e) { /* skip */ } }
      }
    } catch (e) { /* storage blocked */ }
    return { app: 'tmpro', v: 1, date: new Date().toISOString(), data };
  },
  exportFile() {
    const obj = this.exportData();
    const n = Object.keys(obj.data).length;
    const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.download = 'trademaster-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.href = URL.createObjectURL(blob); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    TM.toast(TM.t('backup_done') + ' (' + n + ')', 'ok', 2600, TM.icon('download'));
  },
  importFile() {
    const inp = TM.el('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        let obj = null;
        try { obj = JSON.parse(r.result); } catch (e) { /* bad json */ }
        if (!obj || obj.app !== 'tmpro' || !obj.data || typeof obj.data !== 'object') {
          TM.toast(TM.t('backup_badfile'), 'warn', 4000, TM.icon('warn')); return;
        }
        const n = Object.keys(obj.data).length;
        TM.confirm(TM.t('backup_confirm', { n }), () => {
          TM.store.clearAll();
          for (const [k, v] of Object.entries(obj.data)) TM.store.set(k, v);
          location.reload();
        }, true);
      };
      r.readAsText(f);
    });
    document.body.appendChild(inp); inp.click();
    setTimeout(() => inp.remove(), 15000);
  }
};

/* ---------------- position size calculator ---------------- */
TM.poscalc = {
  compute(capital, riskPct, entry, stop) {
    const riskAmount = capital * riskPct / 100;
    const dist = Math.abs(entry - stop);
    const ok = [capital, riskPct, entry, stop].every(v => isFinite(v) && v > 0) && dist > 0;
    if (!ok) return { riskAmount: isFinite(riskAmount) && riskAmount > 0 ? riskAmount : null, dist: isFinite(dist) ? dist : null, qty: null, notional: null, leverage: capital > 0 ? notional / capital : null };
    const qty = riskAmount / dist;
    const notional = qty * entry;
    return { riskAmount, dist, qty, notional, leverage: capital > 0 ? notional / capital : null };
  }
};

/* ---------------- candlestick pattern layer ---------------- */
TM.patterns = {
  cfg: TM.store.get('patCfg', { on: Math.min(innerWidth, innerHeight) > 640, engulf: true, pin: true, star: true, doji: false, inside: false }),
  setCfg(k, v) { TM.patterns.cfg[k] = v; TM.store.set('patCfg', TM.patterns.cfg); TM.charts.each(p => p.invalidate()); },

  /* kinds: BENG/SENG engulfing · HAMMER/SSTAR pin bar · DOJI · MSTAR/ESTAR star · INSIDE.
     Closed candles only (index < length-1) — non-repainting. */
  detect(data, atrs) {
    const out = [];
    if (!data || data.length < 6) return out;
    const A = (i) => (atrs && atrs[i] != null) ? atrs[i] : (data[i].h - data[i].l) || 1;
    for (let i = 4; i < data.length - 1; i++) {
      const k = data[i], k1 = data[i - 1];
      const body = Math.abs(k.c - k.o), range = Math.max(1e-12, k.h - k.l);
      const uw = k.h - Math.max(k.o, k.c), lw = Math.min(k.o, k.c) - k.l;
      const body1 = Math.abs(k1.c - k1.o);
      const minBody = A(i) * 0.25;
      if (this.cfg.engulf) {
        if (k.c > k.o && k1.c < k1.o && body > body1 * 1.05 && k.o <= k1.c && k.c >= k1.o && body >= minBody)
          out.push({ i, t: k.t, kind: 'BENG', dir: 1 });
        else if (k.c < k.o && k1.c > k1.o && body > body1 * 1.05 && k.o >= k1.c && k.c <= k1.o && body >= minBody)
          out.push({ i, t: k.t, kind: 'SENG', dir: -1 });
      }
      if (this.cfg.pin && body > 0) {
        if (lw >= body * 2 && uw <= body * 0.8 && k.c > k.o && range >= A(i) * 0.5)
          out.push({ i, t: k.t, kind: 'HAMMER', dir: 1 });
        else if (uw >= body * 2 && lw <= body * 0.8 && k.c < k.o && range >= A(i) * 0.5)
          out.push({ i, t: k.t, kind: 'SSTAR', dir: -1 });
      }
      if (this.cfg.doji && body <= range * 0.1 && range >= A(i) * 0.5)
        out.push({ i, t: k.t, kind: 'DOJI', dir: 0 });
      if (this.cfg.star && i >= 5) {
        const k2 = data[i - 2], b2 = Math.abs(k2.c - k2.o);
        if (k2.c < k2.o && b2 >= A(i) * 0.4 && body1 <= b2 * 0.45 && k.c > k.o && k.c > (k2.o + k2.c) / 2)
          out.push({ i, t: k.t, kind: 'MSTAR', dir: 1 });
        else if (k2.c > k2.o && b2 >= A(i) * 0.4 && body1 <= b2 * 0.45 && k.c < k.o && k.c < (k2.o + k2.c) / 2)
          out.push({ i, t: k.t, kind: 'ESTAR', dir: -1 });
      }
      if (this.cfg.inside && k.h < k1.h && k.l > k1.l && body1 >= A(i) * 0.4)
        out.push({ i, t: k.t, kind: 'INSIDE', dir: 0 });
    }
    return out;
  },

  renderOver(panel, ctx) {
    if (!this.cfg.on || !panel.data || panel.data.length < 10 || PRICE_TYPES.includes(panel.type)) return;
    const list = this.detect(panel.data, atrArr(panel.data, 14));
    if (!list.length) return;
    const mp = panel.mainPane(), pal = panel._chartPal(), xR = panel.W - panel.axW;
    ctx.save();
    ctx.font = '700 8.5px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const m of list) {
      const x = panel.xOfTime(m.t);
      if (x == null || x < 0 || x > xR) continue;
      const k = panel.data[m.i];
      const col = m.dir === 1 ? pal.up : (m.dir === -1 ? pal.down : pal.faint);
      const below = m.dir >= 0; /* bullish/neutral markers under the low */
      const y = below ? panel.yP(mp, k.l) + 11 : panel.yP(mp, k.h) - 11;
      ctx.fillStyle = col; ctx.globalAlpha = 0.92;
      ctx.beginPath();
      if (below) { ctx.moveTo(x, y - 5); ctx.lineTo(x - 4, y + 3); ctx.lineTo(x + 4, y + 3); }
      else { ctx.moveTo(x, y + 5); ctx.lineTo(x - 4, y - 3); ctx.lineTo(x + 4, y - 3); }
      ctx.closePath(); ctx.fill();
      ctx.fillText(m.kind, x, below ? y + 11 : y - 11);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
};

/* ---------------- pending limit orders ----------------
   A buy limit fills when price falls to the trigger, a sell limit
   when it rises to it. Filling converts the order into an open
   portfolio position, notifies (toast + sound) and persists. */
TM.orders = {
  _cache: null,
  list() { if (!this._cache) this._cache = TM.store.get('orders', []); return this._cache; },
  save() { TM.store.set('orders', this.list()); this._cache = null; TM.bus.emit('orders'); },
  checkFill(order, price) {
    if (!order || !isFinite(price) || !isFinite(order.price)) return false;
    return order.side === 'buy' ? price <= order.price : price >= order.price;
  },
  distance(order, price) { return (isFinite(price) && price > 0) ? (order.price / price - 1) * 100 : null; },
  add(o) {
    const l = this.list();
    l.push({ id: TM.uid(), t: Date.now(), status: 'pending', sym: o.sym, side: o.side, price: o.price, qty: o.qty });
    this.save();
    TM.toast(TM.t('order_created') + ': ' + o.sym + ' ' + TM.t(o.side === 'buy' ? 'buy_limit' : 'sell_limit') + ' @ ' + TM.fmt.price(o.price, 4), 'ok', 3000, TM.icon('briefcase'));
    TM.log('[order] placed ' + o.sym + ' ' + o.side + ' ' + o.qty + ' @ ' + o.price);
  },
  cancel(id) {
    TM.store.set('orders', this.list().filter(x => x.id !== id));
    this._cache = null;
    TM.bus.emit('orders');
    if (TM.ui.portfolio && TM.ui.portfolio.inited) TM.ui.portfolio.render();
  },
  fill(order, price) {
    const l = this.list();
    const o = l.find(x => x.id === order.id); if (!o) return;
    o.status = 'filled'; o.filledT = Date.now(); o.fillPrice = price;
    TM.store.set('orders', l);
    this._cache = null;
    const pf = TM.store.get('portfolio', []);
    pf.push({ id: TM.uid(), sym: o.sym, side: o.side === 'buy' ? 'long' : 'short', qty: o.qty, entry: price, exit: null, t: Date.now() });
    TM.store.set('portfolio', pf);
    TM.bus.emit('orders');
    TM.toast(TM.t('order_filled') + ': ' + o.sym + ' ' + TM.t(o.side === 'buy' ? 'buy' : 'sell') + ' @ ' + TM.fmt.price(price, 4), 'ok', 5000, TM.icon('check'));
    if (TM.sound) TM.sound.play(o.side === 'buy' ? 'buy' : 'sell');
    if (TM.ui.portfolio && TM.ui.portfolio.inited) TM.ui.portfolio.render();
    TM.log('[order] filled ' + o.sym + ' ' + o.side + ' ' + o.qty + ' @ ' + price);
  },
  onTick(sym, price) {
    if (!isFinite(price)) return;
    for (const o of this.list()) if (o.status === 'pending' && o.sym === sym && this.checkFill(o, price)) this.fill(o, price);
  },
  onTickers() {
    for (const o of this.list()) {
      if (o.status !== 'pending') continue;
      const tk = TM.tickers[o.sym];
      if (tk && isFinite(tk.price) && this.checkFill(o, tk.price)) this.fill(o, tk.price);
    }
  },
  renderInto(wrap) {
    wrap.innerHTML = '';
    const pend = this.list().filter(o => o.status === 'pending');
    wrap.appendChild(TM.el('div', { style: 'display:flex;gap:8px;align-items:center;margin:10px 0 6px' },
      TM.el('b', { text: TM.t('orders_title') + (pend.length ? ' (' + pend.length + ')' : '') }),
      TM.el('span', { class: 'tb-spacer' }),
      TM.el('button', { class: 'btn sm ghost', html: TM.icon('plus', 12) + ' ' + TM.t('order_add'), onclick: () => this.addModal() })));
    if (!pend.length) { wrap.appendChild(TM.el('div', { class: 'empty-note', text: TM.t('order_none') })); return; }
    const tbl = TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('symbol'), TM.t('order_side'), TM.t('order_price'), TM.t('order_qty'), TM.t('order_dist'), ''].map(h => TM.el('th', { text: h })))),
      TM.el('tbody', {}, pend.slice().reverse().map(o => {
        const cur = (TM.tickers[o.sym] || {}).price;
        const dist = this.distance(o, cur);
        return TM.el('tr', {},
          TM.el('td', { text: o.sym }),
          TM.el('td', { text: TM.t(o.side === 'buy' ? 'buy_limit' : 'sell_limit'), class: o.side === 'buy' ? 'up' : 'down' }),
          TM.el('td', { class: 'num', text: TM.fmt.price(o.price, 4) }),
          TM.el('td', { class: 'num', text: String(o.qty) }),
          TM.el('td', { class: 'num ' + (dist == null ? '' : dist >= 0 ? 'up' : 'down'), text: dist == null ? '—' : TM.fmt.pct(dist) }),
          TM.el('td', {}, TM.el('button', { class: 'wl-x', style: 'visibility:visible', html: TM.icon('x', 11), title: TM.t('cancel'), onclick: () => { this.cancel(o.id); if (TM.ui.portfolio) TM.ui.portfolio.render(); } })));
      })));
    wrap.appendChild(tbl);
  },
  addModal() {
    const p = TM.charts && TM.charts.active();
    const symSel = TM.el('select', { style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px' },
      SYMBOLS.map(s => TM.el('option', { value: s.s, text: s.s + ' — ' + s.name })));
    if (p && SYM_MAP[p.symbol]) symSel.value = p.symbol;
    const sideSel = TM.el('select', { style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px' },
      TM.el('option', { value: 'buy', text: TM.t('buy_limit') }), TM.el('option', { value: 'sell', text: TM.t('sell_limit') }));
    const num = (id, v) => TM.el('input', { id, type: 'number', step: 'any', value: v, style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 10px' });
    const body = TM.el('div', {},
      TM.el('div', { class: 'grid2' },
        TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('symbol') }), symSel),
        TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('order_side') }), sideSel)),
      TM.el('div', { class: 'grid2' },
        TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('order_price') }), num('ord-price', p ? p.lastClose() || '' : '')),
        TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('order_qty') }), num('ord-qty', 1))),
      TM.el('div', { class: 'hint', style: 'margin-top:8px', text: TM.t('orders_hint') }));
    const ok = TM.el('button', { class: 'btn primary', text: TM.t('add'), onclick: () => {
      const price = +TM.$('#ord-price', body).value, qty = +TM.$('#ord-qty', body).value;
      if (!(price > 0) || !(qty > 0)) { TM.toast(TM.t('fill_required'), 'warn'); return; }
      this.add({ sym: symSel.value, side: sideSel.value, price, qty });
      if (TM.ui.portfolio && TM.ui.portfolio.inited) TM.ui.portfolio.render();
      md.close();
    } });
    const md = TM.openModal({ title: TM.t('order_add'), icon: 'briefcase', body, footer: [TM.el('button', { class: 'btn ghost', text: TM.t('cancel'), onclick: () => md.close() }), ok] });
  }
};
TM.bus.on('tick', (sym, price) => { try { TM.orders.onTick(sym, price); } catch (e) { /* noop */ } });
TM.bus.on('tickers', () => { try { TM.orders.onTickers(); } catch (e) { /* noop */ } });
/* fill gap-through orders on startup (price moved while the app was closed) */
setTimeout(() => { try { TM.orders.onTickers(); } catch (e) { /* noop */ } }, 4000);

/* ---------------- trading session shading (UTC) ----------------
   Asia 00-08 · London 08-16 · New York 13-21 — intraday timeframes only. */
TM.sessions = {
  /* first launch of this version: sessions + first-candle lines ON by default */
  cfg: (() => {
    const c = TM.store.get('sessCfg', null) || { on: true, asia: true, london: true, ny: true, lines: true };
    if (c.lines === undefined) { c.lines = true; c.on = true; TM.store.set('sessCfg', c); }
    return c;
  })(),
  setCfg(k, v) { TM.sessions.cfg[k] = v; TM.store.set('sessCfg', TM.sessions.cfg); TM.charts.each(p => p.invalidate()); },
  DEFS: [
    { k: 'asia', name: 'ASIA', sh: 0, eh: 8, col: '#a78bfa' },
    { k: 'london', name: 'LDN', sh: 8, eh: 16, col: '#38bdf8' },
    { k: 'ny', name: 'NY', sh: 13, eh: 21, col: '#fb923c' }
  ],
  /* pure: UTC bands intersecting [t0, t1] (also used by selftests) */
  bands(t0, t1) {
    const out = [];
    if (!(isFinite(t0) && isFinite(t1) && t1 > t0)) return out;
    const d0 = new Date(t0);
    const dayStart = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate());
    for (let day = dayStart; day <= t1 + 86400000; day += 86400000) {
      for (const s of this.DEFS) {
        if (!this.cfg[s.k]) continue;
        const b0 = day + s.sh * 3600000, b1 = day + s.eh * 3600000;
        if (b1 > t0 && b0 < t1) out.push({ k: s.k, name: s.name, col: s.col, sstart: b0, start: Math.max(b0, t0), end: Math.min(b1, t1) });
      }
    }
    return out;
  },
  renderUnder(panel, ctx) {
    if (!this.cfg.on || PRICE_TYPES.includes(panel.type) || panel.tfMin >= 1440 || !panel.data.length) return;
    const i0 = Math.max(0, Math.floor(panel.view.start));
    const t0 = panel.data[i0].t, t1 = panel.data[panel.data.length - 1].t + panel.tfMs;
    const mp = panel.mainPane();
    ctx.save();
    for (const b of this.bands(t0, t1)) {
      const x0 = panel.xOfTime(b.start), x1 = panel.xOfTime(b.end);
      if (x0 == null || x1 == null || x1 - x0 < 1) continue;
      ctx.fillStyle = b.col; ctx.globalAlpha = 0.075;
      ctx.fillRect(x0, mp.y, x1 - x0, mp.h);
      if (x1 - x0 > 54) {
        ctx.globalAlpha = 0.6; ctx.fillStyle = b.col;
        ctx.font = '700 8.5px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText(b.name, x0 + 3, mp.y + 3);
      }
      /* first-candle high/low lines: the session's opening 1H candle
         (candle stamped at the session start) — its high and low prices
         (wick tips) drawn as horizontal lines spanning the whole session,
         every day. Distinct high-contrast colors (NOT the session shade):
         H = solid gold, L = dashed white, with a dark under-stroke
         so they stay readable over any candle/background. */
      if (this.cfg.lines !== false) {
        const fi = panel.idxByTime(b.sstart);
        if (fi != null) {
          const k = panel.data[Math.round(fi)];
          if (k && isFinite(k.h) && isFinite(k.l)) {
            const lw = Math.max(1.4, Math.min(2.2, panel.barW() * 0.07));
            const HCOL = '#facc15', LCOL = '#ffffff';
            for (const [p, dash, tag, col] of [[k.h, [], 'H', HCOL], [k.l, [5, 3], 'L', LCOL]]) {
              if (p < mp.range[0] || p > mp.range[1]) continue;
              const y = panel.yP(mp, p);
              ctx.globalAlpha = 0.55; ctx.strokeStyle = '#000'; ctx.lineWidth = lw + 1.6;
              if (dash.length) ctx.setLineDash(dash);
              ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
              ctx.setLineDash([]);
              ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw;
              ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
              ctx.setLineDash([]);
              if (x1 - x0 > 54) {
                ctx.globalAlpha = 0.9;
                ctx.font = '700 8px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
                ctx.fillText(tag, x0 + 3, y - 2);
              }
            }
          }
        }
      }
    }
    ctx.restore();
  }
};

/* ---------------- watchlist sparklines ---------------- */
TM.spark = {
  /* pure: normalize closes into canvas points (also used by selftests) */
  pts(closes, w, h) {
    if (!closes || closes.length < 2 || w <= 2 || h <= 4) return null;
    let mn = Infinity, mx = -Infinity;
    for (const c of closes) { if (!isFinite(c)) return null; if (c < mn) mn = c; if (c > mx) mx = -Infinity; if (c > mx) mx = c; }
    const span = mx - mn || 1;
    const out = [];
    for (let i = 0; i < closes.length; i++) out.push({ x: 1 + i / (closes.length - 1) * (w - 2), y: h - 2 - (closes[i] - mn) / span * (h - 4) });
    return out;
  },
  draw(cv, closes) {
    if (!cv || !cv.isConnected) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth || 64, h = cv.clientHeight || 18;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const p = this.pts(closes, w, h);
    if (!p) return;
    const col = closes[closes.length - 1] >= closes[0] ? '#26a69a' : '#ef5350';
    c.beginPath();
    p.forEach((pt, i) => { if (i) c.lineTo(pt.x, pt.y); else c.moveTo(pt.x, pt.y); });
    c.strokeStyle = col; c.lineWidth = 1.2; c.globalAlpha = 0.9; c.stroke();
    c.lineTo(p[p.length - 1].x, h - 1); c.lineTo(p[0].x, h - 1); c.closePath();
    c.globalAlpha = 0.10; c.fillStyle = col; c.fill();
    c.globalAlpha = 1;
  },
  fill(listEl, syms) {
    if (!listEl) return;
    Array.from(listEl.children).forEach((row, idx) => {
      const sym = syms[idx];
      const cv = row.querySelector && row.querySelector('.wl-spark');
      if (!sym || !cv) return;
      TM.data.getSeries(sym, '1h').then(r => {
        if (!cv.isConnected) return;
        const closes = r.candles.slice(-60).map(k => k.c);
        this.draw(cv, closes);
      }).catch(() => { /* leave blank */ });
    });
  }
};

/* ---------------- SL/TP position engine ----------------
   Open portfolio positions with a stop-loss / take-profit are
   closed automatically at the trigger price when it is crossed. */
TM.positions = {
  /* pure: 'sl' | 'tp' | null (also used by selftests) */
  checkStop(pos, price) {
    if (!pos || !isFinite(price)) return null;
    if (pos.side === 'long') {
      if (isFinite(pos.sl) && pos.sl > 0 && price <= pos.sl) return 'sl';
      if (isFinite(pos.tp) && pos.tp > 0 && price >= pos.tp) return 'tp';
    } else {
      if (isFinite(pos.sl) && pos.sl > 0 && price >= pos.sl) return 'sl';
      if (isFinite(pos.tp) && pos.tp > 0 && price <= pos.tp) return 'tp';
    }
    return null;
  },
  onTick(sym, price) {
    if (!isFinite(price)) return;
    const arr = TM.store.get('portfolio', []);
    for (const t of arr) {
      if (t.exit != null || t.sym !== sym) continue;
      const kind = this.checkStop(t, price);
      if (kind) TM.ui.portfolio.close(t.id, kind === 'sl' ? t.sl : t.tp, kind);
    }
  },
  scan() {
    for (const t of TM.store.get('portfolio', [])) {
      if (t.exit != null) continue;
      const tk = TM.tickers[t.sym];
      if (!tk || !isFinite(tk.price)) continue;
      const kind = this.checkStop(t, tk.price);
      if (kind) TM.ui.portfolio.close(t.id, kind === 'sl' ? t.sl : t.tp, kind);
    }
  }
};
TM.bus.on('tick', (sym, price) => { try { TM.positions.onTick(sym, price); } catch (e) { /* noop */ } });
TM.bus.on('tickers', () => { try { TM.positions.scan(); } catch (e) { /* noop */ } });
/* catch stops that were crossed while the app was closed */
setTimeout(() => { try { TM.positions.scan(); } catch (e) { /* noop */ } }, 4200);

/* ---------------- paper trading session ----------------
   A virtual balance: closing a position (manual, SL or TP) adds its
   realized P&L to the balance; equity = balance + unrealized. Ending
   the session archives a summary (last 10 kept). */
TM.paper = {
  sess() { return TM.store.get('paperSession', null); },
  history() { return TM.store.get('paperHistory', []); },
  /* pure math over closed trades [{pnl}] (also used by selftests) */
  statsCalc(closed) {
    const st = { closed: closed.length, wins: 0, losses: 0, grossW: 0, grossL: 0, maxWin: 0, maxLoss: 0 };
    for (const t of closed) {
      const p = t.pnl;
      if (!isFinite(p)) continue;
      if (p > 0) { st.wins++; st.grossW += p; if (p > st.maxWin) st.maxWin = p; }
      else if (p < 0) { st.losses++; st.grossL += -p; if (p < st.maxLoss) st.maxLoss = p; }
    }
    st.winRate = st.closed ? st.wins / st.closed * 100 : null;
    st.profitFactor = st.grossL > 0 ? st.grossW / st.grossL : (st.grossW > 0 ? Infinity : null);
    st.expectancy = st.closed ? (st.grossW - st.grossL) / st.closed : null;
    st.avgWin = st.wins ? st.grossW / st.wins : null;
    st.avgLoss = st.losses ? st.grossL / st.losses : null;
    st.net = st.grossW - st.grossL;
    return st;
  },
  start(balance) {
    if (this.sess()) return;
    const s = { startT: Date.now(), startBalance: Math.max(1, +balance || 10000) };
    s.balance = s.startBalance;
    TM.store.set('paperSession', s);
    TM.toast(TM.t('paper_started') + ' · ' + TM.fmt.num(s.startBalance, 0), 'ok', 3500, TM.icon('flask'));
    TM.log('[paper] session started @ ' + s.startBalance);
    if (TM.ui.portfolio && TM.ui.portfolio.inited) TM.ui.portfolio.render();
  },
  addPnl(pnl) {
    const s = this.sess(); if (!s || !isFinite(pnl)) return;
    s.balance = Math.round((s.balance + pnl) * 100) / 100;
    TM.store.set('paperSession', s);
    TM.bus.emit('paper');
  },
  balance() { const s = this.sess(); return s ? s.balance : 0; },
  unreal() {
    let u = 0;
    for (const t of TM.store.get('portfolio', [])) {
      if (t.exit == null) continue;
      const p = TM.ui.portfolio.pnl(t);
      if (p != null) u += p;
    }
    return u;
  },
  equity() { const s = this.sess(); return s ? s.balance + this.unreal() : null; },
  stats() {
    const s = this.sess(); if (!s) return null;
    const closed = [];
    for (const t of TM.store.get('portfolio', [])) {
      if (t.exit == null || !(t.exitT >= s.startT)) continue;
      const p = TM.ui.portfolio.pnl(t);
      if (p != null) closed.push({ pnl: p });
    }
    return this.statsCalc(closed);
  },
  end() {
    const s = this.sess(); if (!s) return null;
    s.endT = Date.now();
    s.endBalance = Math.round(s.balance * 100) / 100;
    s.returnPct = Math.round((s.endBalance / s.startBalance - 1) * 10000) / 100;
    const st = this.stats();
    s.trades = st ? st.closed : 0; s.wins = st ? st.wins : 0; s.winRate = st ? st.winRate : null;
    const h = this.history(); h.unshift(s); TM.store.set('paperHistory', h.slice(0, 10));
    TM.store.set('paperSession', null);
    const cls = s.returnPct >= 0 ? 'up' : 'down';
    const row = (l, v) => TM.el('div', { class: 'stat' }, TM.el('div', { class: 'v', text: v }), TM.el('div', { class: 'l', text: l }));
    const okBtn = TM.el('button', { class: 'btn primary', text: TM.t('ok'), onclick: () => md.close() });
    const md = TM.openModal({ title: TM.t('paper_ended'), icon: 'flask', body: TM.el('div', {},
      TM.el('div', { class: 'stat-grid' },
        row(TM.t('paper_balance_now'), TM.fmt.num(s.endBalance, 2)),
        row(TM.t('paper_sess_pnl'), (s.returnPct >= 0 ? '+' : '') + TM.fmt.num(s.endBalance - s.startBalance, 2)),
        row(TM.t('paper_return'), (s.returnPct >= 0 ? '+' : '') + s.returnPct.toFixed(2) + '%'),
        row(TM.t('trades_total') + ' · ' + TM.t('win_rate'), s.trades + ' · ' + (s.winRate == null ? '—' : s.winRate.toFixed(0) + '%'))),
      TM.el('div', { class: 'hint', style: 'margin-top:10px', text: TM.t('paper_archived') })), footer: [okBtn] });
    if (TM.sound) TM.sound.play(s.returnPct >= 0 ? 'buy' : 'sell');
    if (TM.ui.portfolio && TM.ui.portfolio.inited) TM.ui.portfolio.render();
    TM.log('[paper] session ended ' + s.returnPct.toFixed(2) + '%');
    return s;
  }
};
