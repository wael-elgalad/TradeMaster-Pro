/* ============================================================
   TRADEMASTER PRO — alerts.js
   Price / indicator / signal / volume / S-R / script alerts,
   cooldowns, duplicate prevention, in-app + browser channels.
   Email/Telegram require the backend phase (documented).
   ============================================================ */
TM.alerts = {
  list: TM.store.get('alerts', []),
  notifs: TM.store.get('notifs', []),
  _timer: null,

  save() { TM.store.set('alerts', this.list); TM.bus.emit('alerts'); },
  add(a) {
    a.id = TM.uid(); a.created = Date.now(); a.lastFired = 0;
    this.list.push(a); this.save();
    TM.toast(TM.t('alert_created'), 'ok', 2500, TM.icon('bell'));
    TM.log('[alert] created: ' + this.describe(a));
  },
  del(id) { this.list = this.list.filter(x => x.id !== id); this.save(); },
  toggle(id) { const a = this.list.find(x => x.id === id); if (a) a.active = !a.active; this.save(); },
  describe(a) {
    const t = TM.t(a.type);
    switch (a.type) {
      case 'price_above': case 'price_below': return a.sym + ' ' + t + ' ' + a.params.price;
      case 'pct_change': return a.sym + ' ' + t + ' ' + a.params.pct + '%';
      case 'rsi_above': case 'rsi_below': return a.sym + ' RSI ' + a.params.level;
      case 'macd_cross': return a.sym + ' ' + t;
      case 'volume_above': return a.sym + ' ' + t + ' ' + a.params.mult + '×';
      case 'sr_touch': return a.sym + ' ' + t;
      case 'signal': return a.sym + ' ' + t;
      case 'script': return a.sym + ' ' + (a.params.title || 'script alert');
      default: return a.sym + ' ' + a.type;
    }
  },

  TYPES: [
    ['price_above', 'price_above'], ['price_below', 'price_below'], ['pct_change', 'pct_change'],
    ['rsi_above', 'rsi_above'], ['rsi_below', 'rsi_below'], ['macd_cross', 'macd_cross'],
    ['volume_above', 'volume_above'], ['sr_touch', 'sr_touch'], ['signal', 'signal_alert'], ['script', 'script_alert']
  ],

  async evaluate(a) {
    const got = await TM.data.getSeries(a.sym, a.tf);
    const candles = got.candles;
    if (!candles.length || candles.length < 30) return { hit: false };
    /* never fire real notifications on simulated prices: when the provider is
       unreachable the series silently degrades to demo — skip instead */
    if (got.mode === 'demo') {
      if (!a._demoWarned) { a._demoWarned = true; TM.log('[alert] skipped (DEMO series): ' + this.describe(a), 'warn'); }
      return { hit: false };
    }
    const last = candles[candles.length - 1], prev = candles[candles.length - 2];
    const cl = candles.map(k => k.c);
    const math = TM.ind.math;
    switch (a.type) {
      case 'price_above': return { hit: last.c > a.params.price, desc: TM.fmt.price(last.c, 4) + ' > ' + a.params.price };
      case 'price_below': return { hit: last.c < a.params.price, desc: TM.fmt.price(last.c, 4) + ' < ' + a.params.price };
      case 'pct_change': {
        const back = Math.min(candles.length - 1, Math.round(1440 / TM.TF_MIN[a.tf]));
        const pct = (last.c / candles[candles.length - 1 - back].c - 1) * 100;
        return { hit: Math.abs(pct) >= a.params.pct, desc: TM.fmt.pct(pct) };
      }
      case 'rsi_above': case 'rsi_below': {
        const r = math.rsi(cl, 14);
        const v = r[r.length - 2] != null ? r[r.length - 2] : r[r.length - 1];
        if (v == null) return { hit: false };
        return { hit: a.type === 'rsi_above' ? v > a.params.level : v < a.params.level, desc: 'RSI ' + v.toFixed(1) };
      }
      case 'macd_cross': {
        const h = math.macd(cl, 12, 26, 9).hist;
        const h1 = h[h.length - 2], h2 = h[h.length - 3];
        if (h1 == null || h2 == null) return { hit: false };
        return { hit: (h2 <= 0 && h1 > 0) || (h2 >= 0 && h1 < 0), desc: 'MACD cross ' + (h1 > 0 ? 'up' : 'down') };
      }
      case 'volume_above': {
        const vs = math.sma(candles.map(k => k.v), 20);
        const v = vs[vs.length - 1];
        return { hit: v ? last.v > v * a.params.mult : false, desc: 'vol ' + TM.fmt.smart(last.v) };
      }
      case 'sr_touch': {
        const atrs = atrArr(candles, 14);
        const av = atrs[atrs.length - 1] || (last.h - last.l) || 1;
        const L = 5, R = 5;
        let near = false;
        for (let i = L; i < candles.length - R; i++) {
          let isH = true, isL = true;
          for (let j = i - L; j <= i + R; j++) { if (j === i) continue; if (candles[j].h >= candles[i].h) isH = false; if (candles[j].l <= candles[i].l) isL = false; }
          if (isH && Math.abs(last.c - candles[i].h) < av * 0.25) near = true;
          if (isL && Math.abs(last.c - candles[i].l) < av * 0.25) near = true;
          if (near) break;
        }
        return { hit: near, desc: 'near S/R level' };
      }
      case 'signal': {
        /* computed from the alert's own series, so the chart does not need to be open.
           a.seenT = bar time of the last signal already handled (persisted). */
        if (a.seenT == null) { a.seenT = last.t - 1; this.save(); }
        const sigs = this._seriesSignals(a, candles);
        const fresh = sigs.filter(z => z.t > a.seenT);
        if (!fresh.length) return { hit: false };
        const z = fresh[fresh.length - 1];
        return { hit: true, seenT: z.t, desc: (z.dir === 1 ? 'BUY' : 'SELL') + ' @ ' + TM.fmt.price(z.price, SYM_MAP[a.sym].digits) + ' · SL ' + TM.fmt.price(z.sl, SYM_MAP[a.sym].digits) + ' · TP1 ' + TM.fmt.price(z.tp1, SYM_MAP[a.sym].digits) };
      }
      case 'script': {
        /* preferred: re-run the saved script on the alert's own series, so the
           alert survives tab/layout changes (params.scriptId set at creation) */
        if (a.params.scriptId != null && TM.ui.script && typeof TM.ui.script.list === 'function') {
          const rec = TM.ui.script.list().find(s => s.id === a.params.scriptId);
          if (rec && rec.code) {
            const key = rec.code.length + '|' + rec.code.slice(-40) + '|' + candles.length + '|' + last.t;
            let c = this._scriptCache[a.id];
            if (!c || c.key !== key) {
              const { ast, errs } = TM.script.compile(rec.code);
              if (errs.length || !ast) return { hit: false };
              const { out, errors } = TM.script.run(ast, candles, { tfMin: TM.TF_MIN[a.tf] });
              if (errors.length) return { hit: false };
              c = this._scriptCache[a.id] = { key, conds: out.alerts.map(x => ({ title: x.title, last: x.last })) };
            }
            const cond = c.conds.find(x => x.title === a.params.title);
            return { hit: !!(cond && cond.last), desc: a.params.title || 'script condition' };
          }
        }
        /* legacy fallback: panel-registered conditions (needs the chart open) */
        const panel = TM.charts && TM.charts.panels.find(p => p.symbol === a.sym && p.tf === a.tf);
        if (!panel || !panel._scriptConds) return { hit: false };
        const cond = panel._scriptConds.find(c => c.title === a.params.title);
        return { hit: !!(cond && cond.last), desc: a.params.title || 'script condition' };
      }
      default: return { hit: false };
    }
  },
  _sigCache: {},
  _scriptCache: {},
  _seriesSignals(a, candles) {
    const key = candles.length + '|' + candles[candles.length - 1].t;
    const c = this._sigCache[a.id];
    if (c && c.key === key) return c.list;
    const P = { data: candles, symbol: a.sym, tf: a.tf, type: 'candles', meta: SYM_MAP[a.sym], rev: 0, signals: [], silent: true };
    TM.signals.computePanel(P, true);
    this._sigCache[a.id] = { key, list: P.signals };
    return P.signals;
  },

  checkAll: async function () {
    /* keeps running while the app is in the background; one pass at a time */
    if (this._busy) return;
    this._busy = true;
    try { await this._checkList(); } finally { this._busy = false; }
  },
  async _checkList() {
    for (const a of this.list) {
      if (a.active === false) continue;
      /* armed state lives ON the alert (persisted) — a volatile map re-fired
         every condition-holding alert after each reload */
      const armed = a.armed !== false;
      const cd = (a.cooldown || 5) * 60000;
      if (a.lastFired && Date.now() - a.lastFired < cd) continue;
      let res;
      try { res = await this.evaluate(a); } catch (e) { continue; }
      if (!res) continue;
      /* signal alerts de-duplicate by bar time, the others by re-arming */
      if (res.hit && (armed || a.type === 'signal')) {
        a.armed = false;
        if (res.seenT != null) a.seenT = res.seenT;
        a.lastFired = Date.now();
        this.save();
        this.fire(a, res.desc);
      } else if (!res.hit && !armed) {
        a.armed = true;
        this.save();
      }
    }
  },
  fire(a, desc) {
    const title = TM.t('alert_fired') + ' — ' + this.describe(a);
    TM.toast(title + (desc ? ': ' + desc : ''), 'warn', 6000, TM.icon('bell'));
    if (TM.sound) TM.sound.play(a.type === 'signal' ? (/^BUY/.test(desc) ? 'buy' : 'sell') : 'alert');
    this.notifs.unshift({ t: Date.now(), title, msg: desc || '', read: false });
    if (this.notifs.length > 50) this.notifs.pop();
    TM.store.set('notifs', this.notifs);
    TM.bus.emit('notifs');
    TM.log('[alert] fired: ' + this.describe(a) + ' — ' + desc, 'warn');
    if (a.channels && a.channels.browser && !(a.channels.push && TM.push.enabled())) this.notify(title, desc || '', a.id + ':' + Date.now());
  },
  /* Android browsers only allow notifications through the service worker */
  async notify(title, body, tag) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    const opts = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png' };
    try {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg && reg.active) await reg.showNotification(title, opts);
      else new Notification(title, opts);
      return true;
    } catch (e) { TM.log('[alert] notification failed: ' + e.message, 'warn'); return false; }
  },
  async requestBrowser() {
    if (!('Notification' in window)) { TM.toast(TM.pwa.isIOS() ? TM.t('install_ios') : TM.t('notif_failed'), 'warn', 8000); return false; }
    const p = await Notification.requestPermission();
    TM.toast(p === 'granted' ? TM.t('notif_browser_on') : TM.t('notif_browser_denied'), p === 'granted' ? 'ok' : 'warn');
    return p === 'granted';
  },
  async test() {
    if (!(await this.requestBrowser())) return;
    if (!(await this.notify('TRADEMASTER PRO', TM.t('notif_test_body'), 'test'))) TM.toast(TM.t('notif_failed'), 'warn');
  },
  start() {
    if (this._timer) return;
    /* battery toggle (alertBg, default on = old behavior): when off, the poll
       pauses while the app is hidden — the visibilitychange listener below
       still runs one check the moment the user comes back */
    this._timer = setInterval(() => { if (!TM.store.get('alertBg', true) && document.hidden) return; this.checkAll(); }, 4000);
    TM.bus.on('barclose', () => this.checkAll());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.checkAll(); });
  }
};

