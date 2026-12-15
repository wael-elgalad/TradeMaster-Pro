/* ============================================================
   TRADEMASTER PRO — tabs.js — bottom panel tabs, console, portfolio
   ============================================================ */
(function () {
  const ui = TM.ui = TM.ui || {};

  ui.tabs = {
    init() {
      TM.$$('.bt-tab').forEach(b => b.addEventListener('click', () => this.bottom(b.dataset.bt)));
      TM.$('#bt-collapse').addEventListener('click', () => {
        const bb = TM.$('#bottom');
        bb.classList.toggle('collapsed');
        TM.$('#bt-collapse').innerHTML = bb.classList.contains('collapsed') ? TM.icon('chevU', 15) : TM.icon('chevD', 15);
        TM.charts.each(p => p.resize());
        TM.ui.saveWorkspace(true);
      });
      const bb = TM.$('#bottom');
      bb.classList.contains('collapsed') ? null : bb.classList.add('collapsed');
      TM.$('#bt-collapse').innerHTML = TM.icon('chevU', 15);
    },
    openBottom() {
      const bb = TM.$('#bottom');
      bb.classList.remove('collapsed');
      TM.$('#bt-collapse').innerHTML = TM.icon('chevD', 15);
      TM.charts.each(p => p.resize());
    },
    bottom(tab) {
      this.openBottom();
      TM.$$('.bt-tab').forEach(b => b.classList.toggle('active', b.dataset.bt === tab));
      TM.$$('.bt-body').forEach(b => b.classList.toggle('active', b.id === 'bt-' + tab));
      if (tab === 'script') TM.ui.script.ensure();
      if (tab === 'tester') TM.ui.tester.ensure();
      if (tab === 'ai') TM.ui.ai.ensure();
      if (tab === 'portfolio') TM.ui.portfolio.ensure();
      if (tab === 'console') TM.ui.console.ensure();
      TM.charts.each(p => p.resize());
    }
  };

  /* ---------------- console ---------------- */
  ui.console = {
    inited: false,
    ensure() {
      if (this.inited) { this.render(); return; }
      this.inited = true;
      const root = TM.$('#bt-console');
      root.innerHTML = '';
      root.classList.add('bt-pane');
      this.list = TM.el('div', { style: 'font-family:var(--mono);font-size:11.5px;line-height:1.7;overflow:auto;height:100%' });
      root.append(TM.el('div', { style: 'display:flex;align-items:center;gap:8px;margin-bottom:8px' },
        TM.el('b', { text: TM.t('script_console') }),
        TM.el('span', { class: 'tb-spacer' }),
        TM.el('button', { class: 'btn sm ghost', text: TM.t('clear'), onclick: () => { TM.logs.length = 0; this.render(); } })), this.list);
      TM.bus.on('log', () => { if (TM.$('.bt-tab[data-bt=console]').classList.contains('active')) this.render(); });
      this.render();
    },
    render() {
      if (!this.list) return;
      const colors = { info: 'var(--text-dim)', warn: 'var(--warn)', error: 'var(--down)', script: 'var(--cyan)' };
      this.list.innerHTML = TM.logs.slice(-120).reverse().map(l =>
        '<div style="color:' + (colors[l.level] || colors.info) + '">[' + TM.fmt.hm(l.t) + '] ' + TM.htmlSafe(l.msg) + '</div>').join('') ||
        '<div style="color:var(--text-faint)">—</div>';
    }
  };

  /* ---------------- portfolio ---------------- */
  ui.portfolio = {
    inited: false,
    list() { return TM.store.get('portfolio', []); },
    save() { TM.store.set('portfolio', this.list()); TM.bus.emit('portfolio'); },
    ensure() {
      if (!this.inited) {
        this.inited = true;
        const root = TM.$('#bt-portfolio');
        root.innerHTML = '';
        root.classList.add('bt-pane');
        this.stats = TM.el('div', { class: 'stat-grid' });
        this.paperWrap = TM.el('div', {});
        this.ordersWrap = TM.el('div', {});
        this.tblWrap = TM.el('div', { class: 'tbl-scroll', style: 'max-height:210px' });
        root.append(
          TM.el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:10px' },
            TM.el('b', { text: TM.t('tab_portfolio') }),
            TM.el('span', { class: 'tb-spacer' }),
            TM.el('button', { class: 'btn primary sm', html: TM.icon('plus', 13) + ' ' + TM.t('add_trade'), onclick: () => this.addModal() }),
            TM.el('button', { class: 'btn sm ghost', html: TM.icon('list', 13) + ' ' + TM.t('report_btn'), onclick: () => this.report() }),
            TM.el('button', { class: 'btn sm ghost', text: TM.t('export_csv'), onclick: () => this.exportCSV() })),
          this.paperWrap, this.stats, this.ordersWrap, this.tblWrap);
      }
      this.render();
    },
    pnl(t) {
      const meta = SYM_MAP[t.sym];
      const exit = t.exit != null ? t.exit : (TM.tickers[t.sym] ? TM.tickers[t.sym].price : null);
      if (exit == null) return null;
      return (exit - t.entry) * t.qty * (t.side === 'long' ? 1 : -1);
    },
    /* close an open position (manual ×, SL or TP) and update the paper balance */
    close(id, price, reason) {
      const arr = this.list();
      const t = arr.find(x => x.id === id);
      if (!t || t.exit != null || !isFinite(price)) return;
      t.exit = price; t.exitT = Date.now(); t.reason = reason || 'manual';
      TM.store.set('portfolio', arr);
      const pnl = this.pnl(t) || 0;
      if (TM.paper) TM.paper.addPnl(pnl);
      const label = reason === 'tp' ? TM.t('tp_hit') : reason === 'sl' ? TM.t('sl_hit') : TM.t('pos_closed');
      TM.toast(label + ': ' + t.sym + ' ' + (pnl >= 0 ? '+' : '') + TM.fmt.num(pnl, 2), pnl >= 0 ? 'ok' : 'warn', 5000, TM.icon(reason === 'tp' ? 'target' : reason === 'sl' ? 'warn' : 'check'));
      if (TM.sound) TM.sound.play(reason === 'tp' ? 'buy' : reason === 'sl' ? 'sell' : 'ok');
      TM.log('[portfolio] closed ' + t.sym + ' @ ' + price + ' (' + (reason || 'manual') + ') pnl=' + pnl.toFixed(2));
      if (this.inited) this.render();
    },
    renderPaper() {
      if (!this.paperWrap || !TM.paper) return;
      this.paperWrap.innerHTML = '';
      const s = TM.paper.sess();
      if (!s) {
        const inp = TM.el('input', { id: 'paper-bal', type: 'number', min: '1', value: TM.store.get('paperLastBal', 10000), style: 'width:110px;height:30px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px' });
        this.paperWrap.appendChild(TM.el('div', { class: 'empty-note', style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' },
          TM.el('span', { html: TM.icon('flask', 14) + ' <b>' + TM.t('paper_title') + '</b>' }),
          TM.el('span', { text: TM.t('paper_hint'), style: 'flex:1;min-width:170px' }),
          inp,
          TM.el('button', { class: 'btn primary sm', text: TM.t('paper_start'), onclick: () => { const v = +TM.$('#paper-bal').value || 10000; TM.store.set('paperLastBal', v); TM.paper.start(v); } })));
        const h = TM.paper.history();
        if (h.length) {
          const chips = TM.el('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px' },
            TM.el('span', { text: TM.t('paper_history') + ':', style: 'font-size:11px;color:var(--text-dim)' }));
          h.slice(0, 4).forEach(x => chips.appendChild(TM.el('span', { class: 'wl-chg ' + (x.returnPct >= 0 ? 'upbg up' : 'downbg down'), style: 'font-size:10.5px', text: TM.fmt.hm(x.startT) + ' · ' + (x.returnPct >= 0 ? '+' : '') + x.returnPct.toFixed(2) + '%' })));
          this.paperWrap.appendChild(chips);
        }
        return;
      }
      const eq = TM.paper.equity(), pnl = eq != null ? eq - s.startBalance : null;
      const st = TM.paper.stats();
      const chip = (v, l2, cls) => TM.el('div', { class: 'stat' }, TM.el('div', { class: 'v ' + (cls || ''), text: v }), TM.el('div', { class: 'l', text: l2 }));
      this.paperWrap.appendChild(TM.el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:6px' },
        TM.el('b', { html: TM.icon('flask', 13) + ' ' + TM.t('paper_title'), style: 'color:var(--cyan)' }),
        TM.el('span', { class: 'tb-spacer' }),
        TM.el('button', { class: 'btn sm ghost', text: TM.t('paper_end'), onclick: () => { if (confirm(TM.t('paper_confirm'))) TM.paper.end(); } })));
      this.paperWrap.appendChild(TM.el('div', { class: 'stat-grid' },
        chip(TM.fmt.num(s.balance, 2), TM.t('paper_balance_now')),
        chip(eq != null ? TM.fmt.num(eq, 2) : '—', TM.t('paper_equity')),
        chip(pnl == null ? '—' : (pnl >= 0 ? '+' : '') + TM.fmt.num(pnl, 2), TM.t('paper_sess_pnl'), pnl != null && pnl < 0 ? 'down' : 'up'),
        chip((st ? st.closed : 0) + ' / ' + (st ? st.wins : 0), TM.t('paper_closed_trades') + ' / ' + TM.t('win_rate'))));
    },
    render() {
      const l = this.list();
      let realized = 0, wins = 0, closed = 0, unreal = 0, open = 0;
      for (const t of l) {
        if (t.exit != null) {
          realized += this.pnl(t); closed++;
          if (this.pnl(t) > 0) wins++;
        } else { const p = this.pnl(t); if (p != null) unreal += p; open++; }
      }
      const stat = (v, l2, cls) => TM.el('div', { class: 'stat' }, TM.el('div', { class: 'v ' + (cls || ''), text: v }), TM.el('div', { class: 'l', text: l2 }));
      this.stats.innerHTML = '';
      this.stats.append(
        stat(TM.fmt.num(realized, 2), TM.t('realized_pnl'), realized >= 0 ? 'up' : 'down'),
        stat(TM.fmt.num(unreal, 2), 'Unrealized', unreal >= 0 ? 'up' : 'down'),
        stat(closed ? TM.fmt.num(wins / closed * 100, 1) + '%' : '—', TM.t('win_rate')),
        stat(open, TM.t('open_pos'))
      );
      const tbl = TM.el('table', { class: 'tbl' },
        TM.el('thead', {}, TM.el('tr', {}, [TM.t('symbol'), TM.t('side'), TM.t('qty'), TM.t('entry_price'), TM.t('exit_price'), 'SL', 'TP', TM.t('pnl'), ''].map(h => TM.el('th', { text: h })))),
        TM.el('tbody', {}, l.slice().reverse().map(t => {
          const p = this.pnl(t);
          const fmtStop = (v) => v != null && isFinite(v) && v > 0 ? TM.fmt.price(v, 4) : '—';
          return TM.el('tr', {},
            TM.el('td', { text: t.sym }),
            TM.el('td', { text: TM.t(t.side === 'long' ? 'long' : 'short'), class: t.side === 'long' ? 'up' : 'down' }),
            TM.el('td', { class: 'num', text: t.qty }),
            TM.el('td', { class: 'num', text: TM.fmt.price(t.entry, 4) }),
            TM.el('td', { class: 'num', text: t.exit != null ? TM.fmt.price(t.exit, 4) : '· ' + TM.t('open_pos') }),
            TM.el('td', { class: 'num', style: 'color:var(--down)', text: fmtStop(t.sl) }),
            TM.el('td', { class: 'num', style: 'color:var(--up)', text: fmtStop(t.tp) }),
            TM.el('td', { class: 'num ' + (p == null ? '' : p >= 0 ? 'up' : 'down'), text: p == null ? '—' : TM.fmt.num(p, 2) }),
            TM.el('td', {}, TM.el('button', { class: 'wl-x', style: 'visibility:visible', html: TM.icon(t.exit != null ? 'trash' : 'x', 11), title: t.exit != null ? TM.t('delete') : TM.t('close_pos'), onclick: () => {
              if (t.exit == null) { const px = (TM.tickers[t.sym] || {}).price; this.close(t.id, isFinite(px) ? px : t.entry, 'manual'); }
              else { TM.store.set('portfolio', TM.store.get('portfolio', []).filter(x => x.id !== t.id)); this.render(); }
            } })));
        })));
      this.tblWrap.innerHTML = '';
      this.tblWrap.appendChild(l.length ? tbl : TM.el('div', { class: 'empty-note', text: TM.t('no_trades') }));
      if (this.paperWrap) this.renderPaper();
      if (this.ordersWrap && TM.orders) TM.orders.renderInto(this.ordersWrap);
    },
    addModal() {
      const syms = SYMBOLS.map(s => s.s);
      const symSel = TM.el('select', { style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px' }, syms.map(s => TM.el('option', { value: s, text: s })));
      const sideSel = TM.el('select', { id: 'pf-side', style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px' },
        TM.el('option', { value: 'long', text: TM.t('long') }), TM.el('option', { value: 'short', text: TM.t('short') }));
      const num = (id, v, ph) => TM.el('input', { id, type: 'number', step: 'any', value: v, placeholder: ph, style: 'height:32px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 10px' });
      const p = TM.charts && TM.charts.active();
      const atrBtn = TM.el('button', { class: 'btn sm ghost', html: TM.icon('target', 12) + ' ' + TM.t('atr_sl_tp'), onclick: () => {
        const entry = +TM.$('#pf-entry', body).value;
        const pnl2 = TM.charts && TM.charts.active();
        if (!pnl2 || !pnl2.data || pnl2.data.length < 20 || !(entry > 0)) { TM.toast(TM.t('tf_unsupported'), 'warn'); return; }
        const atrs = atrArr(pnl2.data, 14);
        const atr = atrs[pnl2.data.length - 2];
        if (!isFinite(atr) || atr <= 0) { TM.toast(TM.t('tf_unsupported'), 'warn'); return; }
        const sign = TM.$('#pf-side', body).value === 'long' ? 1 : -1;
        TM.$('#pf-sl', body).value = parseFloat((entry - sign * 1.5 * atr).toFixed(6));
        TM.$('#pf-tp', body).value = parseFloat((entry + sign * 3 * atr).toFixed(6));
      } });
      const body = TM.el('div', {},
        TM.el('div', { class: 'grid2' },
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('symbol') }), symSel),
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('side') }), sideSel)),
        TM.el('div', { class: 'grid3' },
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('qty') }), num('pf-qty', 1)),
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('entry_price') }), num('pf-entry', p ? p.lastClose() || '' : '')),
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('exit_price') + ' (empty = open)' }), num('pf-exit', ''))),
        TM.el('div', { class: 'grid3' },
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('sl_price') }), num('pf-sl', '')),
          TM.el('div', { class: 'field' }, TM.el('label', { text: TM.t('tp_price') }), num('pf-tp', '')),
          TM.el('div', { class: 'field', style: 'display:flex;align-items:flex-end' }, atrBtn)));
      const cancel = TM.el('button', { class: 'btn ghost', text: TM.t('cancel'), onclick: () => md.close() });
      const ok = TM.el('button', { class: 'btn primary', text: TM.t('add'), onclick: () => {
        const arr = TM.store.get('portfolio', []);
        const slv = TM.$('#pf-sl', body).value, tpv = TM.$('#pf-tp', body).value;
        arr.push({ id: TM.uid(), sym: symSel.value, side: sideSel.value, qty: +TM.$('#pf-qty', body).value || 1, entry: +TM.$('#pf-entry', body).value || 0, exit: TM.$('#pf-exit', body).value === '' ? null : +TM.$('#pf-exit', body).value, sl: slv === '' ? null : +slv, tp: tpv === '' ? null : +tpv, t: Date.now() });
        TM.store.set('portfolio', arr);
        this.render();
        md.close();
      } });
      const md = TM.openModal({ title: TM.t('add_trade'), icon: 'briefcase', body, footer: [cancel, ok] });
    },
    /* performance report: self-contained printable page (browser print → PDF) */
    reportHTML() {
      const l = this.list();
      const closed = [];
      for (const t of l) { if (t.exit != null) { const p = this.pnl(t); if (p != null) closed.push({ pnl: p }); } }
      const st = TM.paper.statsCalc(closed);
      const open = l.filter(t => t.exit == null);
      let unreal = 0; for (const t of open) { const p = this.pnl(t); if (p != null) unreal += p; }
      const dir = (TM.lang && TM.lang.cur === 'ar') ? 'rtl' : 'ltr';
      const esc = (s) => TM.htmlSafe(String(s));
      const money = (v) => (v == null || !isFinite(v)) ? '—' : (v >= 0 ? '+' : '') + v.toFixed(2);
      const pfTxt = st.profitFactor == null ? '—' : (isFinite(st.profitFactor) ? st.profitFactor.toFixed(2) : '∞');
      const reasonTxt = (r) => r === 'tp' ? TM.t('tp_hit') : r === 'sl' ? TM.t('sl_hit') : r === 'manual' ? TM.t('pos_closed') : '—';
      const rows = l.map(t => {
        const p = this.pnl(t);
        return '<tr><td>' + esc(t.sym) + '</td><td style="color:' + (t.side === 'long' ? '#0a8f4a' : '#c62828') + '">' + esc(TM.t(t.side === 'long' ? 'long' : 'short')) + '</td><td>' + t.qty + '</td><td>' + TM.fmt.price(t.entry, 4) + '</td><td>' + (t.exit != null ? TM.fmt.price(t.exit, 4) : '—') + '</td><td>' + ((t.sl != null && isFinite(t.sl)) ? TM.fmt.price(t.sl, 4) : '—') + '</td><td>' + ((t.tp != null && isFinite(t.tp)) ? TM.fmt.price(t.tp, 4) : '—') + '</td><td style="color:' + (p == null ? '#667' : p >= 0 ? '#0a8f4a' : '#c62828') + '">' + (p == null ? '—' : money(p)) + '</td><td>' + (t.exit != null ? esc(reasonTxt(t.reason)) : esc(TM.t('open_pos'))) + '</td></tr>';
      }).join('');
      const card = (v, lab) => '<div class="card"><div class="v">' + v + '</div><div class="l">' + esc(lab) + '</div></div>';
      let html = '<!DOCTYPE html><html dir="' + dir + '"><head><meta charset="utf-8"><title>' + esc(TM.t('report_title')) + '</title><style>' +
        'body{font-family:system-ui,-apple-system,Segoe UI,Arial;background:#f4f6f9;color:#1c2330;margin:28px}' +
        'h1{font-size:20px;margin:0}h2{font-size:14px;color:#556;margin:0 0 10px}' +
        '.wrap{max-width:900px;margin:0 auto}' +
        '.card{background:#fff;border:1px solid #e2e7ef;border-radius:10px;padding:14px 16px;box-sizing:border-box}' +
        '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px;margin:14px 0}' +
        '.card .v{font-size:16px;font-weight:800}.card .l{font-size:11px;color:#778;margin-top:3px}' +
        'table{width:100%;border-collapse:collapse;font-size:12px;background:#fff;border:1px solid #e2e7ef;border-radius:10px;overflow:hidden}' +
        'th{background:#eef1f6;text-align:start;padding:7px 9px;font-size:11px;color:#556}' +
        'td{padding:6px 9px;border-top:1px solid #eef1f6}' +
        '.muted{color:#778;font-size:11.5px;margin-top:10px}' +
        '@media print{body{margin:8px;background:#fff}.card,table{break-inside:avoid}}' +
        '</style></head><body><div class="wrap">' +
        '<h1>' + esc(TM.t('report_title')) + ' — TRADEMASTER PRO</h1>' +
        '<div class="muted">' + esc(TM.t('report_generated')) + ': ' + new Date().toLocaleString() + '</div>';
      const s = TM.paper ? TM.paper.sess() : null;
      if (s) {
        const eq = TM.paper.equity(), pnlS = eq != null ? eq - s.startBalance : null;
        html += '<h2 style="margin-top:18px">' + esc(TM.t('paper_title')) + '</h2><div class="grid">' +
          card(TM.fmt.num(s.balance, 2), TM.t('paper_balance_now')) +
          card(eq != null ? TM.fmt.num(eq, 2) : '—', TM.t('paper_equity')) +
          card(pnlS == null ? '—' : money(pnlS), TM.t('paper_sess_pnl')) +
          card((pnlS == null ? 0 : (pnlS / s.startBalance * 100)).toFixed(2) + '%', TM.t('paper_return')) + '</div>';
      }
      html += '<h2 style="margin-top:18px">' + esc(TM.t('report_btn')) + '</h2><div class="grid">' +
        card(money(st.net), TM.t('realized_pnl')) +
        card(money(unreal), 'Unrealized') +
        card(st.closed ? st.winRate.toFixed(1) + '%' : '—', TM.t('win_rate')) +
        card(pfTxt, TM.t('profit_factor')) +
        card(money(st.expectancy), TM.t('expectancy')) +
        card(money(st.avgWin), TM.t('avg_win')) +
        card(money(st.avgLoss ? -st.avgLoss : null), TM.t('avg_loss')) +
        card(money(st.maxWin || null), TM.t('max_win')) +
        card(money(st.maxLoss || null), TM.t('max_loss')) +
        card(String(l.length), TM.t('trades_total')) + '</div>';
      html += '<table><thead><tr><th>' + [TM.t('symbol'), TM.t('side'), TM.t('qty'), TM.t('entry_price'), TM.t('exit_price'), 'SL', 'TP', TM.t('pnl'), TM.t('status')].map(esc).join('</th><th>') + '</th></tr></thead><tbody>' + (rows || '<tr><td colspan="9">—</td></tr>') + '</tbody></table>';
      html += '<div class="muted">TRADEMASTER PRO · ' + esc(TM.t('report_note')) + '</div></div></body></html>';
      return html;
    },
    report() {
      let w = null;
      try { w = window.open('', '_blank'); } catch (e) { /* popup blocked */ }
      if (!w) { TM.toast(TM.t('popup_blocked'), 'warn', 4000); return; }
      try {
        w.document.open(); w.document.write(this.reportHTML()); w.document.close();
        setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* print unavailable */ } }, 350);
      } catch (e) { TM.toast(TM.t('popup_blocked'), 'warn', 4000); }
    },
    exportCSV() {
      let csv = 'symbol,side,qty,entry,exit,pnl\n';
      for (const t of this.list()) { const p = this.pnl(t); csv += [t.sym, t.side, t.qty, t.entry, t.exit == null ? 'OPEN' : t.exit, p == null ? '' : p.toFixed(2)].join(',') + '\n'; }
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = TM.el('a', { href: URL.createObjectURL(blob), download: 'trademaster_portfolio.csv' });
      document.body.appendChild(a); a.click(); a.remove();
    }
  };
})();
