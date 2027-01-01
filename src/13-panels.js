/* ============================================================
   TRADEMASTER PRO — panels.js
   Chart manager (multi-chart layouts), drawing toolbar UI,
   symbol search, indicators modal, SMC settings, workspace.
   ============================================================ */

/* symbol / timeframe / type orchestration lives here */
Object.assign(ChartPanel.prototype, {
  setSymbol(sym) {
    if (!SYM_MAP[sym]) return;
    this.symbol = sym;
    this.selected = null; this.pending = null; this.measure = null;
    this.loadDrawings();
    this.smc = null; this.signals = []; this._sigPre = null; this._htf = null;
    TM.data.loadPanel(this);
    if (TM.charts && TM.charts.activeId === this.id) TM.ui.updateTopbar();
    TM.bus.emit('wsLayout');
  },
  setTF(tf) {
    if (!TM.TF_LIST.includes(tf)) return;
    this.tf = tf;
    TM.data.loadPanel(this);
    if (TM.charts && TM.charts.activeId === this.id) TM.ui.updateTopbar();
    TM.bus.emit('wsLayout');
  },
  setType(t) {
    if (!CHART_TYPES.includes(t)) return;
    this.type = t;
    this._rd = null;
    this.recomputeAll();
    this.invalidate();
    if (TM.charts && TM.charts.activeId === this.id) TM.ui.updateTopbar();
    TM.bus.emit('wsLayout');
  }
});

TM.charts = {
  panels: [], activeId: null, sync: TM.store.get('syncCh', false),
  get grid() { return TM.$('#panel-grid'); },
  create(cfg) {
    const p = new ChartPanel(this.grid, 'p' + TM.uid(), cfg);
    p.host.addEventListener('mousedown', () => this.setActive(p.id));
    this.panels.push(p);
    return p;
  },
  setActive(id) {
    this.activeId = id;
    this.panels.forEach(p => p.host.classList.toggle('focused', p.id === id));
    TM.ui.updateTopbar();
    if (TM.ui.sidebar.active === 'details' || TM.ui.sidebar.active === 'signals') TM.ui.sidebar.show(TM.ui.sidebar.active);
  },
  active() { return this.panels.find(p => p.id === this.activeId) || this.panels[0]; },
  each(fn) { this.panels.forEach(fn); },
  setLayout(l) {
    this.layout = l;
    const counts = { '1': 1, '2h': 2, '2v': 2, '3': 3, '4': 4 };
    const n = counts[l] || 1;
    this.grid.dataset.layout = l;
    while (this.panels.length > n) { const p = this.panels.pop(); TM.data.unsubscribePanel(p); p.destroy(); }
    while (this.panels.length < n) {
      const src = this.active();
      const p = this.create({ symbol: src ? src.symbol : 'BTCUSDT', tf: src ? src.tf : '15m', type: src ? src.type : 'candles', indicators: src ? src.indicators.map(i => ({ ...i, id: TM.uid() })) : [] });
      TM.data.loadPanel(p);
    }
    this.setActive(this.panels[0].id);
    TM.bus.emit('wsLayout');
  },
  syncCross(src, x, y) {
    if (!this.sync || this.panels.length < 2) return;
    const i = Math.round(src.iOfX(x));
    const t = src.timeByIdx(i);
    if (t == null) return;
    /* coalesce the per-panel overlay renders into one rAF — pointermove can
       fire far more often than frames, and each panel render is a full redraw */
    this._syncPending = t;
    if (this._syncRaf) return;
    const flush = () => {
      const t2 = this._syncPending; this._syncPending = null;
      if (t2 == null) return;
      for (const p of this.panels) {
        if (p === src) continue;
        const j = p.idxByTime(t2);
        p._syncX = j == null ? null : p.xOfI(j);
        p._renderOverlay();
      }
    };
    this._syncRaf = requestAnimationFrame(() => { this._syncRaf = 0; if (this._syncTo) { clearTimeout(this._syncTo); this._syncTo = 0; } flush(); });
    /* same rAF-death guard as ChartPanel.invalidate(): after a mobile resume
       the frame callback can be dropped and the sticky id would block every
       future sync — the wall-clock fallback keeps crosshair sync alive */
    this._syncTo = setTimeout(() => { this._syncTo = 0; if (this._syncRaf) { this._syncRaf = 0; flush(); } }, 400);
  }
};

