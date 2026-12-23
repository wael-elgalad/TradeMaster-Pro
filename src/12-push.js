/* ============================================================
   TRADEMASTER PRO — push.js
   Server push: sends your alerts to the push Worker (workers/push)
   which evaluates them every minute and notifies this device even
   when the app is closed.
   ============================================================ */
TM.push = {
  cfg: TM.store.get('pushCfg', { url: '', key: '', on: false }),
  _timer: null,
  save() { TM.store.set('pushCfg', this.cfg); TM.bus.emit('push'); },
  configured() { return !!(this.cfg.url && this.cfg.key); },
  enabled() { return !!(this.configured() && this.cfg.on); },
  supported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && /^https:$|^http:$/.test(location.protocol); },
  base() { return this.cfg.url.trim().replace(/\/+$/, ''); },

  async _post(path, body) {
    const r = await fetch(this.base() + path, { method: 'POST', headers: { 'content-type': 'application/json', 'X-TM-Key': this.cfg.key }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  },

  /* the alerts the server should evaluate: only those with the Push channel on */
  buildAlerts() {
    return TM.alerts.list.filter(a => a.channels && a.channels.push).map(a => {
      const m = SYM_MAP[a.sym] || {};
      const meta = { src: m.src || 'other', digits: m.digits == null ? 2 : m.digits };
      /* Yahoo symbols run on the server too: hand it the chart URL built by the
         same provider code the app charts with (the server re-validates it) */
      if (m.src === 'yahoo' && m.y) {
        const iv = TM.YAHOO_TF[a.tf], rg = TM.YAHOO_POLL[a.tf] || TM.YAHOO_RANGE[a.tf];
        if (iv && rg) {
          meta.yq = TM.Yahoo.yahooUrl(m.y, iv, rg);
          const ag = TM.YAHOO_AGG[a.tf];
          if (ag) meta.yag = ag[0];
        }
      }
      return {
        id: a.id, sym: a.sym, tf: a.tf, type: a.type, params: a.params || {}, cooldown: a.cooldown || 5, note: a.note || '',
        label: TM.t('alert_fired') + ' — ' + TM.alerts.describe(a), active: a.active !== false,
        meta
      };
    });
  },

  _key(b64) { const s = b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - b64.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); },

  async _subscription(create) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (create) {
      const v = await fetch(this.base() + '/vapid').then(r => r.json());
      if (!v.key) throw new Error('server has no VAPID key');
      const want = this._key(v.key);
      if (sub) {
        const have = sub.options && sub.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
        if (have && (have.length !== want.length || have.some((x, i) => x !== want[i]))) { await sub.unsubscribe(); sub = null; }
      }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
    }
    return sub;
  },

  async sync(quiet) {
    if (!this.enabled()) return;
    try {
      const sub = await this._subscription(false);
      if (!sub) { this.cfg.on = false; this.save(); return; }
      const res = await this._post('/sync', { subscription: sub.toJSON(), alerts: this.buildAlerts(), sens: TM.signals.sens });
      const bad = (res.unsupported || []).map(id => TM.alerts.list.find(a => a.id === id)).filter(Boolean);
      if (bad.length && !quiet) TM.toast(TM.t('push_unsupported') + ': ' + bad.map(a => TM.alerts.describe(a)).join(' · '), 'warn', 9000);
      return res;
    } catch (e) { TM.log('[push] sync failed: ' + e.message, 'warn'); if (!quiet) TM.toast(TM.t('push_failed') + ': ' + e.message, 'err', 7000); }
  },
  syncSoon() { if (!this.enabled()) return; clearTimeout(this._timer); this._timer = setTimeout(() => this.sync(false), 1500); },

  async enable() {
    if (!this.configured()) throw new Error(TM.t('push_need_cfg'));
    if (!this.supported()) throw new Error(/iphone|ipad|ipod/i.test(navigator.userAgent) ? TM.t('install_ios') : TM.t('notif_failed'));
    if (!(await TM.alerts.requestBrowser())) throw new Error(TM.t('notif_browser_denied'));
    await this._subscription(true);
    this.cfg.on = true; this.save();
    const res = await this.sync(true);
    if (!res) { this.cfg.on = false; this.save(); throw new Error(TM.t('push_failed')); }
    return res;
  },
  async disable() {
    try {
      const sub = await this._subscription(false);
      if (sub) { await this._post('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
    } finally { this.cfg.on = false; this.save(); }
  },
  async test() {
    const sub = await this._subscription(false);
    if (!sub) throw new Error(TM.t('push_off'));
    await this._post('/test', { endpoint: sub.endpoint, text: TM.t('notif_test_body') });
  },

  init() {
    TM.bus.on('alerts', () => this.syncSoon());
    const set = TM.signals.setSens;
    TM.signals.setSens = (s) => { set.call(TM.signals, s); this.syncSoon(); };
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => {
      const m = e.data || {};
      if (m.type === 'push' && m.data && m.data.tag === 'test') TM.toast(m.data.title + ': ' + m.data.body, 'ok', 5000, TM.icon('bell'));
      if (m.type === 'resubscribe') this._subscription(true).then(() => this.sync(true)).catch(() => {});
    });
    if (this.enabled()) setTimeout(() => this.sync(true), 4000);   /* refresh server copy at start-up */
  }
};

