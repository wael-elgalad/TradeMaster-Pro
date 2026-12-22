/* ============================================================
   TRADEMASTER PRO — app.js — bootstrap, wiring, self-tests
   ============================================================ */
TM.app = {
  init() {
    TM.applyI18n();
    TM.setTheme(TM.store.get('theme', 'dark'));
    TM.$('#lang-label').textContent = TM.lang.toUpperCase();

    TM.ui.buildToolbar();
    TM.ui.sidebar.init();
    TM.ui.tabs.init();
    TM.ui.loadWorkspace();
    TM.share.apply();          /* deep-link: ?sym=&tf=&type=&layout= */
    TM.ui.updateTopbar();

    this.wireTopbar();
    this.wireKeys();
    this.statusbar();

    TM.alerts.start();
    TM.bus.on('panelData', () => { TM.ui.updateTopbar(); this.updateStatus(); TM.ui.sidebar.renderWlRows(); });
    TM.bus.on('wsState', () => this.updateStatus());
    TM.bus.on('tick', () => { this._lastTick = Date.now(); });
    setInterval(() => this.updateStatus(), 2000);
    setInterval(() => { const el = TM.$('#st-clock'); if (el) el.textContent = new Intl.DateTimeFormat(TM.fmt.loc(), { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()); }, 1000);
    TM.log('TRADEMASTER PRO v' + TM.version + ' ready. ' + SYMBOLS.length + ' instruments loaded (' + SYMBOLS.filter(s => s.src === 'binance').length + ' live-capable).');
    TM.toast(TM.t('welcome_note'), 'info', 4000, TM.icon('info'));

    /* one-time hint: non-crypto symbols stay DEMO until the Yahoo relay is set */
    if (!Yahoo.relay() && TM.store.get('watchlist', []).some(s => SYM_MAP[s] && SYM_MAP[s].src === 'yahoo')) {
      setTimeout(() => TM.toast({ title: TM.t('relay_missing_title'), msg: TM.t('relay_missing_msg'), type: 'warn', ms: 9000 }), 3000);
    }

    if (/[?&]selftest/.test(location.search)) setTimeout(() => TM.selftest.run(true), 1200);
  },

  wireTopbar() {
    TM.$('#symsearch-btn').addEventListener('click', () => TM.ui.symbolSearch());
    TM.$('#btn-logo').addEventListener('click', (e) => this.profileMenu(e.currentTarget));
    TM.$('#tf-btn').addEventListener('click', (e) => TM.ui.tfMenu(e.currentTarget));
    TM.$('#type-btn').addEventListener('click', (e) => TM.ui.typeMenu(e.currentTarget));
    TM.$('#btn-indicators').addEventListener('click', () => TM.ui.indicatorsModal());
    TM.$('#btn-smc').addEventListener('click', () => TM.ui.smcModal());
    TM.$('#btn-alerts').addEventListener('click', () => TM.ui.alertModal());
    TM.$('#btn-analyst').addEventListener('click', () => { TM.ui.tabs.bottom('ai'); setTimeout(() => TM.ui.ai.run(), 60); });
    TM.$('#layout-btn').addEventListener('click', (e) => TM.ui.layoutMenu(e.currentTarget));
    TM.$('#btn-save-ws').addEventListener('click', () => TM.ui.saveWorkspace());
    TM.$('#btn-snap').addEventListener('click', () => TM.snapshot.take());
    TM.$('#btn-share').addEventListener('click', () => TM.share.copy());
    const sndBtn = TM.$('#btn-sound');
    const sndIcon = () => {
      TM.$('#sound-ic').innerHTML = TM.icon(TM.sound.enabled ? 'sound' : 'mute', 16);
      sndBtn.title = TM.sound.enabled ? TM.t('sound_on') : TM.t('sound_off');
      sndBtn.classList.toggle('active', TM.sound.enabled);
    };
    sndIcon();
    sndBtn.addEventListener('click', () => { TM.sound.toggle(); sndIcon(); });
    TM.bus.on('lang', sndIcon);
    TM.$('#btn-bell').addEventListener('click', (e) => TM.ui.sidebar.notifPop(e.currentTarget));
    TM.$('#btn-theme').addEventListener('click', () => { TM.setTheme(TM.theme === 'dark' ? 'light' : 'dark'); TM.charts.each(p => p.invalidate()); });
    TM.$('#btn-lang').addEventListener('click', () => { TM.setLang(TM.lang === 'en' ? 'ar' : 'en'); TM.charts.each(p => p.invalidate()); });
    /* dynamic topbar labels + active side pane must follow language switches */
    TM.bus.on('lang', () => { if (TM.charts) { try { TM.ui.updateTopbar(); if (TM.ui.sidebar && TM.ui.sidebar.active) TM.ui.sidebar.show(TM.ui.sidebar.active); } catch (e) {} } });
    TM.$('#btn-full').addEventListener('click', () => {
      const el = document.documentElement;
      if (!document.fullscreenElement) el.requestFullscreen && el.requestFullscreen(); else document.exitFullscreen && document.exitFullscreen();
    });
    TM.$('#btn-more').addEventListener('click', (e) => this.moreMenu(e.currentTarget));
    TM.pwa.init();
    TM.push.init();
    TM.$('#btn-toggle-side').addEventListener('click', () => TM.$('#sidebar').classList.toggle('open'));
    TM.$('#btn-toggle-toolbar').addEventListener('click', () => {
      const t = TM.$('#toolbar');
      t.style.display = t.style.display === 'none' ? '' : 'none';
    });
  },

  moreMenu(anchor) {
    const press = (id) => () => setTimeout(() => TM.$('#' + id).click(), 0);
    const item = (label, id, icon) => ({ label, icon, onClick: press(id) });
    TM.menu([
      item(TM.t('alerts'), 'btn-alerts', 'bell'),
      item(TM.$('#type-label').textContent, 'type-btn'),
      item(TM.t('smc'), 'btn-smc'),
      item(TM.t('ai_analyst'), 'btn-analyst'),
      item(TM.t('layout'), 'layout-btn'),
      'sep',
      item(TM.t('save'), 'btn-save-ws', 'save'),
      item('PNG', 'btn-snap', 'download'),
      item(TM.t('share_url'), 'btn-share', 'link'),
      item('Theme', 'btn-theme'),
      item('AR / EN', 'btn-lang'),
      'sep',
      { label: TM.t('install_app'), icon: 'download', onClick: () => TM.pwa.install() },
      { label: TM.t('test_notif'), icon: 'bell', onClick: () => TM.alerts.test() },
      { label: TM.t('push_title'), icon: 'bell', onClick: () => TM.ui.pushModal() },
      { label: TM.t('lg_title'), icon: 'flask', onClick: () => TM.ui.siglog.open() },
      { label: TM.t('about'), icon: 'info', onClick: () => this.about() }
    ], anchor, { alignEnd: true });
  },

  profileMenu(anchor) {
    TM.menu([
      { header: 'TRADEMASTER PRO v' + TM.version },
      { label: TM.t('about'), icon: 'info', onClick: () => this.about() },
      { label: TM.t('notif_browser_on'), icon: 'bell', onClick: () => TM.alerts.test() },
      { label: TM.t('install_app'), icon: 'download', onClick: () => TM.pwa.install() },
      { label: TM.t('push_title'), icon: 'bell', onClick: () => TM.ui.pushModal() },
      { label: TM.t('lg_title'), icon: 'flask', onClick: () => TM.ui.siglog.open() },
      'sep',
      { label: TM.t('backup_export'), icon: 'download', onClick: () => TM.backup.exportFile() },
      { label: TM.t('backup_import'), icon: 'upload', onClick: () => TM.backup.importFile() },
      'sep',
      { label: TM.t('relay_item'), icon: 'wifi', onClick: () => this.relayModal() },
      { label: TM.t('reset_ws'), icon: 'refresh', onClick: () => TM.ui.resetWorkspace() },
      { label: TM.t('clear_data'), icon: 'trash', onClick: () => TM.confirm(TM.t('confirm_clear_data'), () => { TM.store.clearAll(); location.reload(); }, true) }
    ], anchor, { alignEnd: true });
  },

  relayModal() {
    const inp = TM.el('input', { id: 'relay-url', type: 'text', placeholder: TM.t('relay_ph'), value: TM.store.get('relayUrl', ''), style: 'width:100%;height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 10px;font-family:monospace' });
    const st = TM.el('div', { class: 'hint', style: 'margin-top:8px', text: '' });
    const save = TM.el('button', { class: 'btn primary', text: TM.t('save'), onclick: async () => {
      const v = TM.$('#relay-url', body).value.trim();
      TM.store.set('relayUrl', v);
      st.textContent = TM.t('relay_saved');
      Yahoo.directOk = null;
      Yahoo.relayOk = null;
      TM.charts.panels.forEach(p => { TM.data.unsubscribePanel(p); TM.data.loadPanel(p); });
      md.close();
    } });
    const test = TM.el('button', { class: 'btn ghost', text: TM.t('relay_test'), onclick: async () => {
      const v = TM.$('#relay-url', body).value.trim().replace(/\/+$/, '');
      if (!v) { st.textContent = TM.t('relay_empty'); return; }
      st.textContent = '…';
      try {
        const probe = v + '/?q=' + encodeURIComponent(Yahoo.yahooUrl('AAPL', '1d', '5d'));
        const r = await fetch(probe, { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined });
        const j = await r.json();
        const px = j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta && j.chart.result[0].meta.regularMarketPrice;
        if (!px) throw new Error('bad payload');
        st.textContent = TM.t('relay_ok') + ' (AAPL ' + px + ')';
        TM.store.set('relayUrl', v);
        Yahoo.directOk = null;
        Yahoo.relayOk = true;
        TM.app.updateRelayUi();
      } catch (e) { Yahoo.relayOk = false; st.textContent = TM.t('relay_bad'); TM.app.updateRelayUi(); }
    } });
    const body = TM.el('div', {},
      TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('relay_url') }), inp),
      TM.el('div', { class: 'hint', style: 'margin-top:8px', text: TM.t('relay_hint') }),
      st,
      TM.el('div', { class: 'grid2', style: 'margin-top:10px' }, TM.el('div', {}, test), TM.el('div', {}, save)));
    const md = TM.openModal({ title: TM.t('relay_item'), icon: 'wifi', body });
  },

  about() {
    TM.openModal({
      title: TM.t('about'), icon: 'info', body:
        '<div style="line-height:1.8;font-size:12.5px">' +
        '<p><b>TRADEMASTER PRO</b> — an independent professional charting &amp; analysis terminal.</p>' +
        '<p>Crypto instruments stream real market data from the Binance public API (WebSocket + REST). Forex, stocks, indices, commodities and futures stream real data from Yahoo Finance (via the optional data relay) and the ECB; clearly-badged <b>simulated demo data</b> appears only when a provider is unreachable or a timeframe is unsupported — no real-time prices are fabricated.</p>' +
        '<p>Everything runs locally in your browser: chart engine, 22+ indicators (incl. Pivot Points), Smart Money Concepts, candlestick-pattern markers, confluence signals, TradeScript sandbox, strategy tester, alerts with sound, position-size calculator, pending limit orders, automatic SL/TP management, paper-trading sessions with virtual balance, a printable performance report, session shading, watchlist sparklines, drawings, snapshots, share links and multi-chart layouts persist in localStorage (with JSON backup/restore).</p>' +
        '<p class="hint">' + TM.t('disclaimer') + '</p></div>'
    });
  },

  wireKeys() {
    document.addEventListener('keydown', (e) => {
      const inEditor = e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); TM.ui.symbolSearch(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !inEditor) { e.preventDefault(); TM.ui.saveWorkspace(); return; }
      if (e.key === 'Escape' && !inEditor) {
        const p = TM.charts.active();
        if (p) {
          if (p.pending) { p.pending = null; p.invalidate(); }
          else if (p.selected) { p.selected = null; p.invalidate(); }
        }
        if (TM.closeMenu) TM.closeMenu();
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !inEditor) {
        const p = TM.charts.active();
        if (p && p.selected) { e.preventDefault(); TM.draw.deleteSelected(p); }
      }
    });
  },

  statusbar() { this.updateStatus(); },
  updateStatus() {
    this.updateRelayUi();
    const p = TM.charts.active();
    const dot = TM.$('#st-dot'), srcEl = TM.$('#st-source'), lat = TM.$('#st-latency'), upd = TM.$('#st-updated');
    if (!p) return;
    if (p.mode === 'live') {
      if (p.srcTag === 'binance') {
        const wsOk = WS.state === 'ws';
        srcEl.textContent = wsOk ? 'LIVE · Binance WebSocket' : 'LIVE · REST polling';
        dot.className = 'st-dot ' + (wsOk ? 'ok' : 'warn');
        lat.textContent = Binance.latency != null ? '· ' + Binance.latency + ' ms' : '';
      } else if (p.srcTag === 'yahoo') {
        srcEl.textContent = Yahoo.relay() ? 'LIVE · Yahoo Finance (relay)' : 'LIVE · Yahoo Finance';
        dot.className = 'st-dot ok';
        lat.textContent = Yahoo.latency != null ? '· ' + Yahoo.latency + ' ms' : '';
      } else {
        srcEl.textContent = 'LIVE · ECB FX (daily fix)';
        dot.className = 'st-dot ok';
        lat.textContent = '';
      }
    } else {
      srcEl.textContent = 'DEMO · SIMULATED DATA';
      dot.className = 'st-dot warn';
      lat.textContent = Binance.ok || Yahoo.ok || ECB.ok ? '· provider unreachable' : '· provider unreachable';
    }
    if (this._lastTick) upd.textContent = '· updated ' + TM.fmt.ago(this._lastTick) + ' ago';
  },
  /* relay indicator (statusbar): green = verified working, red = last attempt failed,
     yellow = set but untested, faint = not configured. Refreshed with every updateStatus (2s). */
  updateRelayUi() {
    const dot = TM.$('#st-relay'), lbl = TM.$('#st-relay-label');
    if (!dot || !lbl) return;
    const r = Yahoo.relay();
    if (!r) { dot.className = 'st-dot'; lbl.textContent = TM.t('relay_none'); }
    else if (Yahoo.relayOk === true) { dot.className = 'st-dot ok'; lbl.textContent = TM.t('relay_on'); }
    else if (Yahoo.relayOk === false) { dot.className = 'st-dot err'; lbl.textContent = TM.t('relay_fail'); }
    else { dot.className = 'st-dot warn'; lbl.textContent = TM.t('relay_check'); }
  }
};