/* ---------- alerts create modal ---------- */
TM.ui.alertModal = function (preset) {
  preset = preset || {};
  const panel = TM.charts && TM.charts.active();
  const sym = preset.sym || (panel ? panel.symbol : 'BTCUSDT');
  const tf = preset.tf || (panel ? panel.tf : '15m');
  let type = 'price_above';
  const typeSel = TM.el('select', { style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px;width:100%' },
    TM.alerts.TYPES.map(([k, lbl]) => TM.el('option', { value: k, text: TM.t(lbl) })));
  const pWrap = TM.el('div', {});
  const inp = (label, id, val, ph) => TM.el('div', { class: 'field' }, TM.el('label', { text: label }), TM.el('input', { id, type: 'number', step: 'any', value: val, placeholder: ph || '' }));
  const note = TM.el('input', { type: 'text', placeholder: TM.t('note'), style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 10px;width:100%' });
  const cooldown = inp(TM.t('cooldown'), 'al-cd', 5);
  const chk = (label, on, req) => TM.el('label', { class: 'switch-row', style: req ? 'opacity:.55' : '' },
    TM.el('input', { type: 'checkbox', checked: on, disabled: req ? 'disabled' : null }),
    TM.el('span', { class: 'sw' }), TM.el('span', { text: label }), req ? TM.el('span', { class: 'tag-req', text: 'BACKEND' }) : null);
  const channels = TM.el('div', { style: 'display:flex;gap:16px;flex-wrap:wrap' },
    chk(TM.t('ch_app'), true), chk(TM.t('ch_browser'), true), chk(TM.t('ch_push'), TM.push.enabled()), chk(TM.t('ch_email'), false, true), chk(TM.t('ch_telegram'), false, true));

  const renderParams = () => {
    pWrap.innerHTML = '';
    const t = typeSel.value;
    if (t === 'price_above' || t === 'price_below') {
      const panel2 = TM.charts && TM.charts.active();
      const cur = panel2 && panel2.symbol === sym && panel2.lastClose() != null ? panel2.lastClose() : '';
      pWrap.appendChild(inp(TM.t('threshold'), 'al-price', cur || ''));
    } else if (t === 'pct_change') pWrap.appendChild(inp('%', 'al-pct', 2));
    else if (t === 'rsi_above' || t === 'rsi_below') pWrap.appendChild(inp('RSI', 'al-rsi', 70));
    else if (t === 'volume_above') pWrap.appendChild(inp('× avg', 'al-mult', 2));
    else if (t === 'script') {
      const p = TM.charts && TM.charts.active();
      const inst = p && p.indicators.find(x => x.type === 'script');
      const conds = p && p._scriptConds ? p._scriptConds : [];
      if (inst && conds.length) {
        pWrap.appendChild(TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('alert_condition') }),
          TM.el('select', { id: 'al-cond', style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px;width:100%' },
            conds.map(c => TM.el('option', { value: c.title, text: c.title })))));
        pWrap.appendChild(TM.el('div', { class: 'hint', style: 'margin-top:6px', text: TM.t('alert_script_note') }));
      } else {
        pWrap.appendChild(TM.el('div', { class: 'hint', text: TM.t('alert_script_none') }));
      }
    }
    else pWrap.appendChild(TM.el('div', { class: 'hint', text: 'No extra parameters.' }));
  };
  typeSel.addEventListener('change', renderParams);
  renderParams();

  const body = TM.el('div', {},
    TM.el('div', { class: 'grid2' },
      TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('symbol') }), TM.el('input', { value: sym, readonly: 'readonly', style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 10px' })),
      TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('timeframe') }), TM.el('input', { value: tf, readonly: 'readonly', style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 10px' }))),
    TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('alert_type') }), typeSel),
    pWrap, cooldown,
    TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('channels') }), channels),
    TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('note') }), note));

  const cancel = TM.el('button', { class: 'btn ghost', text: TM.t('cancel'), onclick: () => md.close() });
  const ok = TM.el('button', { class: 'btn primary', text: TM.t('add'), onclick: () => {
    const t = typeSel.value;
    const params = {};
    /* a blank numeric field parses to 0, which would make the alert fire
       immediately and forever — validate before creating */
    const need = (id, max) => {
      const v = +TM.$(id, body).value;
      if (!isFinite(v) || v <= 0 || (max != null && v > max)) { TM.toast(TM.t('alert_bad_param'), 'warn', 5000); return null; }
      return v;
    };
    if (t === 'price_above' || t === 'price_below') { const v = need('#al-price'); if (v == null) return; params.price = v; }
    if (t === 'pct_change') { const v = need('#al-pct'); if (v == null) return; params.pct = v; }
    if (t === 'rsi_above' || t === 'rsi_below') { const v = need('#al-rsi', 99.9); if (v == null) return; params.level = v; }
    if (t === 'volume_above') { const v = need('#al-mult'); if (v == null) return; params.mult = v; }
    if (t === 'script') {
      const p = TM.charts && TM.charts.active();
      const inst = p && p.indicators.find(x => x.type === 'script');
      const sel = TM.$('#al-cond', body);
      if (!inst || !sel) { TM.toast(TM.t('alert_script_none'), 'warn', 5000); return; }
      params.title = sel.value;
      params.scriptId = inst.scriptId;
    }
    const ch = TM.$$('.switch-row input', body).map(i => i.checked);
    if (ch[1] && 'Notification' in window && Notification.permission === 'default') TM.alerts.requestBrowser();
    if (ch[2] && !TM.push.enabled()) { TM.toast(TM.t('push_need_cfg'), 'warn', 6000); }
    TM.alerts.add({ sym, tf, type: t, params, cooldown: +TM.$('#al-cd', body).value || 5, note: note.value, channels: { app: ch[0], browser: ch[1], push: ch[2] }, active: true });
    TM.ui.sidebar.renderAlerts();
    md.close();
  } });
  const md = TM.openModal({ title: TM.t('alert_new'), icon: 'bell', body, footer: [cancel, ok] });
};
