/* ============================================================
   TRADEMASTER PRO — sigtest-ui.js
   Back-test of the BUY/SELL signal engine itself (not a canned
   strategy): deep history from Binance, every signal traded with
   TM.sigstats, results in R with confidence intervals, an
   out-of-sample column and a scan over the watchlist.
   ============================================================ */
Object.assign(I18N.en, {
  sg_mode: '⚡ BUY/SELL signals (engine)', sg_target: 'Exit', sg_t_ladder: '50% at 1R · 50% at 2R · stop to break-even', sg_t_tp1: 'All at 1R', sg_t_tp2: 'All at 2R', sg_t_tp3: 'All at 3R',
  sg_maxbars: 'Max bars', sg_fee: 'Fee % / side', sg_slip: 'Slippage %', sg_minscore: 'Min |score|', sg_hist: 'History', sg_bars: 'bars',
  sg_run: 'Run on chart', sg_scan: 'Scan watchlist', sg_tfs: 'Timeframes', sg_loading: 'Loading history…', sg_scanning: 'Scanning', sg_none: 'No Binance symbols in the watchlist.',
  sg_demo: 'These are simulated candles — a back-test on them means nothing. Use a Binance symbol (or enable the Yahoo relay).', sg_few: 'Not enough history for this symbol/timeframe.',
  sg_v_insufficient: 'Too few trades (under 30) to conclude anything', sg_v_inconclusive: 'Inconclusive: the average is within the margin of error of zero',
  sg_v_positive: 'Positive after costs (95% lower bound is above zero)', sg_v_negative: 'Negative after costs (95% upper bound is below zero)',
  sg_note: 'Entry at the next candle open · stop checked before targets · fees on both sides · slippage on market exits · one position at a time, an opposite signal closes it · 1R = entry-to-stop distance.',
  sg_scan_warn: 'Picking the best row out of many tests inflates it. Rely on the "last 30%" column and on the live record kept by the server.',
  sg_trades: 'Trades', sg_win: 'Win rate', sg_avgr: 'Average R', sg_totr: 'Total R', sg_pf: 'Profit factor', sg_dd: 'Max drawdown', sg_streak: 'Longest losing streak', sg_hold: 'Avg bars held',
  sg_long: 'Long', sg_short: 'Short', sg_first: 'First 70%', sg_last: 'Last 30% (out of sample)', sg_signals: 'signals', sg_skipped: 'skipped (position open)', sg_period: 'Period',
  sg_pair: 'Pair', sg_verdict: 'Verdict', sg_curve: 'Cumulative R', sg_export: 'Export CSV', sg_reason: 'Reason', sg_score: 'Score',
  lg_title: 'Live signal record', lg_need_server: 'The record is kept by the push server. Set it up first.', lg_setup: 'Set up server', lg_watch: 'Symbols to record', lg_tfs: 'Timeframes', lg_save: 'Save', lg_saved: 'Saved — recording starts at the next candle close',
  lg_since: 'Recording since', lg_empty: 'Nothing recorded yet. Signals appear here the moment the engine issues them, and are traded to the end by the same rules as the back-test.', lg_total: 'All recorded trades', lg_recent: 'Recent signals', lg_refresh: 'Refresh',
  lg_limit: 'Pairs = symbols × timeframes, at most 10.', lg_waiting: 'waiting for the next candle close', lg_failed: 'Could not read the record',
  lg_pending: 'entry pending', lg_open: 'open', lg_closed: 'closed', lg_skip: 'skipped', lg_lost: 'lost', lg_pairs: 'Pairs', lg_left: 'in a trade', lg_sig: 'Signals recorded'
});
Object.assign(I18N.ar, {
  sg_mode: '⚡ إشارات BUY/SELL (المحرك)', sg_target: 'الخروج', sg_t_ladder: '50% عند 1R · 50% عند 2R · الوقف إلى نقطة التعادل', sg_t_tp1: 'الكل عند 1R', sg_t_tp2: 'الكل عند 2R', sg_t_tp3: 'الكل عند 3R',
  sg_maxbars: 'أقصى عدد شموع', sg_fee: 'العمولة % لكل جهة', sg_slip: 'الانزلاق %', sg_minscore: 'أقل |درجة|', sg_hist: 'التاريخ', sg_bars: 'شمعة',
  sg_run: 'تشغيل على الشارت', sg_scan: 'فحص قائمة المتابعة', sg_tfs: 'الأطر الزمنية', sg_loading: 'جارٍ تحميل التاريخ…', sg_scanning: 'جارٍ الفحص', sg_none: 'لا توجد رموز Binance في قائمة المتابعة.',
  sg_demo: 'هذه شموع تجريبية، والاختبار عليها بلا قيمة. استخدم رمز Binance (أو فعّل Yahoo relay).', sg_few: 'التاريخ غير كافٍ لهذا الرمز والإطار.',
  sg_v_insufficient: 'عدد الصفقات قليل (أقل من 30)، لا يمكن الحكم', sg_v_inconclusive: 'غير حاسم: المتوسط ضمن هامش الخطأ حول الصفر',
  sg_v_positive: 'إيجابي بعد التكاليف (الحد الأدنى للثقة 95% فوق الصفر)', sg_v_negative: 'سلبي بعد التكاليف (الحد الأعلى للثقة 95% تحت الصفر)',
  sg_note: 'الدخول عند افتتاح الشمعة التالية · الوقف يُفحص قبل الأهداف · عمولة على الجهتين · انزلاق على الخروج بسعر السوق · صفقة واحدة في المرة والإشارة المعاكسة تغلقها · 1R = المسافة من الدخول إلى الوقف.',
  sg_scan_warn: 'اختيار أفضل صف من بين اختبارات كثيرة يضخّم النتيجة. اعتمد على عمود «آخر 30%» وعلى السجل الحي على السيرفر.',
  sg_trades: 'الصفقات', sg_win: 'نسبة النجاح', sg_avgr: 'متوسط R', sg_totr: 'إجمالي R', sg_pf: 'معامل الربح', sg_dd: 'أقصى تراجع', sg_streak: 'أطول سلسلة خسائر', sg_hold: 'متوسط مدة الصفقة (شموع)',
  sg_long: 'شراء', sg_short: 'بيع', sg_first: 'أول 70%', sg_last: 'آخر 30% (خارج العينة)', sg_signals: 'إشارة', sg_skipped: 'متخطاة (صفقة مفتوحة)', sg_period: 'الفترة',
  sg_pair: 'الزوج', sg_verdict: 'الحكم', sg_curve: 'R التراكمي', sg_export: 'تصدير CSV', sg_reason: 'السبب', sg_score: 'الدرجة',
  lg_title: 'سجل الإشارات الحي', lg_need_server: 'السجل بيتحفظ على سيرفر الإشعارات. جهّزه الأول.', lg_setup: 'إعداد السيرفر', lg_watch: 'الرموز المراد تسجيلها', lg_tfs: 'الأطر الزمنية', lg_save: 'حفظ', lg_saved: 'تم الحفظ، التسجيل يبدأ عند إغلاق الشمعة القادمة',
  lg_since: 'التسجيل منذ', lg_empty: 'لم يُسجَّل شيء بعد. الإشارات تظهر هنا لحظة صدورها وتُتابَع حتى النهاية بنفس قواعد الـ backtest.', lg_total: 'كل الصفقات المسجّلة', lg_recent: 'آخر الإشارات', lg_refresh: 'تحديث',
  lg_limit: 'الأزواج = الرموز × الأطر الزمنية، بحد أقصى 10.', lg_waiting: 'بانتظار إغلاق الشمعة القادمة', lg_failed: 'تعذّرت قراءة السجل',
  lg_pending: 'الدخول معلّق', lg_open: 'مفتوحة', lg_closed: 'مغلقة', lg_skip: 'متخطاة', lg_lost: 'فائتة', lg_pairs: 'الأزواج', lg_left: 'في صفقة', lg_sig: 'إشارات مسجّلة'
});

