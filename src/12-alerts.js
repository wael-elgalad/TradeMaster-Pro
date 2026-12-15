/* ============================================================
   TRADEMASTER PRO — alerts.js
   Price / indicator / signal / volume / S-R / script alerts,
   cooldowns, duplicate prevention, in-app + browser channels.
   Email/Telegram require the backend phase (documented).
   ============================================================ */
TM.alerts = {
  list: TM.store.get('alerts', []),
  notifs: TM.store.get('notifs', []),
  _state: {},   // id -> {armed, lastFired}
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
    const { candles } = await TM.data.getSeries(a.sym, a.tf);
    if (!candles.length || candles.length < 30) return { hit: false };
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
        /* fires when a new confirmed signal exists after lastSeen */
        const sigs = this._panelSignals(a);
        if (!sigs.length) return { hit: false };
        const lastSig = sigs[sigs.length - 1];
        const seen = this._state[a.id + ':sigseen'] || 0;
        this._state[a.id + ':sigseen'] = lastSig.t;
        return { hit: seen !== 0 && lastSig.t > seen && lastSig.t > (a.lastFired || 0), desc: (lastSig.dir === 1 ? 'BUY' : 'SELL') + ' @ ' + TM.fmt.price(lastSig.price, 4) };
      }
      case 'script': {
        const panel = TM.charts && TM.charts.panels.find(p => p.symbol === a.sym && p.tf === a.tf);
        if (!panel || !panel._scriptConds) return { hit: false };
        const cond = panel._scriptConds.find(c => c.title === a.params.title);
        return { hit: !!(cond && cond.last), desc: a.params.title || 'script condition' };
      }
      default: return { hit: false };
    }
  },
  _panelSignals(a) {
    const panel = TM.charts && TM.charts.panels.find(p => p.symbol === a.sym && p.tf === a.tf);
    if (panel && panel.signals.length) return panel.signals;
    return [];
  },

  checkAll: async function () {
    if (document.hidden) return;
    for (const a of this.list) {
      if (a.active === false) continue;
      const st = this._state[a.id] || (this._state[a.id] = { armed: true });
      const cd = (a.cooldown || 5) * 60000;
      if (a.lastFired && Date.now() - a.lastFired < cd) continue;
      let res;
      try { res = await this.evaluate(a); } catch (e) { continue; }
      if (!res) continue;
      if (res.hit && st.armed) {
        st.armed = false;
        a.lastFired = Date.now();
        this.save();
        this.fire(a, res.desc);
      } else if (!res.hit) {
        st.armed = true;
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
    if (a.channels && a.channels.browser && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, { body: desc || '', tag: a.id }); } catch (e) {}
    }
  },
  requestBrowser() {
    if (!('Notification' in window)) { TM.toast('Browser notifications unsupported', 'warn'); return; }
    Notification.requestPermission().then(p => {
      TM.toast(p === 'granted' ? TM.t('notif_browser_on') : TM.t('notif_browser_denied'), p === 'granted' ? 'ok' : 'warn');
    });
  },
  start() {
    if (this._timer) return;
    this._timer = setInterval(() => this.checkAll(), 4000);
    TM.bus.on('barclose', () => this.checkAll());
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
    chk(TM.t('ch_app'), true), chk(TM.t('ch_browser'), false), chk(TM.t('ch_email'), false, true), chk(TM.t('ch_telegram'), false, true));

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
    else pWrap.appendChild(TM.el('div', { class: 'hint', text: t === 'script' ? 'Pick a condition registered by your last script run.' : 'No extra parameters.' }));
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
    if (t === 'price_above' || t === 'price_below') params.price = +TM.$('#al-price', body).value;
    if (t === 'pct_change') params.pct = +TM.$('#al-pct', body).value;
    if (t === 'rsi_above' || t === 'rsi_below') params.level = +TM.$('#al-rsi', body).value;
    if (t === 'volume_above') params.mult = +TM.$('#al-mult', body).value;
    if (t === 'script') params.title = (TM.charts.active() && TM.charts.active()._scriptConds && TM.charts.active()._scriptConds[0]) ? TM.charts.active()._scriptConds[0].title : 'condition';
    const ch = TM.$$('.switch-row input', body).map(i => i.checked);
    TM.alerts.add({ sym, tf, type: t, params, cooldown: +TM.$('#al-cd', body).value || 5, note: note.value, channels: { app: ch[0], browser: ch[1] }, active: true });
    TM.ui.sidebar.renderAlerts();
    md.close();
  } });
  const md = TM.openModal({ title: TM.t('alert_new'), icon: 'bell', body, footer: [cancel, ok] });
};