/* ---------------- UI ---------------- */
TM.ui = TM.ui || {};
Object.assign(TM.ui, {
  updateTopbar() {
    const p = TM.charts.active();
    if (!p) return;
    TM.$('#cur-symbol').textContent = p.symbol;
    const src = TM.$('#cur-symbol-src');
    if (p.mode === 'live') {
      const tag = p.srcTag === 'binance' ? 'LIVE' : p.srcTag === 'yahoo' ? 'LIVE·YH' : p.srcTag === 'ecb' ? 'LIVE·ECB' : 'LIVE';
      src.textContent = tag; src.className = 'sym-src b-live';
    }
    else if (p.mode === 'poll') { src.textContent = 'DELAYED'; src.className = 'sym-src b-poll'; }
    else { src.textContent = 'DEMO'; src.className = 'sym-src b-demo'; }
    TM.$('#tf-label').textContent = p.tf;
    TM.$('#type-label').textContent = TM.t(CT_LABEL[p.type]);
  },

  buildToolbar() {
    const tb = TM.$('#toolbar');
    const defs = [
      ['cursor', 'tl_cursor', 'cursor'], ['crosshair', 'tl_crosshair', 'cross'], 'sep',
      ['trend', 'tl_trend', 'trend'], ['hline', 'tl_hline', 'hline'], ['vline', 'tl_vline', 'vline'], ['ray', 'tl_ray', 'ray'], 'sep',
      ['fib', 'tl_fib', 'fib'], ['fibext', 'tl_fibext', 'fibext'], ['rect', 'tl_rect', 'rect'], ['circle', 'tl_circle', 'circle'],
      ['channel', 'tl_channel', 'channel'], ['pitchfork', 'tl_pitchfork', 'pitchfork'], 'sep',
      ['text', 'tl_text', 'text'], ['brush', 'tl_brush', 'brush'], ['measure', 'tl_measure', 'ruler'],
      ['long', 'tl_long', 'longpos'], ['short', 'tl_short', 'shortpos'], 'sep'
    ];
    const setTool = (t) => {
      const p = TM.charts.active(); if (!p) return;
      p.tool = t; p.pending = null; p.selected = t === 'cursor' || t === 'crosshair' ? null : p.selected;
      p.over.style.cursor = (t === 'cursor') ? 'default' : 'crosshair';
      TM.bus.emit('tool');
    };
    const mkTool = (id, lblKey, icon) => {
      const b = TM.el('button', { class: 'tool-btn', dataset: { tool: id }, title: TM.t(lblKey), html: TM.icon(icon, 17), onclick: () => setTool(id) });
      return b;
    };
    for (const d of defs) {
      if (d === 'sep') { tb.appendChild(TM.el('div', { class: 'tool-sep' })); continue; }
      tb.appendChild(mkTool(d[0], d[1], d[2]));
    }
    tb.appendChild(TM.el('button', { class: 'tool-btn', title: TM.t('tl_lock'), html: TM.icon('lock', 16), onclick: () => TM.draw.toggleLockAll(TM.charts.active()) }));
    tb.appendChild(TM.el('button', { class: 'tool-btn', title: TM.t('tl_delete'), html: TM.icon('trash', 16), onclick: () => TM.draw.deleteSelected(TM.charts.active()) }));
    tb.appendChild(TM.el('button', { class: 'tool-btn', title: TM.t('tl_clear'), html: TM.icon('x', 16), onclick: () => TM.confirm(TM.t('confirm_clear_drawings'), () => TM.draw.clearAll(TM.charts.active())) }));
    TM.bus.on('tool', () => {
      const p = TM.charts.active(); if (!p) return;
      const priceMode = PRICE_TYPES.includes(p.type);
      TM.$$('#toolbar .tool-btn[data-tool]').forEach(b => {
        const t = b.dataset.tool;
        b.classList.toggle('active', p.tool === t);
        b.classList.toggle('disabled', priceMode && t !== 'cursor' && t !== 'crosshair');
        b.title = priceMode && t !== 'cursor' && t !== 'crosshair' ? TM.t('tf_unsupported') : TM.t({ cursor: 'tl_cursor', crosshair: 'tl_crosshair', trend: 'tl_trend', hline: 'tl_hline', vline: 'tl_vline', ray: 'tl_ray', fib: 'tl_fib', fibext: 'tl_fibext', rect: 'tl_rect', circle: 'tl_circle', channel: 'tl_channel', pitchfork: 'tl_pitchfork', text: 'tl_text', brush: 'tl_brush', measure: 'tl_measure', long: 'tl_long', short: 'tl_short' }[t] || t);
      });
      const priceable = !priceMode;
      TM.$$('#toolbar .tool-btn:not([data-tool])').forEach(b => b.classList.toggle('disabled', !priceable));
    });
    TM.bus.on('panelData', () => TM.bus.emit('tool'));
  },

  /* ---------------- menus ---------------- */
  tfMenu(anchor) {
    const p = TM.charts.active();
    TM.menu(TM.TF_LIST.map(tf => ({
      label: tf === '1s' ? tf + '  ·  ' + TM.t('tf_unsupported') : tf, icon: tf === '1s' ? 'warn' : 'clock',
      disabled: tf === '1s', checked: p.tf === tf,
      onClick: () => { p.setTF(tf); }
    })), anchor);
  },
  typeMenu(anchor) {
    const p = TM.charts.active();
    TM.menu(CHART_TYPES.map(t => ({ label: TM.t(CT_LABEL[t]), icon: t === 'candles' ? 'candles' : 'fx', checked: p.type === t, onClick: () => p.setType(t) })), anchor);
  },
  layoutMenu(anchor) {
    const items = [
      ['1', 'layout_1', 'layout'], ['2h', 'layout_2h', 'layout'], ['2v', 'layout_2v', 'layout'], ['3', 'layout_3', 'layout'], ['4', 'layout_4', 'layout'], 'sep',
      { label: TM.t('sync_ch'), icon: 'eye', checked: TM.charts.sync, onClick: () => { TM.charts.sync = !TM.charts.sync; TM.store.set('syncCh', TM.charts.sync); } }
    ];
    TM.menu(items.map(it => it === 'sep' ? it : ({ label: TM.t(it[1]), icon: it[2], checked: TM.charts.layout === it[0], onClick: () => TM.charts.setLayout(it[0]) })), anchor);
  },

  /* ---------------- symbol search ---------------- */
  symbolSearch(pickForWatchlist) {
    let cls = 'all', query = '';
    const input = TM.el('input', { class: 'side-search', placeholder: TM.t('select_sym_hint'), style: 'margin-bottom:10px' });
    const chips = TM.el('div', { class: 'chip-row' });
    const list = TM.el('div', { style: 'max-height:340px;overflow:auto' });
    /* fetch real quotes for the displayed rows (Binance batch / one ECB request for all FX / Yahoo for the rest).
       Pending symbols accumulate and one scheduled pass covers them — re-renders never starve the fetch. */
    let pickTkTimer = null;
    const pickPending = new Set();
    const fetchQuotes = (syms) => {
      syms.forEach(s => pickPending.add(s));
      if (pickTkTimer) return;
      pickTkTimer = setTimeout(() => {
        pickTkTimer = null;
        const need = [...pickPending].filter(s => { const t = TM.tickers[s]; return !(t && Date.now() - t.ts < 60000); });
        pickPending.clear();
        if (need.length) TM.data.refreshWatchTickers(need);
      }, 300);
    };
    const buildChips = () => {
      chips.innerHTML = '';
      [['all', 'all_markets']].concat(Object.entries(TM.CLASS_LABEL)).forEach(([k, lbl]) => {
        chips.appendChild(TM.el('button', { class: 'chip' + (cls === k ? ' active' : ''), text: TM.t(lbl), onclick: () => { cls = k; buildChips(); buildList(); } }));
      });
    };
    const buildList = () => {
      list.innerHTML = '';
      const q = query.toLowerCase();
      const rows = SYMBOLS.filter(s => (cls === 'all' || s.cls === cls) && (!q || s.s.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)));
      rows.slice(0, 60).forEach(s => {
        const tk = TM.tickers[s.s] || {};
        const lv = TM.tickers[s.s];
        const liveTag = s.src === 'binance' ? 'LIVE' : (lv && lv.live ? (lv.ecb ? 'LIVE·ECB' : 'LIVE·YH') : 'DEMO');
        const row = TM.el('div', { class: 'wl-row' },
          TM.el('div', { class: 'wl-mid' }, TM.el('div', { class: 'wl-sym', text: s.s }), TM.el('div', { class: 'wl-name', text: s.name + ' · ' + s.ex })),
          TM.el('div', { style: 'text-align:end' },
            TM.el('div', { class: 'wl-price', text: tk.price != null ? TM.fmt.price(tk.price, s.digits) : '—' }),
            TM.el('div', { class: 'sym-src ' + (liveTag === 'DEMO' ? 'b-demo' : 'b-live'), style: 'display:inline-block;margin-top:2px', text: liveTag })));
        row.addEventListener('click', () => {
          if (pickForWatchlist) {
            const wl = TM.ui.sidebar.wl();
            if (!wl.includes(s.s)) { wl.unshift(s.s); TM.store.set('watchlist', wl); TM.ui.sidebar.renderWatchlist(); }
            md.close(); return;
          }
          TM.charts.active().setSymbol(s.s);
          TM.ui.sidebar.renderWlRows();
          md.close();
        });
        list.appendChild(row);
      });
      if (rows.length) fetchQuotes(rows.slice(0, 60).map(s => s.s));
      if (!rows.length) list.appendChild(TM.el('div', { class: 'empty-note', text: TM.t('no_sym') }));
    };
    input.addEventListener('input', () => { query = input.value; buildList(); });
    let selIdx = -1;
    input.addEventListener('keydown', (e) => {
      const rows = TM.$$('.wl-row', list);
      if (e.key === 'ArrowDown') { selIdx = Math.min(rows.length - 1, selIdx + 1); rows.forEach((r, i) => r.classList.toggle('on', i === selIdx)); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { selIdx = Math.max(0, selIdx - 1); rows.forEach((r, i) => r.classList.toggle('on', i === selIdx)); e.preventDefault(); }
      else if (e.key === 'Enter' && rows[selIdx]) rows[selIdx].click();
    });
    buildChips(); buildList();
    /* re-render rows as quotes arrive; unsubscribe when the modal closes */
    const onTk = () => { if (!document.body.contains(list)) return; const st = list.scrollTop; buildList(); list.scrollTop = st; };
    TM.bus.on('tickers', onTk);
    const md = TM.openModal({ title: TM.t('symbol_search') + (pickForWatchlist ? ' → ' + TM.t('watchlist') : ''), icon: 'search', body: TM.el('div', {}, input, chips, list), onClose: () => { clearTimeout(pickTkTimer); pickPending.clear(); TM.bus.off('tickers', onTk); } });
    setTimeout(() => input.focus(), 30);
  },

  /* ---------------- indicators modal ---------------- */
  indicatorsModal() {
    const p = TM.charts.active();
    let q = '';
    const input = TM.el('input', { class: 'side-search', placeholder: TM.t('search_ind'), style: 'margin-bottom:10px' });
    const list = TM.el('div', { style: 'max-height:250px;overflow:auto;margin-bottom:12px' });
    const mine = TM.el('div', { style: 'max-height:200px;overflow:auto' });
    const buildList = () => {
      list.innerHTML = '';
      const ql = q.toLowerCase();
      for (const g of TM.ind.groups) {
        const items = Object.entries(TM.ind.list).filter(([k, v]) => v.group === g && (!ql || v.name.toLowerCase().includes(ql)));
        if (!items.length) continue;
        list.appendChild(TM.el('div', { class: 'sec-h', text: TM.t({ Trend: 'ind_group_trend', Momentum: 'ind_group_momentum', Volatility: 'ind_group_volatility', Volume: 'ind_group_volume' }[g] || g) }));
        items.forEach(([k, v]) => {
          list.appendChild(TM.el('div', { class: 'wl-row' },
            TM.el('div', { class: 'wl-mid' }, TM.el('div', { class: 'wl-sym', text: v.name }), TM.el('div', { class: 'wl-name', text: g })),
            TM.el('button', { class: 'mini-btn', html: '+ ' + TM.t('add'), onclick: () => {
              const inst = TM.ind.newInstance(k);
              p.indicators.push(inst);
              p.recomputeAll(); p.invalidate();
              buildMine();
              TM.toast(TM.t('added_ind') + ': ' + v.name, 'ok', 2000);
            } })));
        });
      }
    };
    const buildMine = () => {
      mine.innerHTML = '';
      if (!p.indicators.length) { mine.appendChild(TM.el('div', { class: 'empty-note', text: '—' })); return; }
      p.indicators.forEach(inst => {
        const name = inst.type === 'script' ? (inst.title || 'Script') : TM.ind.list[inst.type].name;
        const row = TM.el('div', { class: 'wl-row' + (inst.visible === false ? ' down' : '') },
          TM.el('div', { class: 'wl-mid' }, TM.el('div', { class: 'wl-sym', text: name }), TM.el('div', { class: 'wl-name', text: inst.pane === 'main' ? 'overlay' : 'sub-pane' })),
          TM.el('button', { class: 'wl-x', style: 'visibility:visible', html: TM.icon('gear', 12), title: TM.t('inputs'), onclick: () => TM.ui.indSettings(inst, p) }),
          TM.el('button', { class: 'wl-x', style: 'visibility:visible', html: TM.icon('eye', 12), title: TM.t('on') + '/' + TM.t('off'), onclick: () => { inst.visible = inst.visible === false; p.recomputeAll(); p.invalidate(); buildMine(); } }),
          TM.el('button', { class: 'wl-x', style: 'visibility:visible', html: TM.icon('x', 12), onclick: () => { p.removeIndicator(inst.id); buildMine(); } }));
        row.addEventListener('click', (e) => { if (e.target.closest('.wl-x')) return; TM.ui.indSettings(inst, p); });
        mine.appendChild(row);
      });
    };
    input.addEventListener('input', () => { q = input.value; buildList(); });
    buildList(); buildMine();
    TM.openModal({ title: TM.t('indicators_title'), icon: 'fx', wide: true, body: TM.el('div', {}, input, list, TM.el('div', { class: 'sec-h', text: TM.t('indicators_lbl') + ' · ' + p.symbol }), mine) });
  },
  indSettings(inst, panel) {
    if (inst.type === 'script') { TM.toast('Scripts are edited in the TradeScript tab.', 'info'); return; }
    const def = TM.ind.list[inst.type];
    const body = TM.el('div', {});
    if (def.inputs.length) {
      body.appendChild(TM.el('div', { class: 'sec-h', text: TM.t('inputs') }));
      const grid = TM.el('div', { class: 'grid2' });
      def.inputs.forEach(i => {
        if (i.def == null) return;
        if (i.opts) {
          const sel = TM.el('select', { dataset: { pk: i.k }, style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px;width:100%' },
            i.opts.map(([v, lk]) => TM.el('option', { value: v, text: lk ? TM.t(lk) : v })));
          sel.value = inst.inputs[i.k] != null ? inst.inputs[i.k] : i.def;
          grid.appendChild(TM.el('div', { class: 'field' }, TM.el('label', { text: i.lbl || i.k }), sel));
          return;
        }
        const f = TM.el('div', { class: 'field' }, TM.el('label', { text: i.lbl || i.k }),
          TM.el('input', { dataset: { pk: i.k }, type: 'number', step: 'any', value: inst.inputs[i.k] != null ? inst.inputs[i.k] : i.def }));
        grid.appendChild(f);
      });
      body.appendChild(grid);
    }
    body.appendChild(TM.el('div', { class: 'sec-h', text: TM.t('style') }));
    const colors = TM.el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' });
    (inst.colors || []).forEach((c, i) => {
      colors.appendChild(TM.el('input', { type: 'color', value: /^#([0-9a-f]{6})$/i.test(c) ? c : '#3b82f6', dataset: { ci: i }, style: 'width:42px;height:30px;border:1px solid var(--border2);border-radius:6px;background:none;padding:2px' }));
    });
    body.appendChild(colors);
    const cancel = TM.el('button', { class: 'btn ghost', text: TM.t('cancel'), onclick: () => md.close() });
    const ok = TM.el('button', { class: 'btn primary', text: TM.t('save2'), onclick: () => {
      TM.$$('input[data-pk]', body).forEach(inp => { inst.inputs[inp.dataset.pk] = +inp.value; });
      TM.$$('select[data-pk]', body).forEach(sel => { inst.inputs[sel.dataset.pk] = sel.value; });
      TM.$$('input[type=color]', body).forEach(inp => { inst.colors[+inp.dataset.ci] = inp.value; });
      panel.recomputeAll(); panel.invalidate();
      md.close();
    } });
    const md = TM.openModal({ title: def.name, icon: 'fx', body, footer: [cancel, ok] });
  },

  /* ---------------- SMC settings ---------------- */
  smcModal() {
    const rows = [['bos', 'smc_bos'], ['ob', 'smc_ob'], ['fvg', 'smc_fvg'], ['sweep', 'smc_sweep'], ['eqh', 'smc_eqh'], ['pd', 'smc_pd'], ['sr', 'smc_sr'], ['zigzag', 'smc_zigzag'], ['supply', 'smc_supply']];
    const body = TM.el('div', {});
    rows.forEach(([k, lbl]) => {
      const lab = TM.el('label', { class: 'switch-row' },
        TM.el('input', { type: 'checkbox', checked: TM.smc.cfg[k] ? 'checked' : null }),
        TM.el('span', { class: 'sw' }), TM.el('span', { text: TM.t(lbl) }));
      lab.querySelector('input').addEventListener('change', (e) => { TM.smc.setCfg(k, e.target.checked); TM.charts.each(p => p.invalidate()); });
      body.appendChild(lab);
    });
    body.appendChild(TM.el('div', { class: 'hint', style: 'margin-top:8px', text: 'Concepts computed on closed candles only (non-repainting).' }));
    /* ---- candlestick pattern markers ---- */
    body.appendChild(TM.el('div', { class: 'sec-h', style: 'margin-top:14px', text: TM.t('patterns_title') }));
    const master = TM.el('label', { class: 'switch-row' },
      TM.el('input', { type: 'checkbox', checked: TM.patterns.cfg.on ? 'checked' : null }),
      TM.el('span', { class: 'sw' }), TM.el('span', { text: TM.t('show_layer') }));
    master.querySelector('input').addEventListener('change', (e) => TM.patterns.setCfg('on', e.target.checked));
    body.appendChild(master);
    [['engulf', 'pat_engulf'], ['pin', 'pat_pin'], ['star', 'pat_star'], ['doji', 'pat_doji'], ['inside', 'pat_inside']].forEach(([k, lbl]) => {
      const lab = TM.el('label', { class: 'switch-row', style: TM.patterns.cfg.on ? '' : 'opacity:.55' },
        TM.el('input', { type: 'checkbox', checked: TM.patterns.cfg[k] ? 'checked' : null }),
        TM.el('span', { class: 'sw' }), TM.el('span', { text: TM.t(lbl) }));
      lab.querySelector('input').addEventListener('change', (e) => TM.patterns.setCfg(k, e.target.checked));
      body.appendChild(lab);
    });
    body.appendChild(TM.el('div', { class: 'hint', style: 'margin-top:8px', text: TM.t('pat_note') }));
    /* ---- trading session shading ---- */
    body.appendChild(TM.el('div', { class: 'sec-h', style: 'margin-top:14px', text: TM.t('sessions_title') }));
    const sessMaster = TM.el('label', { class: 'switch-row' },
      TM.el('input', { type: 'checkbox', checked: TM.sessions.cfg.on ? 'checked' : null }),
      TM.el('span', { class: 'sw' }), TM.el('span', { text: TM.t('show_layer') }));
    sessMaster.querySelector('input').addEventListener('change', (e) => TM.sessions.setCfg('on', e.target.checked));
    body.appendChild(sessMaster);
    [['asia', 'sess_asia'], ['london', 'sess_london'], ['ny', 'sess_ny']].forEach(([k, lbl]) => {
      const lab = TM.el('label', { class: 'switch-row', style: TM.sessions.cfg.on ? '' : 'opacity:.55' },
        TM.el('input', { type: 'checkbox', checked: TM.sessions.cfg[k] ? 'checked' : null }),
        TM.el('span', { class: 'sw' }), TM.el('span', { text: TM.t(lbl) }));
      lab.querySelector('input').addEventListener('change', (e) => TM.sessions.setCfg(k, e.target.checked));
      body.appendChild(lab);
    });
    body.appendChild(TM.el('div', { class: 'hint', style: 'margin-top:8px', text: TM.t('sess_note') }));
    TM.openModal({ title: TM.t('smc_title'), icon: 'gear', body });
  },

  /* ---------------- workspace ---------------- */
  saveWorkspace(silent) {
    const ws = {
      layout: TM.charts.layout,
      panels: TM.charts.panels.map(p => ({
        symbol: p.symbol, tf: p.tf, type: p.type, showVolume: p.showVolume,
        indicators: p.indicators.map(i => ({ id: i.id, type: i.type, pane: i.pane, visible: i.visible, inputs: i.inputs, colors: i.colors, title: i.title, scriptId: i.scriptId }))
      })),
      bottom: TM.$('#bottom').classList.contains('collapsed'),
      sens: TM.signals.sens
    };
    TM.store.set('ws', ws);
    if (!silent) TM.toast(TM.t('ws_saved'), 'ok', 2400, TM.icon('save'));
  },
  loadWorkspace() {
    const ws = TM.store.get('ws', null);
    const grid = TM.charts.grid;
    grid.innerHTML = '';
    TM.charts.panels.forEach(p => { try { p._ro.disconnect(); } catch (e) {} });
    TM.charts.panels = [];
    if (!ws) {
      TM.charts.setLayout('1');
      const p = TM.charts.active();
      if (p) p.setSymbol('BTCUSDT');
      TM.ui.updateTopbar();
      return;
    }
    grid.dataset.layout = ws.layout || '1';
    TM.charts.layout = ws.layout || '1';
    (ws.panels || []).forEach(pc => {
      const p = new ChartPanel(grid, 'p' + TM.uid(), pc);
      p.host.addEventListener('mousedown', () => TM.charts.setActive(p.id));
      TM.charts.panels.push(p);
      TM.data.loadPanel(p);
    });
    if (!TM.charts.panels.length) TM.charts.setLayout('1');
    TM.charts.setActive(TM.charts.panels[0].id);
    if (ws.bottom === false) TM.ui.tabs.openBottom();
    if (ws.sens) TM.signals.sens = ws.sens;
    TM.ui.updateTopbar();
  },
  resetWorkspace() {
    TM.store.del('ws');
    TM.store.del('draw'); /* legacy key */
    TM.ui.loadWorkspace();
    TM.toast(TM.t('ws_reset'), 'info');
  },
  autosave: null
});
TM.ui.autosave = TM.debounce(() => TM.ui.saveWorkspace(true), 3500);
TM.bus.on('wsLayout', () => TM.ui.autosave());
TM.bus.on('panelData', () => TM.ui.autosave());