TM.sigtest = {
  TFS: ['5m', '15m', '1h', '4h', '1d'],
  HIST: [2000, 5000, 10000],
  cache: new Map(),

  defaults() { return Object.assign({ target: 'ladder', maxBars: 100, feePct: 0.05, slipPct: 0.02, minScore: 0, hist: 5000 }, TM.store.get('sigtestOpts', {})); },
  fR(v) { return v == null || !isFinite(v) ? '—' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + 'R'; },
  fP(v) { return v == null || !isFinite(v) ? '—' : (v * 100).toFixed(0) + '%'; },
  cls(v) { return v > 0 ? 'up' : v < 0 ? 'down' : ''; },

  /* Deep history. Binance pages backwards 1000 candles at a time; other sources give what they have. */
  async history(sym, tf, want) {
    const key = sym + '|' + tf + '|' + want, hit = this.cache.get(key);
    if (hit && Date.now() - hit.ts < 10 * 60000) return hit.v;
    const meta = SYM_MAP[sym];
    if (!meta) throw new Error('unknown symbol ' + sym);
    let v;
    if (meta.src === 'binance') {
      const ag = TM.BINANCE_AGG[tf], need = Math.min(want, 12000) * (ag ? ag[0] : 1);
      let all = [], end = null;
      while (all.length < need) {
        const batch = await Binance.klines(sym, TM.BINANCE_TF[tf], Math.min(1000, need - all.length), end);
        if (!batch.length) break;
        all = batch.concat(all); end = batch[0].t - 1;
        if (batch.length < 1000) break;
      }
      v = { candles: binanceBars(all, tf), mode: 'live', srcTag: 'binance' };
    } else {
      const s = await TM.data.getSeries(sym, tf);
      v = { candles: s.candles.slice(), mode: s.mode, srcTag: s.srcTag };
    }
    const last = v.candles[v.candles.length - 1];
    if (last && last.t + (TM.TF_MS[tf] || 0) > Date.now()) v.candles.pop();          // drop the forming candle
    this.cache.set(key, { ts: Date.now(), v });
    return v;
  },

  /* signals over the whole history → trades → statistics (+ first 70% / last 30%) */
  analyze(candles, sym, tf, o) {
    o = Object.assign(this.defaults(), o || {});
    const P = { data: candles, symbol: sym, tf, type: 'candles', meta: { digits: 8 }, rev: 0, signals: [], silent: true };
    const sigs = TM.sigstats.signalsFull(P);
    const sim = TM.sigstats.simulate(candles, sigs, o);
    const n = sim.trades.length, cut = Math.floor(n * 0.7);
    return {
      sym, tf, o, bars: candles.length, from: candles[0] && candles[0].t, to: candles.length ? candles[candles.length - 1].t : null,
      signals: sigs.length, trades: sim.trades, skipped: sim.skipped, open: sim.open, summary: sim.summary,
      split: n >= 20 ? { first: TM.sigstats.summarize(sim.trades.slice(0, cut)), last: TM.sigstats.summarize(sim.trades.slice(cut)) } : null
    };
  },

  async run(sym, tf, o) {
    const o2 = Object.assign(this.defaults(), o || {});
    const h = await this.history(sym, tf, o2.hist);
    if (h.mode === 'demo') return { demo: true, sym, tf };
    if (h.candles.length < 150) return { few: true, sym, tf };
    const r = this.analyze(h.candles, sym, tf, o2);
    r.src = h.srcTag;
    return r;
  },

  /* ---------------- controls ---------------- */
  controls(host, results) {
    const d = this.defaults(), tfs = new Set(TM.store.get('sigtestTfs', ['15m', '1h', '4h']));
    const lab = (txt, el) => TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' }, TM.el('span', { text: txt }), el);
    const base = 'height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 6px;color:var(--text);';
    const sel = (id, opts, val) => TM.el('select', { id, style: base + 'max-width:230px' }, opts.map(([v, t]) => TM.el('option', { value: v, text: t, selected: String(v) === String(val) })));
    const num = (id, val, w) => TM.el('input', { id, type: 'number', value: val, step: 'any', style: base + 'width:' + w + 'px' });
    const chips = TM.el('div', { class: 'chip-row', style: 'margin:0;align-items:center' }, this.TFS.map(tf => {
      const c = TM.el('span', { class: 'chip' + (tfs.has(tf) ? ' active' : ''), text: tf });
      c.addEventListener('click', () => { c.classList.toggle('active'); TM.store.set('sigtestTfs', TM.$$('.chip.active', chips).map(x => x.textContent)); });
      return c;
    }));
    host.innerHTML = '';
    host.append(TM.el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;width:100%' },
      lab(TM.t('sg_target'), sel('sg-target', [['ladder', TM.t('sg_t_ladder')], ['tp1', TM.t('sg_t_tp1')], ['tp2', TM.t('sg_t_tp2')], ['tp3', TM.t('sg_t_tp3')]], d.target)),
      lab(TM.t('sg_maxbars'), num('sg-maxbars', d.maxBars, 60)), lab(TM.t('sg_fee'), num('sg-fee', d.feePct, 62)), lab(TM.t('sg_slip'), num('sg-slip', d.slipPct, 62)), lab(TM.t('sg_minscore'), num('sg-minscore', d.minScore, 56)),
      lab(TM.t('sg_hist'), sel('sg-hist', this.HIST.map(x => [x, x + ' ' + TM.t('sg_bars')]), d.hist)),
      TM.el('button', { class: 'btn primary sm', html: TM.icon('play', 13) + ' ' + TM.t('sg_run'), onclick: () => this.runChart(results) }),
      lab(TM.t('sg_tfs'), chips),
      TM.el('button', { class: 'btn ghost sm', html: TM.icon('flask', 13) + ' ' + TM.t('sg_scan'), onclick: () => this.scan(results) })));
  },
  readOpts() {
    const v = (id, d) => { const e = TM.$('#' + id); const x = e ? +e.value : d; return isFinite(x) ? x : d; };
    const o = { target: (TM.$('#sg-target') || {}).value || 'ladder', maxBars: Math.max(5, v('sg-maxbars', 100)), feePct: Math.max(0, v('sg-fee', 0.05)), slipPct: Math.max(0, v('sg-slip', 0.02)), minScore: Math.max(0, v('sg-minscore', 0)), hist: v('sg-hist', 5000) };
    TM.store.set('sigtestOpts', o);
    return o;
  },
  busy(root, text) { root.innerHTML = ''; root.append(TM.el('div', { class: 'empty-note', text })); },

  async runChart(root) {
    const P = TM.charts && TM.charts.active();
    if (!P) return TM.toast(TM.t('no_data'), 'warn');
    const o = this.readOpts();
    this.busy(root, TM.t('sg_loading'));
    try { this.showDetail(root, await this.run(P.symbol, P.tf, o)); }
    catch (e) { this.busy(root, e.message); }
  },

  async scan(root) {
    const o = this.readOpts();
    const tfs = this.TFS.filter(tf => TM.$$('.chip.active', root.parentNode).some(c => c.textContent === tf));
    const syms = TM.store.get('watchlist', []).filter(s => SYM_MAP[s] && SYM_MAP[s].src === 'binance');
    if (!syms.length) return this.busy(root, TM.t('sg_none'));
    const pairs = []; for (const s of syms) for (const tf of (tfs.length ? tfs : ['1h'])) pairs.push([s, tf]);
    const rows = [];
    for (let i = 0; i < pairs.length; i++) {
      this.busy(root, TM.t('sg_scanning') + ' ' + (i + 1) + '/' + pairs.length + ' — ' + pairs[i][0] + ' ' + pairs[i][1]);
      try { const r = await this.run(pairs[i][0], pairs[i][1], o); if (r && r.summary) rows.push(r); } catch (e) { TM.log('[sigtest] ' + pairs[i].join(' ') + ': ' + e.message, 'warn'); }
    }
    this.showScan(root, rows);
  },

  /* ---------------- display ---------------- */
  verdictBox(s) {
    const cls = { positive: 'up', negative: 'down' }[s.verdict] || '';
    return TM.el('div', { class: cls, style: 'padding:9px 12px;border:1px solid var(--border2);border-radius:8px;background:var(--panel2);margin-bottom:10px;font-weight:700;font-size:12px', text: TM.t('sg_v_' + s.verdict) });
  },
  ci(s) { return this.fR(s.avgR) + '  [' + this.fR(s.avgCI[0]) + ' … ' + this.fR(s.avgCI[1]) + ']'; },

  showDetail(root, r) {
    root.innerHTML = '';
    if (r.demo) return this.busy(root, TM.t('sg_demo'));
    if (r.few || !r.summary) return this.busy(root, TM.t('sg_few'));
    const s = r.summary, st = (v, l, c) => TM.el('div', { class: 'stat' }, TM.el('div', { class: 'v ' + (c || ''), style: String(v).length > 14 ? 'font-size:13px' : '', text: v }), TM.el('div', { class: 'l', text: l }));
    const cv = TM.el('canvas', { style: 'width:100%;height:130px;display:block;background:var(--bg2);border:1px solid var(--border);border-radius:8px' });
    const half = (title, h) => TM.el('tr', {}, TM.el('td', { text: title }), TM.el('td', { class: 'num', text: h.n }), TM.el('td', { class: 'num', text: this.fP(h.winRate) }), TM.el('td', { class: 'num ' + this.cls(h.avgR), text: this.ci(h) }), TM.el('td', { class: 'num', text: h.pf == null ? '∞' : h.pf.toFixed(2) }));
    root.append(
      TM.el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px' }, TM.el('b', { text: r.sym + ' · ' + r.tf }),
        TM.el('span', { class: 'hint', text: TM.t('sg_period') + ': ' + TM.fmt.date(r.from) + ' → ' + TM.fmt.date(r.to) + ' · ' + r.bars + ' ' + TM.t('sg_bars') + ' · ' + r.signals + ' ' + TM.t('sg_signals') + ' · ' + r.skipped + ' ' + TM.t('sg_skipped') }),
        TM.el('span', { class: 'tb-spacer' }), TM.el('button', { class: 'btn sm ghost', html: TM.icon('download', 13) + ' ' + TM.t('sg_export'), onclick: () => this.csv(r) })),
      this.verdictBox(s),
      TM.el('div', { class: 'stat-grid' },
        st(s.n, TM.t('sg_trades')), st(this.fP(s.winRate) + '  (' + this.fP(s.winCI[0]) + '–' + this.fP(s.winCI[1]) + ')', TM.t('sg_win')),
        st(this.ci(s), TM.t('sg_avgr'), this.cls(s.avgR)), st(this.fR(s.totalR), TM.t('sg_totr'), this.cls(s.totalR)),
        st(s.pf == null ? '∞' : s.pf.toFixed(2), TM.t('sg_pf')), st(this.fR(-s.maxDD), TM.t('sg_dd'), 'down'),
        st(s.maxLossStreak, TM.t('sg_streak')), st(s.avgBars.toFixed(1), TM.t('sg_hold')),
        st(s.long.n + ' · ' + this.fR(s.long.avgR), TM.t('sg_long'), this.cls(s.long.avgR)), st(s.short.n + ' · ' + this.fR(s.short.avgR), TM.t('sg_short'), this.cls(s.short.avgR))),
      TM.el('div', { class: 'sec-h', text: TM.t('sg_curve') }), cv,
      r.split ? TM.el('div', { class: 'tbl-scroll', style: 'margin-top:10px' }, TM.el('table', { class: 'tbl' },
        TM.el('thead', {}, TM.el('tr', {}, ['', TM.t('sg_trades'), TM.t('sg_win'), TM.t('sg_avgr'), TM.t('sg_pf')].map(h => TM.el('th', { text: h })))),
        TM.el('tbody', {}, half(TM.t('sg_first'), r.split.first), half(TM.t('sg_last'), r.split.last)))) : '',
      TM.el('div', { class: 'hint', style: 'margin:10px 0', text: TM.t('sg_note') }),
      TM.el('div', { class: 'tbl-scroll', style: 'max-height:220px' }, this.tradesTable(r)));
    this.drawCurve(cv, s.curve);
    if (root.scrollIntoView) root.scrollIntoView({ block: 'nearest' });
  },

  tradesTable(r) {
    const dec = SYM_MAP[r.sym] ? SYM_MAP[r.sym].digits : 2, mins = TM.TF_MIN[r.tf] || 15;
    return TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('entry_price'), TM.t('side'), TM.t('sg_score'), TM.t('entry_price'), 'R', TM.t('sg_reason'), TM.t('sg_hold')].map((h, i) => TM.el('th', { text: i === 0 ? 'Entry time' : h })))),
      TM.el('tbody', {}, r.trades.slice(-80).reverse().map(t => TM.el('tr', {},
        TM.el('td', { text: TM.fmt.dt(t.tEntry, mins) }), TM.el('td', { class: t.dir === 1 ? 'up' : 'down', text: t.dir === 1 ? TM.t('long') : TM.t('short') }),
        TM.el('td', { class: 'num', text: t.score }), TM.el('td', { class: 'num', text: TM.fmt.price(t.entry, dec) }),
        TM.el('td', { class: 'num ' + this.cls(t.r), text: this.fR(t.r) }), TM.el('td', { text: t.reason }), TM.el('td', { class: 'num', text: t.bars })))));
  },

  drawCurve(cv, curve) {
    const W = cv.clientWidth || 600, H = 130, dpr = devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (!curve || curve.length < 2) return;
    const lo = Math.min(0, ...curve), hi = Math.max(0, ...curve), pad = (hi - lo || 1) * 0.1;
    const x = (i) => i / (curve.length - 1) * (W - 8) + 4, y = (v) => H - 8 - (v - lo + pad) / (hi - lo + 2 * pad) * (H - 16);
    c.strokeStyle = 'rgba(141,154,173,0.6)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(0, y(0)); c.lineTo(W, y(0)); c.stroke(); c.setLineDash([]);
    const up = curve[curve.length - 1] >= 0;
    c.beginPath(); curve.forEach((v, i) => i ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)));
    c.strokeStyle = up ? '#26a69a' : '#ef5350'; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = '#8d9aad'; c.font = '10px system-ui'; c.fillText(this.fR(hi), 6, 12); c.fillText(this.fR(lo), 6, H - 4);
  },

  showScan(root, rows) {
    root.innerHTML = '';
    rows.sort((a, b) => b.summary.avgR - a.summary.avgR);
    const th = [TM.t('sg_pair'), TM.t('sg_trades'), TM.t('sg_win'), TM.t('sg_avgr'), TM.t('sg_pf'), TM.t('sg_last'), TM.t('sg_verdict')];
    root.append(
      TM.el('div', { class: 'hint', style: 'margin-bottom:8px', text: TM.t('sg_scan_warn') }),
      TM.el('div', { class: 'tbl-scroll', style: 'max-height:340px' }, TM.el('table', { class: 'tbl' },
        TM.el('thead', {}, TM.el('tr', {}, th.map(h => TM.el('th', { text: h })))),
        TM.el('tbody', {}, rows.map(r => {
          const s = r.summary, o = r.split && r.split.last;
          const tr = TM.el('tr', { style: 'cursor:pointer' },
            TM.el('td', { text: r.sym + ' ' + r.tf }), TM.el('td', { class: 'num', text: s.n }), TM.el('td', { class: 'num', text: this.fP(s.winRate) }),
            TM.el('td', { class: 'num ' + this.cls(s.avgR), text: this.fR(s.avgR) }), TM.el('td', { class: 'num', text: s.pf == null ? '∞' : s.pf.toFixed(2) }),
            TM.el('td', { class: 'num ' + (o ? this.cls(o.avgR) : ''), text: o ? this.fR(o.avgR) + ' (' + o.n + ')' : '—' }),
            TM.el('td', { class: { positive: 'up', negative: 'down' }[s.verdict] || '', text: TM.t('sg_v_' + s.verdict).split(':')[0].split(' (')[0] }));
          tr.addEventListener('click', () => this.showDetail(root, r));
          return tr;
        })))));
    if (root.scrollIntoView) root.scrollIntoView({ block: 'nearest' });
  },

  csv(r) {
    let t = 'entry_time,side,score,entry,sl,r,r_gross,reason,bars\n';
    for (const x of r.trades) t += [new Date(x.tEntry).toISOString(), x.dir === 1 ? 'long' : 'short', x.score, x.entry, x.sl, x.r.toFixed(4), x.rGross.toFixed(4), x.reason, x.bars].join(',') + '\n';
    const a = TM.el('a', { href: URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' })), download: 'signals_' + r.sym + '_' + r.tf + '.csv' });
    document.body.appendChild(a); a.click(); a.remove();
  }
};
