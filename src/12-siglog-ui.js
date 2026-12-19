/* ============================================================
   TRADEMASTER PRO — siglog-ui.js
   Live signal record kept by the push server: every signal the
   engine issues on your watchlist, traded to the end by the same
   rules as the back-test. Out-of-sample evidence that accumulates.
   ============================================================ */
TM.ui.siglog = {
  TFS: ['5m', '15m', '30m', '1h', '2h', '4h', '1d'],

  async api(path, body) {
    const P = TM.push;
    const r = await fetch(P.base() + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'X-TM-Key': P.cfg.key }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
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
      TM.el('div', { style: 'display:flex;gap:8px;margin-bottom:12px' }, save, TM.el('button', { class: 'btn ghost sm', text: TM.t('lg_refresh'), onclick: () => this.load(out, sel, symRow, tfRow, upd) })), out);
    TM.openModal({ title: TM.t('lg_title'), icon: 'flask', body, xwide: true });
    this.load(out, sel, symRow, tfRow, upd);
  },

  async load(out, sel, symRow, tfRow, upd) {
    out.innerHTML = ''; out.append(TM.el('div', { class: 'empty-note', text: TM.t('sg_loading') }));
    try {
      const d = await this.api('/siglog');
      if (sel) {                                              // reflect the saved watchlist in the chips
        sel.syms.clear(); sel.tfs.clear();
        d.watch.pairs.forEach(p => { sel.syms.add(p.sym); sel.tfs.add(p.tf); });
        [symRow, tfRow].forEach(row => TM.$$('.chip', row).forEach(c => c.classList.toggle('active', sel.syms.has(c._v) || sel.tfs.has(c._v))));
        upd();
      }
      this.render(out, d);
    } catch (e) { out.innerHTML = ''; out.append(TM.el('div', { class: 'empty-note', style: 'color:var(--down)', text: TM.t('lg_failed') + ': ' + e.message })); }
  },

  render(out, d) {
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
    if (d.recent.length) out.append(TM.el('div', { class: 'sec-h', text: TM.t('lg_recent') }), TM.el('div', { class: 'tbl-scroll', style: 'max-height:240px' }, TM.el('table', { class: 'tbl' },
      TM.el('thead', {}, TM.el('tr', {}, [TM.t('sg_pair'), 'Time', TM.t('side'), TM.t('sg_score'), 'R', TM.t('sg_reason'), ''].map(h => TM.el('th', { text: h })))),
      TM.el('tbody', {}, d.recent.map(r => TM.el('tr', {},
        TM.el('td', { text: r.sym + ' ' + r.tf }), TM.el('td', { text: TM.fmt.dt(r.t, TM.TF_MIN[r.tf]) }), TM.el('td', { class: r.dir === 1 ? 'up' : 'down', text: r.dir === 1 ? TM.t('long') : TM.t('short') }),
        TM.el('td', { class: 'num', text: r.score }), TM.el('td', { class: 'num ' + (r.r != null ? S.cls(r.r) : ''), text: r.r != null ? S.fR(r.r) : '' }), TM.el('td', { text: r.reason || '' }),
        TM.el('td', { class: 'hint', text: TM.t('lg_' + r.st) })))))));
    out.append(TM.el('div', { class: 'hint', style: 'margin-top:10px', text: TM.t('sg_note') }));
  }
};
