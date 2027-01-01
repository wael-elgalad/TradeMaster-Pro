/* ============================================================
   TRADEMASTER PRO — siglog-ui.js
   Live signal record kept by the push server: every signal the
   engine issues on your watchlist, traded to the end by the same
   rules as the back-test. Out-of-sample evidence that accumulates.

   Also hosts:
   - a one-tap "copy order" button per signal (paste into any app);
   - the auto-execution panel (Bybit DEMO/TESTNET bridge): risk
     caps, kill switch, connection test and the execution log.
   ============================================================ */
Object.assign(I18N.en, {
  lg_copy: 'Copy', lg_copied: 'Order copied — paste it into your trading app', lg_order: 'Order',
  ex_title: 'Auto-execution — Bybit (demo/testnet)', ex_keys: 'Bybit keys', ex_tgkeys: 'Telegram',
  ex_set: 'set', ex_missing: 'not set', ex_state: 'state', ex_on: 'running', ex_off: 'stopped (kill switch)',
  ex_enabled: 'Enable auto-execution', ex_mode: 'Mode', ex_risk: 'Risk % / trade', ex_equity: 'Demo equity $',
  ex_notional: 'Max notional $ / trade', ex_maxtrades: 'Max entries / day', ex_minscore: 'Min |score|',
  ex_maxloss: 'Daily loss cap (R)', ex_tpsplit: 'TP split % (TP1/TP2/TP3)',
  ex_save: 'Save settings', ex_saved: 'Execution settings saved', ex_test: 'Test connection', ex_testing: 'Testing…',
  ex_today: 'Today:', ex_trades: 'entries', ex_lossr: 'realized R', ex_log: 'Execution log', ex_emptylog: 'Nothing executed yet',
  ex_act: 'Event', ex_detail: 'Detail',
  ex_a_place: 'placed', ex_a_skip: 'skipped', ex_a_reject: 'rejected', ex_a_dup: 'duplicate', ex_a_killswitch: 'kill switch',
  ex_killed: 'Auto-execution was stopped automatically: the daily loss cap was hit.',
  ex_test_ok: 'Bybit connection OK', ex_test_fail: 'Bybit test failed', ex_bad: 'Check the values',
  ex_warn: 'DEMO / TESTNET ONLY — this build has no live-trading path at all. Even in demo, auto-trading carries risk: keep sizes small, review the log, and the switch above stops everything instantly. Profits are never guaranteed.',
  lg_tp: 'TP ladder (×R)', lg_tp_saved: 'TP ladder saved',
  lg_tp_hint: 'Targets are multiples of R (the entry→stop distance) instead of the fixed 1R/2R/3R. Applied to every newly recorded signal — Telegram, the live record and auto-execution all use it. Ascending, 0.2–10.',
  lg_sl: 'Stop loss (×ATR)', lg_sl_saved: 'Stop-loss setting saved',
  lg_sl_hint: 'The stop distance is the wider of the entry candle low/high and ATR × this multiple (engine default 1.2). Applied to every newly recorded signal — Telegram, the live record and auto-execution all use it, and the TP ladder follows from the new R. Wider stop = fewer stop-outs, smaller position for the same risk %. 0.5–5.',
  lg_sltp: 'SL / targets',
  ex_tier: 'Exec tier', ex_tier_strong: 'Strong only', ex_tier_all: 'All signals',
  ex_cooldown: 'Cooldown after SL (min)', ex_spread: 'Max spread (% of SL distance)',
  lg_factors: 'Factor quality (out-of-sample)', lg_perTf: 'Per timeframe', lg_tf: 'Timeframe',
  lg_factor: 'Factor', lg_n: 'trades', lg_winpct: 'Win %', lg_sumr: 'Σ R',
  lg_watchonly: 'watch only'
});
Object.assign(I18N.ar, {
  lg_copy: 'نسخ', lg_copied: 'تم نسخ الأمر — الصقه في تطبيق التداول', lg_order: 'الأمر',
  ex_title: 'التنفيذ الآلي — Bybit (تجريبي)', ex_keys: 'مفاتيح Bybit', ex_tgkeys: 'تليجرام',
  ex_set: 'مضبوطة', ex_missing: 'غير مضبوطة', ex_state: 'الحالة', ex_on: 'شغال', ex_off: 'واقف (kill switch)',
  ex_enabled: 'تشغيل التنفيذ الآلي', ex_mode: 'الوضع', ex_risk: 'المخاطرة % للصفقة', ex_equity: 'رأس المال التجريبي $',
  ex_notional: 'أقصى قيمة صفقة $', ex_maxtrades: 'أقصى صفقات / يوم', ex_minscore: 'أقل درجة',
  ex_maxloss: 'حد خسارة اليوم (R)', ex_tpsplit: 'توزيع الأهداف % (هدف1/هدف2/هدف3)',
  ex_save: 'حفظ الإعدادات', ex_saved: 'تم حفظ إعدادات التنفيذ', ex_test: 'اختبار الاتصال', ex_testing: 'جارٍ الاختبار…',
  ex_today: 'اليوم:', ex_trades: 'صفقة', ex_lossr: 'R محقق', ex_log: 'سجل التنفيذ', ex_emptylog: 'لا يوجد تنفيذ بعد',
  ex_act: 'الحدث', ex_detail: 'التفاصيل',
  ex_a_place: 'تنفيذ', ex_a_skip: 'تخطي', ex_a_reject: 'رفض', ex_a_dup: 'مكرر', ex_a_killswitch: 'إيقاف طارئ',
  ex_killed: 'تم إيقاف التنفيذ الآلي تلقائيًا: حد الخسارة اليومية اتعدى.',
  ex_test_ok: 'اتصال Bybit سليم', ex_test_fail: 'اختبار Bybit فشل', ex_bad: 'راجع القيم',
  ex_warn: 'تجريبي فقط (demo/testnet) — هذا الإصدار لا يملك أي مسار لحساب حقيقي إطلاقًا. حتى في التجريبي التنفيذ الآلي فيه مخاطرة: خلي الأحجام صغيرة، وراجع السجل، والمفتاح فوق بيقفل كل حاجة فورًا. الأرباح ليست مضمونة أبدًا.',
  lg_tp: 'سلم الأهداف (×R)', lg_tp_saved: 'تم حفظ سلم الأهداف',
  lg_tp_hint: 'الأهداف بتتحدد كمضاعفات من R (المسافة بين الدخول والستوب) بدل الثابت 1R/2R/3R. بتتطبق على كل إشارة جديدة — تليجرام والسجل المباشر والتنفيذ الآلي كلهم بيستخدموها. تصاعدية، من 0.2 لـ 10.',
  lg_sl: 'الاستوب لوس (×ATR)', lg_sl_saved: 'تم حفظ إعدادات الاستوب',
  lg_sl_hint: 'مسافة الستوب بتتحدد بالأوسع بين قاع/سقف شمعة الدخول و ATR × المضاعف ده (افتراضي المحرك 1.2). بتتطبق على كل إشارة جديدة — تليجرام والسجل المباشر والتنفيذ الآلي كلهم بيستخدموها، وسلم الأهداف بيتحسب من الستوب الجديد تلقائيًا. ستوب أوسع = خروج أقل من السوق وحجم أصغر لنفس نسبة المخاطرة. من 0.5 لـ 5.',
  lg_sltp: 'ستوب / أهداف',
  ex_tier: 'مستوى التنفيذ', ex_tier_strong: 'القوية فقط', ex_tier_all: 'كل الإشارات',
  ex_cooldown: 'تجميد بعد استوب (دقائق)', ex_spread: 'أقصى سبريد (% من مسافة الستوب)',
  lg_factors: 'جودة العوامل (خارج العينة)', lg_perTf: 'حسب الفريم', lg_tf: 'الفريم',
  lg_factor: 'العامل', lg_n: 'صفقات', lg_winpct: 'نسبة النجاح %', lg_sumr: 'مجموع R',
  lg_watchonly: 'متابعة فقط'
});