TM.ui.pushModal = function () {
  const P = TM.push;
  const fld = (label, id, val, type, ph) => TM.el('div', { class: 'field' }, TM.el('label', { text: label }),
    TM.el('input', { id, type: type || 'text', value: val || '', placeholder: ph || '', autocomplete: 'off', style: 'width:100%' }));
  const st = TM.el('div', { class: 'hint', style: 'margin-top:8px;min-height:18px' });
  const say = (t, bad) => { st.textContent = t; st.style.color = bad ? 'var(--down)' : 'var(--text-dim)'; };
  const read = () => { P.cfg.url = TM.$('#push-url', body).value.trim(); P.cfg.key = TM.$('#push-key', body).value.trim(); P.save(); };
  const run = (fn, okMsg) => async () => { read(); say('…'); try { await fn(); say(okMsg); show(); } catch (e) { say(e.message, true); } };
  const show = () => { say(P.enabled() ? TM.t('push_on') : TM.t('push_off')); };
  const body = TM.el('div', {},
    fld(TM.t('push_url'), 'push-url', P.cfg.url, 'text', 'https://trademaster-push.<name>.workers.dev'),
    fld(TM.t('push_key'), 'push-key', P.cfg.key, 'password'),
    TM.el('div', { class: 'hint', style: 'margin-top:4px', text: TM.t('push_hint') }),
    TM.el('label', { class: 'switch-row', style: 'margin-top:12px' },
      TM.el('input', { type: 'checkbox', checked: TM.store.get('alertBg', true), onchange: (e) => { TM.store.set('alertBg', e.target.checked); TM.toast(TM.t(e.target.checked ? 'alert_bg_on' : 'alert_bg_off'), e.target.checked ? 'ok' : 'warn', 5000); } }),
      TM.el('span', { class: 'sw' }), TM.el('span', { text: TM.t('alert_bg') })),
    st);
  const enable = TM.el('button', { class: 'btn primary', text: TM.t('push_enable'), onclick: run(() => P.enable(), TM.t('push_on')) });
  const test = TM.el('button', { class: 'btn ghost', text: TM.t('test_notif'), onclick: run(() => P.test(), TM.t('push_sent')) });
  const off = TM.el('button', { class: 'btn ghost', text: TM.t('push_disable'), onclick: run(() => P.disable(), TM.t('push_off')) });
  const md = TM.openModal({ title: TM.t('push_title'), icon: 'bell', body, footer: [off, test, enable] });
  show();
};
