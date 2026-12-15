/* ============================================================
   TRADEMASTER PRO — sidebar.js
   Watchlist · instrument details · signals · alerts · news ·
   notification center.
   ============================================================ */
(function () {
  const ui = TM.ui = TM.ui || {};
  const sidebar = ui.sidebar = {
    active: 'watchlist', _wlTimer: null,
    init() {
      TM.$$('.side-tab').forEach(b => b.addEventListener('click', () => this.show(b.dataset.tab)));
      if (!TM.store.get('watchlist', null)) TM.store.set('watchlist', ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'EURUSD', 'XAUUSD', 'NVDA', 'NAS100', 'USOIL']);
      this.show('watchlist');
      TM.bus.on('tickers', () => this.tickPrices());
      TM.bus.on('tick', () => this.tickSoon());
      TM.bus.on('signals', () => { if (this.active === 'signals') this.renderSignals(); });
      TM.bus.on('alerts', () => { if (this.active === 'alerts') this.renderAlerts(); });
      TM.bus.on('panelUpdate', () => { if (this.active === 'details') this.renderDetails(); if (this.active === 'signals') this.renderSignalsSoon(); });
      TM.bus.on('notifs', () => this.updateBell());
      TM.bus.on('panelData', () => { if (this.active === 'details') this.renderDetails(); if (this.active === 'signals') this.renderSignals(); });
      this.updateBell();
    },
    show(tab) {
      this.active = tab;
      TM.$$('.side-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      TM.$$('.side-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tab));
      ({ watchlist: () => this.renderWatchlist(), details: () => this.renderDetails(), signals: () => this.renderSignals(), alerts: () => this.renderAlerts(), news: () => this.renderNews() })[tab]();
    },
    /* ---------------- watchlist ---------------- */
    wl() { return TM.store.get('watchlist', []); },
    renderWatchlist() {
      const pane = TM.$('#tab-watchlist');
      pane.innerHTML = '';
      const search = TM.el('input', { class: 'side-search', 'data-i18n-ph': 'search_ph', onclick: () => TM.ui.symbolSearch() });
      search.readOnly = true;
      const head = TM.el('div', { class: 'wl-head' },
        TM.el('h4', { text: TM.t('watchlist') + ' (' + this.wl().length + ')' }),
        TM.el('span', { style: 'font-size:11px;font-weight:700' },
          TM.el('span', { class: 'up', text: '▲' + this.wl().filter(s => (TM.tickers[s] || {}).pct > 0).length + ' ' }),
          TM.el('span', { class: 'down', text: '▼' + this.wl().filter(s => (TM.tickers[s] || {}).pct < 0).length })),
        TM.el('button', { class: 'mini-btn', html: '+ ' + TM.t('add'), onclick: () => TM.ui.symbolSearch(true) }));
      const list = TM.el('div', { id: 'wl-list' });
      pane.append(search, head, list);
      TM.data.refreshWatchTickers(this.wl());
      this.renderWlRows();
    },
    renderWlRows() {
      const list = TM.$('#wl-list'); if (!list) return;
      const panel = TM.charts && TM.charts.active();
      list.innerHTML = '';
      for (const sym of this.wl()) {
        const meta = SYM_MAP[sym]; if (!meta) continue;
        const tk = TM.tickers[sym] || {};
        const up = (tk.pct || 0) >= 0;
        const row = TM.el('div', { class: 'wl-row' + (panel && panel.symbol === sym ? ' on' : '') },
          TM.el('div', { class: 'wl-mid' }, TM.el('div', { class: 'wl-sym', text: sym }), TM.el('div', { class: 'wl-name', text: meta.name })),
          TM.el('canvas', { class: 'wl-spark', style: 'width:64px;height:18px;flex:0 0 auto', title: sym + ' · 1h' }),
          TM.el('div', { style: 'text-align:end' },
            TM.el('div', { class: 'wl-price', text: tk.price != null ? TM.fmt.price(tk.price, meta.digits) : '…' }),
            TM.el('div', { class: 'wl-chg ' + (up ? 'upbg up' : 'downbg down'), text: tk.pct != null ? TM.fmt.pct(tk.pct) : '—' })),
          TM.el('button', { class: 'wl-x', html: TM.icon('x', 11), title: TM.t('delete'), onclick: (e) => { e.stopPropagation(); TM.store.set('watchlist', this.wl().filter(s => s !== sym)); this.renderWatchlist(); } }));
        row.addEventListener('click', () => { if (TM.charts) TM.charts.active().setSymbol(sym); this.renderWlRows(); if (this.active === 'details') this.renderDetails(); });
        list.appendChild(row);
      }
      if (!this.wl().length) list.appendChild(TM.el('div', { class: 'empty-note', text: TM.t('no_sym') }));
      if (TM.spark) TM.spark.fill(list, this.wl());
    },
    tickSoon() { clearTimeout(this._wlTimer); this._wlTimer = setTimeout(() => this.tickPrices(), 900); },
    tickPrices() {
      if (this.active !== 'watchlist') return;
      const panel = TM.charts && TM.charts.active();
      TM.$$('#wl-list .wl-row').forEach((row, idx) => {
        const sym = this.wl()[idx]; if (!sym) return;
        const meta = SYM_MAP[sym]; const tk = TM.tickers[sym] || {};
        const up = (tk.pct || 0) >= 0;
        const priceEl = row.querySelector('.wl-price'), chgEl = row.querySelector('.wl-chg');
        if (priceEl && tk.price != null) priceEl.textContent = TM.fmt.price(tk.price, meta.digits);
        if (chgEl && tk.pct != null) { chgEl.textContent = TM.fmt.pct(tk.pct); chgEl.className = 'wl-chg ' + (up ? 'upbg up' : 'downbg down'); }
      });
    },
    /* ---------------- details ---------------- */
    renderDetails() {
      const pane = TM.$('#tab-details');
      const panel = TM.charts && TM.charts.active();
      if (!panel) { pane.innerHTML = '<div class="empty-note">' + TM.t('no_data') + '</div>'; return; }
      const meta = panel.meta;
      const tk = TM.tickers[panel.symbol] || {};
      const last = panel.lastClose();
      const first = panel.data[0];
      const kv = (k, v) => TM.el('div', { class: 'kv' }, TM.el('span', { class: 'k', text: k }), TM.el('span', { class: 'v', text: v }));
      const cls = TK => TK == null ? '' : TK >= 0 ? 'up' : 'down';
      const hi = tk.high != null ? tk.high : (panel.data.length ? Math.max(...panel.data.slice(-96).map(k => k.h)) : null);
      const lo = tk.low != null ? tk.low : (panel.data.length ? Math.min(...panel.data.slice(-96).map(k => k.l)) : null);
      pane.innerHTML = '';
      pane.append(
        TM.el('div', { class: 'det-price' },
          TM.el('span', { class: 'p', text: last != null ? TM.fmt.price(last, meta.digits) : '—' }),
          TM.el('span', { class: 'c ' + cls(tk.pct), text: tk.pct != null ? TM.fmt.pct(tk.pct) : '' })),
        kv(TM.t('instrument'), meta.name),
        kv(TM.t('exchange'), meta.ex),
        kv(TM.t('asset_class'), TM.t(TM.CLASS_LABEL[meta.cls])),
        kv(TM.t('quote_currency'), meta.quote),
        kv(TM.t('tick_size'), String(meta.tick)),
        kv(TM.t('precision'), String(meta.digits)),
        kv(TM.t('session'), meta.session),
        kv(TM.t('data_source'), panel.mode === 'live' ? (panel.srcTag === 'yahoo' ? TM.t('live_yh_note') : panel.srcTag === 'ecb' ? TM.t('live_ecb_note') : TM.t('live_data_note')) : TM.t('demo_data_note')),
        kv(TM.t('bid'), tk.bid != null ? TM.fmt.price(tk.bid, meta.digits) : '—'),
        kv(TM.t('ask'), tk.ask != null ? TM.fmt.price(tk.ask, meta.digits) : '—'),
        kv(TM.t('day_high'), hi != null ? TM.fmt.price(hi, meta.digits) : '—'),
        kv(TM.t('day_low'), lo != null ? TM.fmt.price(lo, meta.digits) : '—'),
        kv(TM.t('volume_lbl'), first ? TM.fmt.smart(panel.data.slice(-96).reduce((a, k) => a + k.v, 0)) : '—'),
        this.posCard(panel)
      );
    },
    /* ---------------- position size calculator ---------------- */
    posCard(panel) {
      const meta = panel.meta;
      const last = panel.lastClose();
      const inpSty = 'height:30px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px;width:100%;direction:ltr';
      const numIn = (key, val, ph) => TM.el('input', { dataset: { pk: key }, type: 'number', step: 'any', value: val, placeholder: ph, style: inpSty });
      const cap = numIn('cap', TM.store.get('posCapital', 10000));
      const risk = numIn('risk', TM.store.get('posRisk', 1));
      const entry = numIn('entry', TM.store.get('posEntry', last != null ? last : ''));
      const stop = numIn('stop', TM.store.get('posStop', ''), TM.t('pos_stop'));
      const dirSel = TM.el('select', { style: 'height:30px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px;width:100%' },
        TM.el('option', { value: 'long', text: TM.t('long') }), TM.el('option', { value: 'short', text: TM.t('short') }));
      dirSel.value = TM.store.get('posDir', 'long');
      const out = TM.el('div', {});
      const calc = () => {
        const c = +cap.value, r = +risk.value, e = +entry.value, s = +stop.value;
        TM.store.set('posCapital', c); TM.store.set('posRisk', r);
        TM.store.set('posEntry', e); TM.store.set('posStop', s); TM.store.set('posDir', dirSel.value);
        const res = TM.poscalc.compute(c, r, e, s);
        out.innerHTML = '';
        const row = (k, v, cls) => TM.el('div', { class: 'kv' }, TM.el('span', { class: 'k', text: k }), TM.el('span', { class: 'v ' + (cls || ''), text: v }));
        out.append(
          row(TM.t('pos_riskamt'), res.riskAmount != null ? TM.fmt.smart(res.riskAmount) : '—'),
          row(TM.t('pos_dist'), res.dist != null && res.dist > 0 ? TM.fmt.price(res.dist, meta.digits) : '—'),
          row(TM.t('pos_qty'), res.qty != null ? TM.fmt.smart(res.qty) : '—', 'up'),
          row(TM.t('pos_notional'), res.notional != null ? TM.fmt.smart(res.notional) : '—'),
          row(TM.t('pos_lev'), res.leverage != null ? TM.fmt.num(res.leverage, 2) + '×' : '—'));
      };
      [cap, risk, entry, stop].forEach(i => i.addEventListener('input', calc));
      dirSel.addEventListener('change', calc);
      const atrBtn = TM.el('button', { class: 'mini-btn', text: 'ATR ×1.5', title: TM.t('pos_atr_btn'), onclick: () => {
        const atrs = atrArr(panel.data, 14);
        const a = atrs[atrs.length - 1];
        if (a == null || !+entry.value) return;
        stop.value = dirSel.value === 'long' ? +entry.value - 1.5 * a : +entry.value + 1.5 * a;
        calc();
      } });
      calc();
      return TM.el('div', { style: 'margin-top:14px;border-top:1px solid var(--border);padding-top:10px' },
        TM.el('div', { class: 'wl-head' }, TM.el('h4', { text: TM.t('pos_title') }), atrBtn),
        TM.el('div', { class: 'grid2' },
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('pos_capital') }), cap),
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('pos_risk') }), risk)),
        TM.el('div', { class: 'grid2' },
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('pos_entry') }), entry),
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('pos_stop') }), stop)),
        TM.el('div', { class: 'field', style: 'margin-bottom:8px' }, TM.el('label', { text: TM.t('pos_dir') }), dirSel),
        out);
    },
    /* ---------------- signals ---------------- */
    renderSignalsSoon() { clearTimeout(this._sigTimer); this._sigTimer = setTimeout(() => { if (this.active === 'signals') this.renderSignals(); }, 800); },
    renderSignals() {
      const pane = TM.$('#tab-signals');
      const panel = TM.charts && TM.charts.active();
      if (!panel) { pane.innerHTML = '<div class="empty-note">' + TM.t('no_data') + '</div>'; return; }
      pane.innerHTML = '';
      const all = TM.signals.all(panel).slice().reverse();
      const head = TM.el('div', { class: 'wl-head' },
        TM.el('h4', { text: TM.t('signals') + ' · ' + panel.symbol + ' ' + panel.tf }),
        TM.el('button', { class: 'mini-btn', text: TM.signals.sens.toUpperCase(), title: 'Sensitivity', onclick: (e) => {
          TM.menu(['low', 'med', 'high'].map(s => ({ label: 'Sensitivity: ' + s.toUpperCase(), checked: TM.signals.sens === s, onClick: () => { TM.signals.setSens(s); panel.recomputeAll(); panel.invalidate(); this.renderSignals(); } })), e.currentTarget);
        } }));
      pane.appendChild(head);
      if (!all.length) { pane.appendChild(TM.el('div', { class: 'empty-note', text: TM.t('no_signals') })); return; }
      all.slice(0, 30).forEach(sig => {
        const strengthCls = { sig_strong_buy: 'sbuy', sig_buy: 'buy', sig_neutral: 'neutral', sig_sell: 'sell', sig_strong_sell: 'ssell' }[sig.strength] || 'neutral';
        const pctScore = Math.min(100, Math.abs(sig.score));
        const col = sig.dir === 1 ? 'var(--up)' : 'var(--down)';
        const card = TM.el('div', { class: 'sig-card' },
          TM.el('div', { class: 'sig-top' },
            TM.el('span', { class: 'sig-dir ' + strengthCls, text: TM.t(sig.strength) }),
            TM.el('span', { class: 'sig-tf', text: panel.symbol + ' · ' + sig.tf }),
            TM.el('span', { class: 'sig-state ' + (sig.confirmed ? 'conf' : 'prov'), text: sig.confirmed ? TM.t('confirmed').toUpperCase() : TM.t('provisional').toUpperCase() }),
            TM.el('span', { class: 'sig-time', text: TM.fmt.ago(sig.t) })),
          TM.el('div', { class: 'sig-lv' },
            TM.el('div', {}, TM.el('div', { class: 'lbl', text: TM.t('entry') }), TM.el('div', { class: 'val', text: TM.fmt.price(sig.price, panel.meta.digits) })),
            TM.el('div', {}, TM.el('div', { class: 'lbl', text: 'SL' }), TM.el('div', { class: 'val down', text: TM.fmt.price(sig.sl, panel.meta.digits) })),
            TM.el('div', {}, TM.el('div', { class: 'lbl', text: 'TP2 · R/R' }), TM.el('div', { class: 'val up', text: TM.fmt.price(sig.tp2, panel.meta.digits) + ' · ' + TM.fmt.num(sig.rr, 1) }))),
          TM.el('div', { class: 'strength-bar' }, TM.el('i', { style: 'width:' + pctScore + '%;background:' + col })),
          TM.el('div', { class: 'sig-note', text: TM.t('invalidation') + ': ' + sig.invalidation }));
        card.addEventListener('click', () => { panel.ensureTime(sig.t); });
        pane.appendChild(card);
      });
    },
    /* ---------------- alerts ---------------- */
    renderAlerts() {
      const pane = TM.$('#tab-alerts');
      pane.innerHTML = '';
      pane.appendChild(TM.el('div', { class: 'wl-head' },
        TM.el('h4', { text: TM.t('alerts') + ' (' + TM.alerts.list.length + ')' }),
        TM.el('button', { class: 'mini-btn', html: '+ ' + TM.t('alert_new'), onclick: () => TM.ui.alertModal() })));
      if (!TM.alerts.list.length) { pane.appendChild(TM.el('div', { class: 'empty-note', text: TM.t('no_alerts') })); return; }
      for (const a of TM.alerts.list.slice().reverse()) {
        const row = TM.el('div', { class: 'al-row' + (a.active !== false ? ' active' : '') },
          TM.el('span', { class: 'al-dot' }),
          TM.el('div', { class: 'al-main' },
            TM.el('div', { class: 'al-cond', text: TM.alerts.describe(a) }),
            TM.el('div', { class: 'al-meta', text: a.sym + ' · ' + a.tf + (a.lastFired ? ' · ' + TM.t('alert_fired') + ' ' + TM.fmt.ago(a.lastFired) : '') })),
          TM.el('button', { class: 'wl-x', style: 'visibility:visible', html: TM.icon('x', 11), onclick: () => { TM.alerts.del(a.id); this.renderAlerts(); } }));
        row.addEventListener('click', (e) => { if (e.target.closest('.wl-x')) return; TM.alerts.toggle(a.id); this.renderAlerts(); });
        pane.appendChild(row);
      }
    },
    /* ---------------- news ---------------- */
    renderNews() {
      const pane = TM.$('#tab-news');
      pane.innerHTML = '';
      pane.appendChild(TM.el('div', { class: 'wl-head' }, TM.el('h4', { text: TM.t('news') })));
      pane.appendChild(TM.el('div', { class: 'empty-note' },
        TM.el('div', { style: 'margin-bottom:8px' }, TM.html2el(TM.icon('info', 22))),
        'Market news requires a licensed data provider with an API key. This static build does not bundle or fake news content — the backend phase (FastAPI + news adapter) plugs a provider in here.',
        TM.el('div', { class: 'hint', style: 'margin-top:10px' }, 'See ARCHITECTURE.md → Provider adapters / News')))
    },
    /* ---------------- notifications ---------------- */
    updateBell() {
      const unread = TM.alerts.notifs.filter(n => !n.read).length;
      const b = TM.$('#bell-count');
      if (b) { b.style.display = unread ? 'flex' : 'none'; b.textContent = unread; }
    },
    notifPop(anchor) {
      if (TM.closeMenu) TM.closeMenu();
      const pop = TM.el('div', { class: 'notif-pop' });
      const close = () => { pop.remove(); document.removeEventListener('mousedown', out, true); TM.closeMenu = null; };
      const out = (e) => { if (!pop.contains(e.target)) close(); };
      pop.appendChild(TM.el('div', { style: 'display:flex;align-items:center;padding:10px 12px;border-bottom:1px solid var(--border);font-weight:700' },
        TM.el('span', { text: TM.t('notifications') }),
        TM.el('span', { class: 'tb-spacer' }),
        TM.el('button', { class: 'mini-btn', text: TM.t('mark_read'), onclick: () => { TM.alerts.notifs.forEach(n => n.read = true); TM.store.set('notifs', TM.alerts.notifs); this.updateBell(); close(); } })));
      if (!TM.alerts.notifs.length) pop.appendChild(TM.el('div', { class: 'empty-note', text: TM.t('no_notifications') }));
      else TM.alerts.notifs.slice(0, 15).forEach(n => pop.appendChild(TM.el('div', { class: 'ntf' + (n.read ? '' : ' unread') }, TM.el('div', { text: n.title, style: 'font-weight:600' }), n.msg ? TM.el('div', { text: n.msg }) : null, TM.el('div', { class: 'n-time', text: TM.fmt.ago(n.t) + ' ago' }))));
      document.body.appendChild(pop);
      const r = anchor.getBoundingClientRect();
      pop.style.top = (r.bottom + 6) + 'px';
      let x = r.right - pop.offsetWidth;
      pop.style.left = Math.max(8, x) + 'px';
      document.addEventListener('mousedown', out, true);
      TM.closeMenu = close;
    }
  };
})();