TM.ui.siglog = {
  TFS: ['5m', '15m', '30m', '1h', '2h', '4h', '1d'],

  async api(path, body) {
    const P = TM.push;
    const r = await fetch(P.base() + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'X-TM-Key': P.cfg.key }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  },

  fpx(v) {
    v = +v;
    if (!isFinite(v)) return String(v);
    const a = Math.abs(v), d = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 4 : 6;
    return String(+(v.toFixed(d)));
  },
  orderText(r) {
    const dir = r.dir === 1 ? 'BUY' : 'SELL';
    return dir + ' ' + r.sym + ' (' + r.tf + ')\n' +
      'Entry: ' + this.fpx(r.price) + ' | SL: ' + this.fpx(r.sl) + '\n' +
      'TP1: ' + this.fpx(r.tp1) + ' | TP2: ' + this.fpx(r.tp2) + ' | TP3: ' + this.fpx(r.tp3);
  },
  sltp(r) {
    const f = (v) => (v == null || !isFinite(+v)) ? '—' : this.fpx(v);
    return f(r.sl) + ' · ' + f(r.tp1) + '/' + f(r.tp2) + '/' + f(r.tp3);
  },
  async copyTxt(t) {
    try { await navigator.clipboard.writeText(t); }
    catch (e) {
      const ta = TM.el('textarea', { style: 'position:fixed;opacity:0' }); ta.value = t;
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    TM.toast(TM.t('lg_copied'), 'ok');
  },

  open() {
    const P = TM.push;
    if (!P.configured()) {
      const go = TM.el('button', { class: 'btn primary', text: TM.t('lg_setup'), onclick: () => { m.close(); TM.ui.pushModal(); } });
      const m = TM.openModal({ title: TM.t('lg_title'), icon: 'flask', body: TM.el('div', { class: 'empty-note', text: TM.t('lg_need_server') }), footer: [go] });
      return;
    }
    const body = TM.el('div', {}), out = TM.el('div', {});
    const binance = TM.SYMBOLS.filter(s => s.src === 'binance').map(s => s.s);
    const sel = { syms: new Set(), tfs: new Set() };
    const chipRow = (list, set, onChange) => TM.el('div', { class: 'chip-row' }, list.map(v => {
      const c = TM.el('span', { class: 'chip', text: v });
      c.addEventListener('click', () => { set.has(v) ? set.delete(v) : set.add(v); c.classList.toggle('active'); onChange(); });
      c._v = v; return c;
    }));
    const note = TM.el('div', { class: 'hint', style: 'margin:2px 0 8px' });
    const upd = () => { const n = sel.syms.size * sel.tfs.size; note.textContent = TM.t('lg_limit') + '  (' + n + ')'; note.style.color = n > 10 ? 'var(--down)' : ''; };
    const symRow = chipRow(binance, sel.syms, upd), tfRow = chipRow(this.TFS, sel.tfs, upd);
    const save = TM.el('button', { class: 'btn primary sm', text: TM.t('lg_save'), onclick: async () => {
      const pairs = []; sel.syms.forEach(s => sel.tfs.forEach(tf => pairs.push({ sym: s, tf })));
      try { await this.api('/siglog/watch', { pairs }); TM.toast(TM.t('lg_saved'), 'ok'); this.load(out); } catch (e) { TM.toast(e.message, 'err', 6000); }
    } });
    body.append(TM.el('div', { class: 'sec-h', text: TM.t('lg_watch') }), symRow, TM.el('div', { class: 'sec-h', text: TM.t('lg_tfs') }), tfRow, note,
      TM.el('div', { style: 'display:flex;gap:8px;margin-bottom:12px' }, save, TM.el('button', { class: 'btn ghost sm', text: TM.t('lg_refresh'), onclick: () => this.load(out, sel, symRow, tfRow, upd) })),
      TM.el('div', { class: 'sec-h', text: TM.t('lg_tp') }),
      TM.el('div', { class: 'hint', style: 'margin-bottom:6px', text: TM.t('lg_tp_hint') }),
      TM.el('div', { style: 'display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px' },
        TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' }, TM.el('span', { text: 'TP1 ×R' }), TM.el('input', { id: 'lg-tp1', type: 'number', step: '0.1', style: 'height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 6px;color:var(--text);width:64px' })),
        TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' }, TM.el('span', { text: 'TP2 ×R' }), TM.el('input', { id: 'lg-tp2', type: 'number', step: '0.1', style: 'height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 6px;color:var(--text);width:64px' })),
        TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' }, TM.el('span', { text: 'TP3 ×R' }), TM.el('input', { id: 'lg-tp3', type: 'number', step: '0.1', style: 'height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 6px;color:var(--text);width:64px' })),
        TM.el('button', { class: 'btn primary sm', text: TM.t('lg_save'), onclick: async () => {
          const v = (id) => +TM.$('#' + id).value;
          try { const r = await this.api('/siglog/config', { r1: v('lg-tp1'), r2: v('lg-tp2'), r3: v('lg-tp3') }); if (r.error) throw new Error(r.error); TM.toast(TM.t('lg_tp_saved'), 'ok'); }
          catch (e) { TM.toast(e.message || TM.t('ex_bad'), 'err', 6000); }
        } })),
      TM.el('div', { class: 'sec-h', text: TM.t('lg_sl') }),
      TM.el('div', { class: 'hint', style: 'margin-bottom:6px', text: TM.t('lg_sl_hint') }),
      TM.el('div', { style: 'display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px' },
        TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' }, TM.el('span', { text: 'ATR ×' }), TM.el('input', { id: 'lg-sl', type: 'number', step: '0.1', min: '0.5', max: '5', style: 'height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 6px;color:var(--text);width:64px' })),
        TM.el('button', { class: 'btn primary sm', text: TM.t('lg_save'), onclick: async () => {
          const v = (id) => +TM.$('#' + id).value;
          try { const r = await this.api('/siglog/config', { atr: v('lg-sl') }); if (r.error) throw new Error(r.error); TM.toast(TM.t('lg_sl_saved'), 'ok'); }
          catch (e) { TM.toast(e.message || TM.t('ex_bad'), 'err', 6000); }
        } })), out);
    TM.openModal({ title: TM.t('lg_title'), icon: 'flask', body, xwide: true });
    this.load(out, sel, symRow, tfRow, upd);
  },

  async load(out, sel, symRow, tfRow, upd) {
    out.innerHTML = ''; out.append(TM.el('div', { class: 'empty-note', text: TM.t('sg_loading') }));
    try {
      const [d, ex] = await Promise.all([this.api('/siglog'), this.api('/exec/status').catch(() => null)]);
      if (d.tp) ['lg-tp1', 'lg-tp2', 'lg-tp3'].forEach((id, i) => { const e = TM.$('#' + id); if (e) e.value = d.tp['r' + (i + 1)]; });
      if (d.sl) { const e = TM.$('#lg-sl'); if (e) e.value = d.sl.atr; }
      if (sel) {                                              // reflect the saved watchlist in the chips
        sel.syms.clear(); sel.tfs.clear();
        d.watch.pairs.forEach(p => { sel.syms.add(p.sym); sel.tfs.add(p.tf); });
        [symRow, tfRow].forEach(row => TM.$$('.chip', row).forEach(c => c.classList.toggle('active', sel.syms.has(c._v) || sel.tfs.has(c._v))));
        upd();
      }
      this.render(out, d, ex);
    } catch (e) { out.innerHTML = ''; out.append(TM.el('div', { class: 'empty-note', style: 'color:var(--down)', text: TM.t('lg_failed') + ': ' + e.message })); }
  },

  render(out, d, ex) {
    out.innerHTML = '';
    const S = TM.sigtest, st = (v, l, c) => TM.el('div', { class: 'stat' }, TM.el('div', { class: 'v ' + (c || ''), style: String(v).length > 14 ? 'font-size:13px' : '', text: v }), TM.el('div', { class: 'l', text: l }));
    if (!d.watch.pairs.length) return out.append(TM.el('div', { class: 'empty-note', text: TM.t('lg_empty') }));
    const t = d.total;
    out.append(TM.el('div', { class: 'hint', style: 'margin-bottom:8px', text: TM.t('lg_since') + ': ' + TM.fmt.date(d.watch.since) }));
    if (t) out.append(S.verdictBox(t), TM.el('div', { class: 'sec-h', text: TM.t('lg_total') }), TM.el('div', { class: 'stat-grid' },
      st(t.n, TM.t('sg_trades')), st(S.fP(t.winRate) + ' (' + S.fP(t.winCI[0]) + '–' + S.fP(t.winCI[1]) + ')', TM.t('sg_win')), st(S.ci(t), TM.t('sg_avgr'), S.cls(t.avgR)),
      st(S.fR(t.totalR), TM.t('sg_totr'), S.cls(t.totalR)), st(t.pf == null ? '∞' : t.pf.toFixed(2), TM.t('sg_pf')), st(S.fR(-t.maxDD), TM.t('sg_dd'), 'down')));
    else out.append(TM.el('div', { class: 'empty-note', text: TM.t('lg_empty') }));
    out.append(TM.el('div', { class: 'sec-h', text: TM.t('lg_pairs') }), TM.el('div', { class: 'tbl-scroll' }, TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('sg_pair'), TM.t('lg_closed'), TM.t('sg_win'), TM.t('sg_avgr'), TM.t('lg_left'), TM.t('lg_pending')].map(h => TM.el('th', { text: h })))),
      TM.el('tbody', {}, d.pairs.map(p => TM.el('tr', {},
        TM.el('td', { text: p.sym + ' ' + p.tf }), TM.el('td', { class: 'num', text: p.waiting ? TM.t('lg_waiting') : p.n }),
        TM.el('td', { class: 'num', text: p.summary ? S.fP(p.summary.winRate) : '—' }), TM.el('td', { class: 'num ' + (p.summary ? S.cls(p.summary.avgR) : ''), text: p.summary ? S.fR(p.summary.avgR) : '—' }),
        TM.el('td', { class: 'num', text: p.open || 0 }), TM.el('td', { class: 'num', text: p.pending || 0 })))))));
    if (d.factors && d.factors.length) out.append(TM.el('div', { class: 'sec-h', text: TM.t('lg_factors') }), TM.el('div', { class: 'tbl-scroll', style: 'max-height:200px' }, TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('lg_factor'), TM.t('lg_n'), TM.t('lg_winpct'), TM.t('lg_sumr')].map(h => TM.el('th', { text: h })))),
      TM.el('tbody', {}, d.factors.map(f => TM.el('tr', {},
        TM.el('td', { text: f.k }), TM.el('td', { class: 'num', text: f.n }),
        TM.el('td', { class: 'num', text: f.pct + '%' }), TM.el('td', { class: 'num ' + S.cls(f.sumR), text: S.fR(f.sumR) })))))));
    if (d.perTf && d.perTf.length) out.append(TM.el('div', { class: 'sec-h', text: TM.t('lg_perTf') }), TM.el('div', { class: 'tbl-scroll', style: 'max-height:160px' }, TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('lg_tf'), TM.t('lg_n'), TM.t('lg_winpct'), TM.t('lg_sumr')].map(h => TM.el('th', { text: h })))),
      TM.el('tbody', {}, d.perTf.map(f => TM.el('tr', {},
        TM.el('td', { text: f.k }), TM.el('td', { class: 'num', text: f.n }),
        TM.el('td', { class: 'num', text: f.pct + '%' }), TM.el('td', { class: 'num ' + S.cls(f.sumR), text: S.fR(f.sumR) })))))));
    if (d.recent.length) out.append(TM.el('div', { class: 'sec-h', text: TM.t('lg_recent') }), TM.el('div', { class: 'tbl-scroll', style: 'max-height:240px' }, TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('sg_pair'), 'Time', TM.t('side'), TM.t('sg_score'), 'R', TM.t('lg_sltp'), TM.t('sg_reason'), '', TM.t('lg_copy')].map(h => TM.el('th', { text: h })))),
      TM.el('tbody', {}, d.recent.map(r => TM.el('tr', {},
        TM.el('td', { text: r.sym + ' ' + r.tf }), TM.el('td', { text: TM.fmt.dt(r.t, TM.TF_MIN[r.tf]) }), TM.el('td', { class: r.dir === 1 ? 'up' : 'down', text: r.dir === 1 ? TM.t('long') : TM.t('short') }),
        TM.el('td', { class: 'num', text: r.score }), TM.el('td', { class: 'num ' + (r.r != null ? S.cls(r.r) : ''), text: r.r != null ? S.fR(r.r) : '' }),
        TM.el('td', { class: 'hint', text: this.sltp(r) }),
        TM.el('td', { text: r.reason || '' }),
        TM.el('td', { class: 'hint', text: r.watchOnly ? TM.t('lg_watchonly') : TM.t('lg_' + r.st) }),
        TM.el('td', {}, TM.el('button', { class: 'btn ghost sm', text: TM.t('lg_copy'), onclick: () => this.copyTxt(this.orderText(r)) }))))))));
    if (ex) {
      const exBox = TM.el('div', {});
      out.append(exBox);
      this.execSection(exBox, ex);
    }
    out.append(TM.el('div', { class: 'hint', style: 'margin-top:10px', text: TM.t('sg_note') }));
  },

  /* ---------------- auto-execution panel (Bybit demo/testnet) ---------------- */
  execSection(box, ex) {
    box.innerHTML = '';
    const c = ex.cfg;
    const killed = ex.log.some(l => l.act === 'killswitch');
    box.append(TM.el('div', { class: 'sec-h', text: TM.t('ex_title') }),
      TM.el('div', { class: 'hint', style: 'margin-bottom:6px' }, [
        TM.el('span', { text: TM.t('ex_keys') + ': ', style: 'color:var(--text-faint)' }),
        TM.el('span', { class: ex.keys.bybit ? 'up' : 'down', text: ex.keys.bybit ? TM.t('ex_set') : TM.t('ex_missing') }),
        TM.el('span', { text: '  ·  ' + TM.t('ex_tgkeys') + ': ', style: 'color:var(--text-faint)' }),
        TM.el('span', { class: ex.keys.telegram ? 'up' : 'down', text: ex.keys.telegram ? TM.t('ex_set') : TM.t('ex_missing') }),
        TM.el('span', { text: '  ·  ' + TM.t('ex_state') + ': ', style: 'color:var(--text-faint)' }),
        TM.el('span', { class: c.enabled ? 'up' : 'down', text: c.enabled ? TM.t('ex_on') : TM.t('ex_off') })
      ]),
      ex.day.lossR <= c.maxDailyLossR && killed ? TM.el('div', { class: 'hint', style: 'color:var(--down);margin-bottom:6px', text: TM.t('ex_killed') }) : '',
      TM.el('div', { class: 'hint', style: 'margin-bottom:8px', text: TM.t('ex_today') + ' ' + ex.day.trades + ' ' + TM.t('ex_trades') + ' · ' + ex.day.lossR.toFixed(2) + ' ' + TM.t('ex_lossr') }));

    const lab = (txt, el) => TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' }, TM.el('span', { text: txt }), el);
    const base = 'height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 6px;color:var(--text);';
    const num = (id, val, w, step) => TM.el('input', { id, type: 'number', value: val, step: step || 'any', style: base + 'width:' + w + 'px' });
    const mode = TM.el('select', { id: 'ex-mode', style: base + 'width:110px' }, [['demo', 'Demo'], ['testnet', 'Testnet']].map(([v, t]) => TM.el('option', { value: v, text: t, selected: c.mode === v })));
    const tier = TM.el('select', { id: 'ex-tier', style: base + 'width:120px' }, [[TM.t('ex_tier_strong'), 'strong'], [TM.t('ex_tier_all'), 'all']].map(([t, v]) => TM.el('option', { value: v, text: t, selected: (c.execTier || 'strong') === v })));
    const en = TM.el('input', { id: 'ex-enabled', type: 'checkbox', style: 'width:16px;height:16px;accent-color:var(--up,#26a69a)' });
    en.checked = !!c.enabled;
    const tp = c.tpSplit.map(x => Math.round(x * 100));
    const row = TM.el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;width:100%' },
      lab(TM.t('ex_mode'), mode),
      lab(TM.t('ex_tier'), tier),
      lab(TM.t('ex_risk'), num('ex-risk', c.riskPct, 60, '0.1')),
      lab(TM.t('ex_equity'), num('ex-equity', c.equityUsd, 80, '10')),
      lab(TM.t('ex_notional'), num('ex-notional', c.maxNotionalUsd, 80, '5')),
      lab(TM.t('ex_maxtrades'), num('ex-maxtrades', c.maxTrades, 50, '1')),
      lab(TM.t('ex_minscore'), num('ex-minscore', c.minScore, 50, '1')),
      lab(TM.t('ex_cooldown'), num('ex-cooldown', c.cooldownMin == null ? 60 : c.cooldownMin, 50, '5')),
      lab(TM.t('ex_spread'), num('ex-spread', c.maxSpreadPct == null ? 2 : c.maxSpreadPct, 50, '0.5')),
      lab(TM.t('ex_maxloss'), num('ex-maxloss', c.maxDailyLossR, 60, '0.1')),
      lab(TM.t('ex_tpsplit'), TM.el('div', { style: 'display:flex;gap:4px' }, [num('ex-tp1', tp[0], 44, '5'), num('ex-tp2', tp[1], 44, '5'), num('ex-tp3', tp[2], 44, '5')])),
      lab(TM.t('ex_enabled'), en));
    const save = TM.el('button', { class: 'btn primary sm', text: TM.t('ex_save'), onclick: async () => {
      const v = (id) => +TM.$('#' + id).value;
      const body = { enabled: TM.$('#ex-enabled').checked, mode: TM.$('#ex-mode').value, execTier: TM.$('#ex-tier').value, riskPct: v('ex-risk'), equityUsd: v('ex-equity'), maxNotionalUsd: v('ex-notional'), maxTrades: Math.round(v('ex-maxtrades')), minScore: v('ex-minscore'), cooldownMin: Math.round(v('ex-cooldown')), maxSpreadPct: v('ex-spread'), maxDailyLossR: v('ex-maxloss'), tpSplit: [v('ex-tp1') / 100, v('ex-tp2') / 100, v('ex-tp3') / 100] };
      try { await this.api('/exec/config', body); TM.toast(TM.t('ex_saved'), 'ok'); this.execSection(box, await this.api('/exec/status')); }
      catch (e) { TM.toast(e.message || TM.t('ex_bad'), 'err', 6000); }
    } });
    const test = TM.el('button', { class: 'btn ghost sm', text: TM.t('ex_test'), onclick: async () => {
      test.disabled = true; test.textContent = TM.t('ex_testing');
      try {
        const r = await this.api('/exec/test');
        const parts = [];
        parts.push((r.bybit.ok ? TM.t('ex_test_ok') : TM.t('ex_test_fail')) + (r.bybit.detail ? ' — ' + r.bybit.detail : ''));
        if (r.telegram && r.telegram.skipped) parts.push(TM.t('ex_tgkeys') + ': ' + TM.t('ex_missing'));
        TM.toast(parts.join(' | '), r.bybit.ok ? 'ok' : 'err', 8000);
      } catch (e) { TM.toast(e.message, 'err', 8000); }
      test.disabled = false; test.textContent = TM.t('ex_test');
    } });
    box.append(TM.el('div', { class: 'hint', style: 'margin-bottom:8px', text: TM.t('ex_warn') }), row,
      TM.el('div', { style: 'display:flex;gap:8px;margin:10px 0 4px' }, save, test));

    box.append(TM.el('div', { class: 'sec-h', text: TM.t('ex_log') }));
    if (!ex.log.length) box.append(TM.el('div', { class: 'empty-note', text: TM.t('ex_emptylog') }));
    else box.append(TM.el('div', { class: 'tbl-scroll', style: 'max-height:180px' }, TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('ex_act'), TM.t('sg_pair'), TM.t('ex_detail')].map(h => TM.el('th', { text: h })))),
      TM.el('tbody', {}, ex.log.map(l => TM.el('tr', {},
        TM.el('td', { class: l.act === 'place' ? 'up' : (l.act === 'reject' || l.act === 'killswitch' ? 'down' : ''), text: TM.t('ex_a_' + l.act) }),
        TM.el('td', { text: l.sym + ' ' + l.tf }),
        TM.el('td', { class: 'hint', text: TM.fmt.dt(l.ts, 1) + ' — ' + (l.detail || '') })))))));
  }
};