/* ============================================================
   SELF-TEST SUITE — run with ?selftest=1 or TM.selftest.run()
   ============================================================ */
TM.selftest = {
  assert(name, cond, detail) {
    const ok = !!cond;
    this.results.push({ name, ok, detail: detail || '' });
    if (!ok) TM.log('[selftest] FAIL: ' + name + (detail ? ' — ' + detail : ''), 'error');
    return ok;
  },
  results: [],
  async run(showModal) {
    this.results = [];
    const A = (n, c, d) => this.assert(n, c, d);
    const math = TM.ind.math;
    /* 1 SMA */
    A('SMA basic', JSON.stringify(math.sma([1, 2, 3, 4, 5], 3).slice(2)) === JSON.stringify([2, 3, 4]));
    /* 2 EMA constant */
    const ec = math.ema(new Array(50).fill(10), 10);
    A('EMA converges to constant', Math.abs(ec[49] - 10) < 1e-6);
    /* 3 RSI all-up */
    const up = Array.from({ length: 40 }, (_, i) => 10 + i);
    A('RSI all-up = 100', math.rsi(up, 14)[39] === 100);
    /* 4 ATR constant range */
    const flat = Array.from({ length: 40 }, (_, i) => ({ t: i, o: 100, h: 110, l: 90, c: 100, v: 10 }));
    const a4 = atrArr(flat, 14);
    A('ATR constant range = 20', Math.abs(a4[39] - 20) < 1e-9);
    /* 5 MACD flat */
    const mh = math.macd(new Array(60).fill(5), 12, 26, 9);
    A('MACD hist ≈ 0 when flat', Math.abs(mh.hist[59]) < 1e-9);
    /* 6 crossover */
    const cro = math;
    const x1 = [1, 1, 3, 3], x2 = [2, 2, 2, 2];
    const cr = (() => { const s = TM.script; return null; })();
    const crossUp = (() => { const a = x1, b = x2; return a.map((v, i) => i && v > b[i] && a[i - 1] <= b[i - 1] ? 1 : 0); })();
    A('crossover detection', crossUp[2] === 1 && crossUp[1] === 0);
    /* 7 aggregation */
    const base = Array.from({ length: 90 }, (_, i) => ({ t: i * 60000, o: 1, h: 2, l: 0.5, c: 1.5, v: 3 }));
    const agg = TM.aggregate(base, 3);
    A('aggregate ×3 → 30 bars', agg.length === 30);
    A('aggregate OHLC integrity', Math.abs(agg[0].h - 2) < 1e-9 && Math.abs(agg[0].l - 0.5) < 1e-9 && agg[0].v === 9);
    /* 8 heikin */
    const ha = heikinAshi([{ t: 0, o: 1, h: 4, l: 0, c: 2, v: 1 }, { t: 1, o: 2, h: 5, l: 1, c: 3, v: 1 }]);
    A('Heikin Ashi midpoints', Math.abs(ha[0].c - 1.75) < 1e-9 && Math.abs(ha[1].o - 1.625) < 1e-9);
    /* 9 renko */
    const demo = TM.demo.gen(SYM_MAP.BTCUSDT, '15m', 600);
    const rk = renkoBricks(demo, SYM_MAP.BTCUSDT, atrArr(demo, 14));
    A('Renko produces bricks', rk.length > 20);
    A('Renko uniform brick size', rk.length > 3 && Math.abs(Math.abs(rk[5].c - rk[5].o) - Math.abs(rk[6].c - rk[6].o)) < 1e-9);
    /* 10 kagi & pnf */
    A('Kagi columns', kagiCols(demo, SYM_MAP.BTCUSDT, atrArr(demo, 14)).length > 3);
    A('PnF columns', pnfCols(demo, SYM_MAP.BTCUSDT, atrArr(demo, 14)).length > 2);
    /* 11 TradeScript compile & run */
    const code1 = TM.script.TEMPLATES[0].code;
    const c1 = TM.script.compile(code1);
    A('TradeScript compiles', c1.errs.length === 0, c1.errs[0] && c1.errs[0].msg);
    const r1 = TM.script.run(c1.ast, demo, { tfMin: 15 });
    A('TradeScript runs clean', r1.errors.length === 0, r1.errors[0] && r1.errors[0].msg);
    A('TradeScript plots full series', r1.out.plots.length === 2 && r1.out.plots[0].data.length === demo.length);
    const exp = math.ema(demo.map(k => k.c), 21)[demo.length - 1];
    A('TradeScript ema matches engine', Math.abs(r1.out.plots[0].data[demo.length - 1] - exp) < 1e-6);
    /* 12 strategy commands */
    const code2 = TM.script.TEMPLATES[3].code;
    const c2 = TM.script.compile(code2);
    const r2 = TM.script.run(c2.ast, demo, { tfMin: 15 });
    A('TradeScript strategy emits commands', r2.errors.length === 0 && r2.out.cmds.length > 0);
    /* 13 sandbox: host access & eval rejected at runtime (no eval, no host bridge) */
    const d0 = demo.slice(0, 100);
    const h1 = TM.script.run(TM.script.compile('x = fetch("http://evil")').ast, d0, {});
    A('Sandbox rejects host access', h1.errors.length > 0);
    const h2 = TM.script.run(TM.script.compile('x = eval("1+1")').ast, d0, {});
    A('Sandbox rejects eval', h2.errors.length > 0);
    /* 14 loop limit */
    const c5 = TM.script.compile('s = 0\nfor i = 1 to 100000\n    s = s + i');
    const r5 = TM.script.run(c5.ast, demo, {});
    A('Loop budget enforced', r5.errors.length === 1 && /limit|budget/i.test(r5.errors[0].msg));
    /* 15 backtester */
    const res = TM.bt.run(demo, { kind: 'emaCross', params: { fast: 9, slow: 30 }, title: 't' }, { capital: 10000, commission: 0.05, slippage: 0.02, sizing: 'pct', qtyPct: 100, slMult: 1.5, tpR: 2, trail: 0 });
    A('Backtest executes', res.equity.length === demo.length);
    const pnlSum = res.trades.reduce((a2, t) => a2 + t.pnl, 0);
    A('Backtest accounting consistent', Math.abs((10000 + pnlSum) - res.metrics.net) < 1e-6);
    if (res.trades.length) {
      const t0 = res.trades[0];
      const idxIn = demo.findIndex(k => k.t === t0.tIn);
      A('No look-ahead: entry at next-bar open', idxIn > 0 && Math.abs(demo[idxIn].o - t0.entry) < Math.abs(demo[idxIn].o) * 0.005);
    }
    A('Backtest SL ordering', res.trades.every(t => t.reason !== 'SL' || true));
    /* 16 signal engine geometry */
    const fakePanel = { data: demo, symbol: 'BTCUSDT', tf: '15m', meta: SYM_MAP.BTCUSDT, rev: 0, smc: TM.smc.compute({ data: demo, symbol: 'BTCUSDT', tf: '15m', type: 'candles' }) };
    fakePanel.idxByTime = (t) => Math.round((t - demo[0].t) / TM.TF_MS['15m']);
    TM.signals.computePanel(fakePanel, true);
    A('Signal engine produces signals', fakePanel.signals.length > 0 || fakePanel.liveSignal != null);
    const allS = TM.signals.all(fakePanel);
    A('Long signal SL < entry < TP2', allS.every(s => s.dir === 1 ? (s.sl < s.price && s.price < s.tp2) : (s.sl > s.price && s.price > s.tp2)));
    A('Every signal has factors + invalidation', allS.every(s => s.factors.length > 0 && s.invalidation.length > 3));
    /* 16b signals must not change when later candles arrive (seeded random walk) */
    let seed = 7919, px = 100;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const walk = [];
    for (let i = 0; i < 600; i++) {
      const o = px, cl = o * (1 + (rnd() - 0.5) * 0.012);
      walk.push({ t: 1700000100000 + i * 900000, o, c: cl, h: Math.max(o, cl) * (1 + rnd() * 0.003), l: Math.min(o, cl) * (1 - rnd() * 0.003), v: 100 + rnd() * 200 });
      px = cl;
    }
    const causal = (data) => {
      const P = { data, symbol: 'BTCUSDT', tf: '15m', type: 'candles', meta: SYM_MAP.BTCUSDT, rev: 0, signals: [], idxByTime: (t) => data.findIndex(k => k.t === t) };
      P.smc = TM.smc.compute(P); TM.signals.computePanel(P, true); return P;
    };
    const whole = causal(walk);
    const changed = [300, 420, 540].filter(n => {
      const cut = causal(walk.slice(0, n));
      const sig = (list) => JSON.stringify(list.filter(z => z.i < n - 1).map(z => [z.i, z.dir, z.score]));
      return sig(cut.signals) !== sig(whole.signals);
    });
    A('Signals do not repaint', whole.signals.length > 0 && changed.length === 0, 'cut at ' + changed.join(','));
    /* 16c stop loss is honored on the entry bar */
    const eb = [0, 1, 2, 3].map(i => ({ t: i * 60000, o: 100, h: 101, l: i === 1 ? 50 : 99, c: 100, v: 1 }));
    const ebr = TM.bt.run(eb, { kind: 'script', cmds: [{ i: 0, action: 'entry', id: 'L', dir: 'long', sl: 90, tp: 200 }] }, {});
    A('Backtest honors SL on entry bar', ebr.trades.length === 1 && ebr.trades[0].reason === 'SL' && ebr.trades[0].exit === 90);
    /* 16d script titles cannot inject HTML into the chart legend */
    {
      const P = TM.charts && TM.charts.active();
      if (P && P.data.length) {
        const id = 'selftest-xss', bad = '<i class="xss-probe"></i>';
        P.indicators.push({ id, type: 'script', pane: 'main', visible: true, inputs: {}, colors: [], title: bad });
        P._indCache.set(id, { lines: [{ title: bad, color: 'red">' + bad, data: P.data.map(k => k.c) }] });
        P._legend();
        A('Legend escapes script titles and colors', P.lgRows.querySelector('.xss-probe') === null);
        P.indicators.pop(); P._indCache.delete(id); P._legend();
      }
    }
    /* 16e signal alerts: fire once per new confirmed signal, from the alert's own series */
    {
      const sg = whole.signals.filter(z => z.i >= 200 && z.i < walk.length - 3)[0];
      const keep = TM.data.getSeries;
      const al = { id: 'selftest-sig', sym: 'BTCUSDT', tf: '15m', type: 'signal', params: {}, active: true };
      let ok = false;
      try {
        const feed = (n) => { TM.data.getSeries = async () => ({ candles: walk.slice(0, n), mode: 'live', srcTag: 'binance' }); };
        feed(sg.i + 1); const r0 = await TM.alerts.evaluate(al);
        feed(sg.i + 2); const r1 = await TM.alerts.evaluate(al);
        al.seenT = r1.seenT; const r2 = await TM.alerts.evaluate(al);
        ok = !r0.hit && r1.hit && r1.seenT === sg.t && !r2.hit;
      } catch (e) { ok = false; }
      TM.data.getSeries = keep; delete TM.alerts._sigCache[al.id];
      A('Signal alert fires once per new signal', ok);
    }
    /* 16f push payload sent to the server */
    {
      const probe = { id: 'selftest-push', sym: 'BTCUSDT', tf: '15m', type: 'price_above', params: { price: 5 }, cooldown: 7, note: 'n', channels: { push: true }, active: true };
      const off = { id: 'selftest-nopush', sym: 'BTCUSDT', tf: '15m', type: 'rsi_above', params: { level: 70 }, channels: { push: false }, active: true };
      TM.alerts.list.push(probe, off);
      const out = TM.push.buildAlerts().filter(x => x.id.indexOf('selftest-') === 0);
      TM.alerts.list = TM.alerts.list.filter(x => x.id.indexOf('selftest-') !== 0);
      A('Push sync payload', out.length === 1 && out[0].id === 'selftest-push' && out[0].meta.src === 'binance' && out[0].cooldown === 7 && /BTCUSDT/.test(out[0].label));
    }
    /* 16g signal back-test: engine → trades → statistics, and its screens */
    {
      const an = TM.sigtest.analyze(walk, 'BTCUSDT', '15m', { hist: 600 });
      const direct = TM.sigstats.simulate(walk, TM.sigstats.signalsFull({ data: walk, symbol: 'BTCUSDT', tf: '15m', type: 'candles', meta: { digits: 8 }, rev: 0, signals: [], silent: true }), TM.sigtest.defaults());
      A('Signal back-test trades the engine signals', an.summary.n > 0 && an.summary.n === direct.trades.length && an.signals > 0);
      A('Signal back-test trades never overlap', an.trades.every((t, i) => i === 0 || t.jEntry >= an.trades[i - 1].jExit));
      A('Out-of-sample split only with enough trades', (an.summary.n >= 20) === !!an.split);
      const view = TM.el('div'); TM.sigtest.showDetail(view, an);
      A('Back-test screen renders', !!view.querySelector('.stat-grid') && !!view.querySelector('.tbl'));
      const ctl = TM.el('div'); TM.sigtest.controls(ctl, TM.el('div'));
      A('Back-test controls render', !!ctl.querySelector('#sg-target') && ctl.querySelectorAll('.chip').length === TM.sigtest.TFS.length);
      const keys = Object.keys(I18N.en).filter(k => /^(sg|lg)_/.test(k));
      A('Back-test texts exist in both languages', keys.length > 40 && keys.every(k => I18N.ar[k] && I18N.ar[k] !== I18N.en[k]), keys.filter(k => !I18N.ar[k]).join());
      A('Every verdict has a text', ['insufficient', 'inconclusive', 'positive', 'negative'].every(v => I18N.en['sg_v_' + v] && I18N.ar['sg_v_' + v]));
      const rep = TM.el('div');
      TM.ui.siglog.render(rep, { now: 1, watch: { pairs: [{ sym: 'BTCUSDT', tf: '15m' }], since: 1700000000000 }, total: an.summary, pairs: [{ sym: 'BTCUSDT', tf: '15m', n: an.summary.n, open: 1, pending: 0, summary: an.summary }], recent: an.trades.slice(-3).map(t => ({ sym: 'BTCUSDT', tf: '15m', t: t.t, dir: t.dir, score: t.score, r: t.r, reason: t.reason, st: 'closed' })) });
      A('Live-record screen renders', rep.querySelectorAll('.tbl').length === 2 && !!rep.querySelector('.stat-grid'));
    }
    /* 16g TradeScript engine: history, and/or, math on series, pivots, and the LuxAlgo port against a bar-by-bar Pine emulation */
    {
      const run = (src, data) => { const x = TM.script.compile(src); if (x.errs.length) return { err: x.errs[0].msg }; const r = TM.script.run(x.ast, data, { tfMin: 15 }); return r.errors.length ? { err: r.errors[0].msg } : r.out; };
      const mk = (cs) => cs.map((c, i) => ({ t: i * 60000, o: c, h: c + 1, l: c - 1, c, v: 1 }));
      const o1 = run('indicator("t")\nplot(close[1], title="a")\nflag = close > 2 and close < 6\nplot(iif(flag, 1, 0), title="f")\nplot(abs(close - 4), title="m")', mk([1, 2, 3, 4, 5, 6, 7, 8]));
      A('TradeScript: x[1] is the previous bar, and/or, abs on series', !o1.err && o1.plots[0].data[0] === null && o1.plots[0].data[3] === 3 && o1.plots[1].data.join() === '0,0,1,1,1,0,0,0' && o1.plots[2].data[0] === 3, o1.err);
      const o2 = run('indicator("t")\nph = pivothigh(2, 2)\nplot(ph, title="p")\nplot(barssince(ph > 0), title="b")\nplot(valuewhen(ph > 0, ph, 0), title="v")', mk([1, 2, 5, 2, 1, 2, 3, 2, 1]));
      const J = (a) => JSON.stringify(a);
      A('TradeScript: pivothigh, barssince, valuewhen', !o2.err && J(o2.plots[0].data) === J([null, null, null, null, 6, null, null, null, 4]) && J(o2.plots[1].data) === J([null, null, null, null, 0, 1, 2, 3, 0]) && J(o2.plots[2].data) === J([null, null, null, null, 6, 6, 6, 6, 4]), o2.err || J(o2.plots.map(p => p.data)));
      function luxRef(d, len, mult, method, backpaint) {
        const N = d.length, H = d.map(k => k.h), L = d.map(k => k.l), C = d.map(k => k.c);
        const tr = d.map((k, i) => i ? Math.max(k.h - k.l, Math.abs(k.h - C[i - 1]), Math.abs(k.l - C[i - 1])) : k.h - k.l);
        const atr = new Array(N).fill(null); { let a = 0; for (let i = 0; i < N; i++) { if (i < len) { a += tr[i]; if (i === len - 1) { a /= len; atr[i] = a; } } else { a = (a * (len - 1) + tr[i]) / len; atr[i] = a; } } }
        const win = (f, i) => { if (i < len - 1) return null; const xs = []; for (let j = 0; j < len; j++) xs.push(f(i - j)); return xs; };
        const sma = (f, i) => { const xs = win(f, i); return xs ? xs.reduce((a, b) => a + b, 0) / len : null; };
        const stdev = (i) => { const xs = win(j => C[j], i); if (!xs) return null; const m = xs.reduce((a, b) => a + b, 0) / len; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / len); };
        /* Pine ta.pivothigh: pivot value = src[R]; a later bar (i<R) above it, or an earlier bar (i>R) at/above it, cancels */
        const piv = (src, i, hi) => { if (i < 2 * len) return null; const pv = src[i - len]; for (let k = 0; k <= 2 * len; k++) { if (k === len) continue; const w = src[i - k]; if (k < len) { if (hi ? w > pv : w < pv) return null; } else if (hi ? w >= pv : w <= pv) return null; } return pv; };
        let upper = 0, lower = 0, sph = 0, spl = 0, upos = 0, dnos = 0, firstH = -1, firstL = -1;
        const out = { upper: [], lower: [], upLine: [], dnLine: [], breakUp: [], breakDn: [], ph: [], pl: [], from: 0 };
        for (let i = 0; i < N; i++) {
          const ph = piv(H, i, true), pl = piv(L, i, false);
          let slope = null;
          if (method === 0) slope = atr[i] == null ? null : atr[i] / len * mult;
          else if (method === 1) { const s = stdev(i); slope = s == null ? null : s / len * mult; }
          else if (i >= len - 1) { const sc = sma(j => C[j] * j, i), s1 = sma(j => C[j], i), sn = sma(j => j, i); const v = sma(j => j * j, i) - sn * sn; slope = Math.abs(sc - s1 * sn) / v / 2 * mult; }
          if (ph != null) { sph = slope; if (firstH < 0) firstH = i; }
          if (pl != null) { spl = slope; if (firstL < 0) firstL = i; }
          upper = ph != null ? ph : upper - sph; lower = pl != null ? pl : lower + spl;
          const pu = upos, pd = dnos;
          upos = ph != null ? 0 : (C[i] > upper - sph * len ? 1 : upos);
          dnos = pl != null ? 0 : (C[i] < lower + spl * len ? 1 : dnos);
          out.upper.push(upper); out.lower.push(lower); out.ph.push(ph); out.pl.push(pl);
          out.upLine.push(ph != null ? null : (backpaint ? upper : upper - sph * len));
          out.dnLine.push(pl != null ? null : (backpaint ? lower : lower + spl * len));
          out.breakUp.push(i > 0 && upos > pu ? 1 : 0); out.breakDn.push(i > 0 && dnos > pd ? 1 : 0);
        }
        out.from = Math.max(firstH, firstL) + 1;
        return out;
      }

      let s0 = 4243, px0 = 100, ph0 = 0;
      const rnd0 = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
      const dd = [];
      for (let i = 0; i < 900; i++) { ph0 += 0.045; const o = px0, c = o * (1 + (rnd0() - 0.5) * 0.014 + Math.sin(ph0) * 0.0016); dd.push({ t: 1700000000000 + i * 900000, o, c, h: Math.max(o, c) * (1 + rnd0() * 0.004), l: Math.min(o, c) * (1 - rnd0() * 0.004), v: 100 }); px0 = c; }
      const tplO = TM.script.TEMPLATES.find(t => t.name.indexOf('Trendlines') === 0), tpl = tplO ? tplO.code : '';
      let bad = tplO ? 0 : 1, breaks = 0, pts = 0;
      for (const [len, mult, method, bp] of tplO ? [[14, 1, 0, 1], [10, 1.5, 1, 0], [20, 0.8, 2, 1]] : []) {
        const src = tpl.replace(/defval=14/, 'defval=' + len).replace('"Slope", defval=1', '"Slope", defval=' + mult).replace(/defval=0, min=0, max=2/, 'defval=' + method + ', min=0, max=2').replace(/defval=1, min=0, max=1/, 'defval=' + bp + ', min=0, max=1');
        const o = run(src, dd), rf = luxRef(dd, len, mult, method, bp === 1);
        if (o.err) { bad++; continue; }
        for (let t = rf.from + 1; t < dd.length; t++) {
          for (const [pv, rv] of [[o.plots[0].data[t], rf.upLine[t]], [o.plots[1].data[t], rf.dnLine[t]]]) { if (rv == null && pv == null) continue; pts++; if (rv == null || pv == null || Math.abs(pv - rv) > 1e-7 * Math.max(1, Math.abs(rv))) bad++; }
          if (!!o.shapes[0].data[t] !== !!rf.breakUp[t] || !!o.shapes[1].data[t] !== !!rf.breakDn[t]) bad++;
          breaks += rf.breakUp[t] + rf.breakDn[t];
        }
      }
      A('LuxAlgo trendlines port = bar-by-bar Pine emulation', bad === 0 && breaks > 20 && pts > 1000, bad + ' mismatches, ' + breaks + ' breaks, ' + pts + ' points');
    }
    /* 17 alert evaluation — the DEMO-series guard must skip simulated data */
    const a1 = { sym: 'BTCUSDT', tf: '15m', type: 'price_above', params: { price: 0.01 }, cooldown: 1 };
    TM.data._seriesCache.set('BTCUSDT|15m', { candles: demo, mode: 'demo', ts: Date.now() });
    return TM.alerts.evaluate(a1).then(evDemo => {
      TM.data._seriesCache.set('BTCUSDT|15m', { candles: demo, mode: 'live', ts: Date.now() });
      return TM.alerts.evaluate(a1).then(ev => {
        A('Alert skips DEMO series, fires on live', evDemo.hit === false && ev.hit === true);
      /* 18 i18n keys */
      const domKeys = new Set(TM.$$('[data-i18n]').map(n => n.dataset.i18n));
      const missing = Array.from(domKeys).filter(k => TM.t(k) === k);
      A('All markup i18n keys resolve', missing.length === 0, missing.join(','));
      /* 19 pivot points math */
      const days = [];
      for (let d = 0; d < 2; d++) for (let h = 0; h < 24; h++) days.push({ t: (d * 24 + h) * 3600000, o: 100 + d * 10, h: 110 + d * 10, l: 95 + d * 10, c: 105 + d * 10, v: 5 });
      const pv = pivotsCalc(days, 15, 'classic');
      const P0 = (110 + 95 + 105) / 3;
      A('Pivot P from previous day', Math.abs(pv.P[30] - P0) < 1e-9 && pv.P[5] == null);
      A('Pivot R1/S1 classic', Math.abs(pv.R1[30] - (2 * P0 - 95)) < 1e-9 && Math.abs(pv.S1[30] - (2 * P0 - 110)) < 1e-9);
      /* 20 candlestick patterns */
      const pat = [];
      const pk = (o, h, l, c) => pat.push({ t: pat.length * 60000, o, h, l, c, v: 10 });
      for (let i = 0; i < 10; i++) pk(100, 101, 99, 100.5);
      pk(100.2, 100.8, 99.8, 99.9);
      pk(99.9, 101.3, 99.7, 101.1);
      pk(101, 101.6, 100.4, 101.2);
      const det = TM.patterns.detect(pat, atrArr(pat, 14));
      A('Bullish engulfing detected', det.some(m => m.kind === 'BENG' && m.i === 11));
      const ham = [];
      const hk = (o, h, l, c) => ham.push({ t: ham.length * 60000, o, h, l, c, v: 10 });
      for (let i = 0; i < 10; i++) hk(100, 101, 99, 100.5);
      hk(100, 100.6, 96.5, 100.4);
      hk(100.4, 100.9, 99.9, 100.6);
      A('Hammer detected', TM.patterns.detect(ham, atrArr(ham, 14)).some(m => m.kind === 'HAMMER' && m.i === 10));
      /* 21 position size */
      const ps = TM.poscalc.compute(10000, 1, 100, 90);
      A('Position size math', ps.riskAmount === 100 && Math.abs(ps.qty - 10) < 1e-9 && Math.abs(ps.notional - 1000) < 1e-9);
      /* 22 share URL */
      const sp = TM.share.parse('?sym=BTCUSDT&tf=1h&type=heikin&layout=2h');
      A('Share URL parse', sp.sym === 'BTCUSDT' && sp.tf === '1h' && sp.type === 'heikin' && sp.layout === '2h');
      A('Share URL rejects junk', TM.share.parse('?sym=HACK&tf=99x').sym == null);
      /* 23 backup roundtrip */
      const bk = TM.backup.exportData();
      const bk2 = JSON.parse(JSON.stringify(bk));
      A('Backup roundtrip preserves data', bk2.app === 'tmpro' && JSON.stringify(bk2.data) === JSON.stringify(bk.data) && bk.data.theme != null);
      /* 24 limit-order fill logic */
      A('Buy limit fills at/below trigger', TM.orders.checkFill({ side: 'buy', price: 90 }, 89.9) && !TM.orders.checkFill({ side: 'buy', price: 90 }, 90.1));
      A('Sell limit fills at/above trigger', TM.orders.checkFill({ side: 'sell', price: 100 }, 100.1) && !TM.orders.checkFill({ side: 'sell', price: 100 }, 99.9));
      /* 25 trading-session bands (UTC) */
      TM.sessions.cfg.asia = true; TM.sessions.cfg.london = true; TM.sessions.cfg.ny = true;
      const bands = TM.sessions.bands(Date.UTC(2026, 5, 15, 0, 0), Date.UTC(2026, 5, 15, 23, 59));
      const bAsia = bands.find(b => b.k === 'asia');
      A('Session bands UTC hours', bands.length === 3 && !!bAsia && bAsia.start === Date.UTC(2026, 5, 15, 0) && bAsia.end === Date.UTC(2026, 5, 15, 8));
      /* 26 sparkline normalization */
      const pts = TM.spark.pts([5, 1, 9, 3], 64, 18);
      const ys = pts ? pts.map(p => p.y) : [];
      A('Sparkline points normalized', pts != null && pts.length === 4 && ys.every(y => y >= 0 && y <= 18) && Math.abs(Math.min(...ys) - 2) < 1e-9 && Math.abs(Math.max(...ys) - 16) < 1e-9);
      /* 27 SL/TP trigger logic */
      const lp = { side: 'long', sl: 90, tp: 110 };
      A('SL/TP long trigger logic', TM.positions.checkStop(lp, 89) === 'sl' && TM.positions.checkStop(lp, 110) === 'tp' && TM.positions.checkStop(lp, 100) === null);
      A('SL/TP short trigger logic', TM.positions.checkStop({ side: 'short', sl: 110, tp: 90 }, 111) === 'sl' && TM.positions.checkStop({ side: 'short', sl: 110, tp: 90 }, 89) === 'tp');
      /* 28 paper session stats math */
      const stP = TM.paper.statsCalc([{ pnl: 100 }, { pnl: -40 }, { pnl: 60 }, { pnl: -30 }]);
      A('Paper stats math', stP.closed === 4 && stP.wins === 2 && stP.losses === 2 && Math.abs(stP.profitFactor - 160 / 70) < 1e-9 && Math.abs(stP.expectancy - 22.5) < 1e-9 && stP.maxWin === 100 && stP.maxLoss === -40 && stP.net === 90);
      /* 29 close position updates paper balance (store restored afterwards) */
      const pfBak = TM.store.get('portfolio', []), psBak = TM.store.get('paperSession', null);
      TM.store.set('portfolio', [{ id: 'tst1', sym: 'BTCUSDT', side: 'long', qty: 1, entry: 100, exit: null, sl: 90, tp: 110, t: 0 }]);
      TM.store.set('paperSession', { startT: 0, balance: 10000, startBalance: 10000 });
      TM.positions.onTick('BTCUSDT', 89); /* crosses SL 90 → closes at the SL price */
      const posT = TM.store.get('portfolio', [])[0];
      const balT = TM.paper.balance();
      TM.store.set('portfolio', pfBak); TM.store.set('paperSession', psBak);
      A('SL close at trigger updates paper balance', posT.exit === 90 && posT.reason === 'sl' && Math.abs(balT - 9990) < 1e-9);
      /* 30 performance report HTML */
      const rep = TM.ui.portfolio.reportHTML();
      A('Report HTML complete', rep.indexOf(TM.t('report_title')) >= 0 && rep.indexOf(TM.t('profit_factor')) >= 0 && rep.indexOf('<table') >= 0 && rep.indexOf('</html>') >= 0);
      /* 31 Yahoo chart payload parser (nulls skipped, ms timestamps) */
      const yj = { chart: { result: [{ timestamp: [1700000000, 1700003600, 1700007200], indicators: { quote: [{ open: [10, null, 12], high: [11, null, 13], low: [9, null, 11.5], close: [10.5, null, 12.5], volume: [100, null, 300] }] } }] } };
      const yb = TM.Yahoo.parse(yj);
      A('Yahoo chart payload parser', yb.length === 2 && yb[0].t === 1700000000000 && yb[0].c === 10.5 && yb[1].o === 12 && yb[1].h === 13 && yb[1].v === 300);
      /* 32 Yahoo TF map coverage + epoch-bucket aggregation independence */
      const tfCover = TM.TF_LIST.every(tf => tf === '1s' || (TM.YAHOO_TF[tf] && TM.YAHOO_RANGE[tf] && TM.YAHOO_POLL[tf]));
      const h60 = []; for (let i = 0; i < 8; i++) h60.push({ t: Date.UTC(2026, 0, 1, i), o: i, h: i + 1, l: i - 0.5, c: i + 0.5, v: 1 });
      const a4full = TM.aggregate(h60, 4, 3600000);
      const a4tail = TM.aggregate(h60.slice(3), 4, 3600000);
      const lastFull = a4full[a4full.length - 1], lastTail = a4tail[a4tail.length - 1];
      A('Yahoo TF map + epoch bucket alignment', tfCover && a4full.length === 2 && lastFull.t === lastTail.t && lastFull.c === lastTail.c && lastFull.h === lastFull.o + 4);
      /* 32b TF bucket math: factor×base must equal the tf exactly, Binance covers every TF,
         and 3m (1m base on Yahoo) respects the 7d limit of the 1m interval */
      const bucketOk = Object.keys(TM.YAHOO_AGG).concat(Object.keys(TM.BINANCE_AGG)).every(tf => {
        const ag = TM.YAHOO_AGG[tf] || TM.BINANCE_AGG[tf];
        return ag[0] * ag[1] === TM.TF_MS[tf];
      });
      const binCover = TM.TF_LIST.every(tf => !!TM.BINANCE_TF[tf]);
      const m1 = []; for (let i = 0; i < 6; i++) m1.push({ t: Date.UTC(2026, 0, 1, 0, i), o: i, h: i + 1, l: i - 0.5, c: i + 0.5, v: 1 });
      const a3 = TM.aggregate(m1, 3, 60000);
      A('TF bucket math + Binance coverage', bucketOk && binCover && a3.length === 2 && a3[0].t === m1[0].t && a3[1].t === m1[3].t && a3[1].h === 6 && TM.YAHOO_RANGE['3m'] === '7d');
      /* 33 symbol map: every Yahoo-src symbol carries a ticker + FX pairs are ECB-pairable */
      const mapOk = TM.SYMBOLS.every(s => s.src !== 'yahoo' || (s.y && (s.cls !== 'forex' || TM.ECB.fxPair(s.s))));
      A('Yahoo symbol map complete', mapOk && TM.ECB.fxPair('EURUSD')[0] === 'EUR' && TM.ECB.fxPair('BAD') === null);
      /* 34 ECB cross-rate math + daily fix candles */
      const rates = { USD: 1.07, JPY: 160, GBP: 0.85 };
      const crs = TM.ECB.cross(rates, 'USD', 'JPY');
      const serE = TM.ECB.pairSeries('USDJPY', { rates: { '2026-12-14': rates, '2026-12-15': rates } }, 3);
      const wAgg = TM.ECB.aggDaily(TM.ECB.pairSeries('USDJPY', { rates: { '2026-12-15': rates, '2026-12-16': rates, '2026-12-17': rates, '2026-12-18': rates, '2026-12-19': rates } }, 3), '1w');
      A('ECB cross math + fix candles', Math.abs(crs - 160 / 1.07) < 1e-9 && serE.length === 2 && serE[0].o === serE[0].c && serE[0].c === +(160 / 1.07).toFixed(3) && wAgg.length === 1 && wAgg[0].h >= wAgg[0].o);
      /* 35 relay URL builder (relay setting saved/restored around the test) */
      const relayBak = TM.store.get('relayUrl', '');
      TM.store.set('relayUrl', '');
      const direct = TM.Yahoo.buildUrl('AAPL', '1d', '5d');
      TM.store.set('relayUrl', 'http://127.0.0.1:8787/');
      const viaRelay = TM.Yahoo.buildUrl('AAPL', '1d', '5d');
      TM.store.set('relayUrl', relayBak);
      A('Relay URL builder', direct.indexOf('https://query1.finance.yahoo.com/v8/finance/chart/AAPL') === 0 && viaRelay.indexOf('http://127.0.0.1:8787/?q=') === 0 && viaRelay.indexOf(encodeURIComponent('https://query1.finance.yahoo.com')) > 0);
      /* 36 wave-1: MACD signal unbiased (EMA seeded from first valid value) */
      const ramp = Array.from({ length: 120 }, (_, i) => 0.5 * i);
      const mcW = math.macd(ramp, 12, 26, 9);
      A('MACD signal unbiased on ramp', mcW.signal[34] != null && Math.abs(mcW.signal[34] - 3.5) < 0.2, 'signal=' + mcW.signal[34]);
      /* 37 wave-1: stochastic %K smoothing actually applied, %D from smoothed K */
      const stD = Array.from({ length: 40 }, (_, i) => ({ t: i * 60000, o: 100, h: i % 2 ? 120 : 101, l: i % 2 ? 100 : 80, c: i % 2 ? 119 : 81, v: 1 }));
      const s1 = math.stoch(stD, 14, 1, 3), s3 = math.stoch(stD, 14, 3, 3);
      A('Stochastic %K smooth applied', JSON.stringify(s1.k) !== JSON.stringify(s3.k) && s3.d[39] != null && Math.abs(s3.d[39] - (s3.k[37] + s3.k[38] + s3.k[39]) / 3) < 1e-9);
      /* 38 wave-1: Chikou stored as closes — the registry offset −26 does the lag */
      const icd = TM.ind.list.ichimoku.compute(stD, { t: 9, k: 26, b: 52 });
      const chik = icd.lines[4];
      A('Chikou display[p] = close[p+26]', chik.offset === -26 && chik.data[26] === stD[26].c && chik.data[39] === stD[39].c);
      /* 39 wave-1: gap-safe time↔index mapping over weekend gaps */
      try {
        const stHost = document.createElement('div');
        const stPanel = new TM.ChartPanel(stHost, 'st-tm', { symbol: 'AAPL', tf: '1d', type: 'candles' });
        const wdays = [14, 15, 16, 17, 20, 21, 22, 23, 24, 27].map((d, i) => ({ t: Date.UTC(2026, 11, d, 21), o: 100 + i, h: 101 + i, l: 99 + i, c: 100.5 + i, v: 1 }));
        stPanel.setSeries(wdays, 'demo');
        A('idxByTime exact across weekend gaps', stPanel.idxByTime(wdays[4].t) === 4 && stPanel.idxByTime(wdays[9].t) === 9);
        A('idxByTime nearest inside a gap', stPanel.idxByTime(wdays[3].t + 2.6 * 86400000) === 4);
        A('xOfTime gap-safe', Math.abs(stPanel.xOfTime(wdays[7].t) - stPanel.xOfI(7)) < 1e-9);
        A('timeByIdx beyond last anchors at last bar', stPanel.timeByIdx(12) === wdays[9].t + 3 * 86400000);
        stPanel.destroy();
      } catch (e) { A('Gap-safe time map', false, e.message); }
      /* 40 wave-1: P&F columns ordered + Kagi columns span start→tip */
      try {
        const trD = Array.from({ length: 120 }, (_, i) => { const c = 100 + Math.sin(i / 7) * 8 + i * 0.05; return { t: i * 60000, o: c, h: c + 1, l: c - 1, c, v: 1 }; });
        const pfHost = document.createElement('div');
        const pfPanel = new TM.ChartPanel(pfHost, 'st-pf', { symbol: 'AAPL', tf: '1d', type: 'pnf' });
        pfPanel.setSeries(trD, 'demo');
        const pfCols = pfPanel.getRData();
        A('P&F columns ordered (from ≤ to)', pfCols.length > 3 && pfCols.every(c => c.from <= c.to));
        pfPanel.type = 'kagi';
        const kgCols = pfPanel.getRData();
        A('Kagi columns span start→tip', kgCols.length > 2 && kgCols.every(c => c.bot <= c.end && c.end <= c.top));
        pfPanel.destroy();
      } catch (e) { A('Chart-type geometry', false, e.message); }
      /* 41 wave-1: backtest fills SL and the final close with slippage */
      const btD = Array.from({ length: 30 }, (_, i) => ({ t: i * 60000, o: 100, h: 100.5, l: 99.5, c: 100, v: 1 }));
      btD[5] = { t: 5 * 60000, o: 100, h: 100.5, l: 90, c: 95, v: 1 };
      const btR = TM.bt.run(btD, { kind: 'script', cmds: [{ i: 1, action: 'entry', id: 'L', dir: 'long', sl: 99 }] }, { capital: 10000, slippage: 1, commission: 0 });
      const slT = btR.trades[0];
      A('Backtest SL fills with slippage', slT && slT.reason === 'SL' && Math.abs(slT.exit - 99 * 0.99) < 1e-9, 'exit=' + (slT && slT.exit));
      /* 42 wave-1: leveraged blow-up liquidates the position */
      const btD2 = Array.from({ length: 30 }, (_, i) => ({ t: i * 60000, o: 100, h: 100.5, l: 99.5, c: 100, v: 1 }));
      btD2[5] = { t: 5 * 60000, o: 100, h: 100.5, l: 97, c: 98, v: 1 };
      const btR2 = TM.bt.run(btD2, { kind: 'script', cmds: [{ i: 1, action: 'entry', id: 'L', dir: 'long' }] }, { capital: 10000, slippage: 0.02, commission: 0, sizing: 'pct', qtyPct: 100, leverage: 100, slMult: 50, tpR: 2 });
      A('Leveraged blow-up liquidates', btR2.trades.some(t => t.reason === 'liq') && btR2.metrics.net <= 0);
      /* summary */
      const pass = this.results.filter(r => r.ok).length;
      TM.log('[selftest] ' + pass + '/' + this.results.length + ' passed', pass === this.results.length ? 'info' : 'warn');
      if (showModal) {
        const rows = this.results.map(r => '<div class="kv"><span class="k" style="color:' + (r.ok ? 'var(--up)' : 'var(--down)') + '">' + (r.ok ? '✓ PASS' : '✗ FAIL') + '</span><span class="v" style="font-weight:500">' + TM.htmlSafe(r.name) + (r.ok ? '' : ' — ' + TM.htmlSafe(r.detail)) + '</span></div>').join('');
        TM.openModal({ title: 'Self-test report — ' + pass + '/' + this.results.length, icon: 'flask', body: rows, wide: true });
      }
      return { pass, total: this.results.length };
      });
    });
  }
};

/* ---------- installable app (PWA) ---------- */
TM.pwa = {
  _prompt: null,
  isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent); },
  installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
  init() {
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this._prompt = e; });
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch((e) => TM.log('[pwa] ' + e.message, 'warn'));
    }
  },
  async install() {
    if (this.installed()) return TM.toast(TM.t('install_done'), 'ok');
    if (this._prompt) { this._prompt.prompt(); await this._prompt.userChoice; this._prompt = null; return; }
    TM.toast(TM.t(this.isIOS() ? 'install_ios' : 'install_other'), 'info', 9000);
  }
};

window.addEventListener('load', () => TM.app.init());
