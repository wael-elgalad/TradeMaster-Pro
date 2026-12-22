/* ============================================================
   TRADEMASTER PRO — tester-ui.js (Strategy Tester panel)
   ============================================================ */
(function () {
  const ui = TM.ui = TM.ui || {};
  ui.tester = {
    inited: false, last: null,
    ensure() {
      if (this.inited) return;
      this.inited = true;
      const root = TM.$('#bt-tester');
      root.innerHTML = '';
      root.classList.add('bt-pane');
      const stratSel = TM.el('select', { id: 'bt-strategy', style: 'min-width:170px' },
        Object.entries(TM.bt.BUILTIN).map(([k, v]) => TM.el('option', { value: k, text: v.name })),
        TM.el('option', { value: 'script', text: 'TradeScript editor strategy' }),
        TM.el('option', { value: 'signals', text: TM.t('sg_mode') }));
      this.params = TM.el('span', { id: 'bt-params', style: 'display:inline-flex;gap:8px;align-items:center' });
      const field = (label, id, val, w) => TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' },
        TM.el('span', { text: label }), TM.el('input', { id, type: 'number', value: val, step: 'any', style: 'width:' + (w || 78) + 'px;height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px;color:var(--text)' }));
      const selField = (label, id, opts) => TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' },
        TM.el('span', { text: label }), TM.el('select', { id, style: 'height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 6px;color:var(--text)' }, opts.map(o => TM.el('option', { value: o[0], text: o[1] }))));
      const bar = TM.el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px' },
        TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' }, TM.el('span', { text: TM.t('strategy_sel') }), stratSel),
        this.params,
        TM.el('span', { id: 'bt-std', style: 'display:contents' },
        field(TM.t('initial_capital'), 'bt-capital', 10000, 88),
        field(TM.t('commission'), 'bt-commission', 0.05, 62),
        field(TM.t('slippage'), 'bt-slippage', 0.02, 62),
        selField(TM.t('sizing'), 'bt-sizing', [['pct', TM.t('pct_equity') + ' %'], ['fixed', TM.t('fixed_qty')]]),
        field('Qty %', 'bt-qty', 25, 56),
        field(TM.t('qty'), 'bt-fixedqty', 1, 56),
        field(TM.t('leverage'), 'bt-leverage', 1, 52),
        field(TM.t('sl_mult'), 'bt-sl', 1.5, 56),
        field(TM.t('tp_rr'), 'bt-tp', 2, 56),
        field(TM.t('trailing') + ' %', 'bt-trail', 0, 56),
        TM.el('button', { class: 'btn primary sm', html: TM.icon('play', 13) + ' ' + TM.t('run_backtest'), onclick: () => this.runSel() }),
        TM.el('button', { class: 'btn ghost sm', html: TM.icon('flask', 13) + ' Optimize', onclick: () => this.optimize() }))
      );
      stratSel.addEventListener('change', () => this.renderParams());
      this.results = TM.el('div', { id: 'bt-results' });
      root.append(bar, this.results);
      this.renderParams();
      this.results.innerHTML = '<div class="empty-note">' + TM.t('no_results') + '</div>';
    },
    renderParams() {
      const sel = TM.$('#bt-strategy');
      this.params.innerHTML = '';
      const sig = sel.value === 'signals';
      TM.$('#bt-std').style.display = sig ? 'none' : 'contents';
      this.params.style.flexBasis = sig ? '100%' : '';
      if (sig) { TM.sigtest.controls(this.params, this.results); return; }
      if (sel.value === 'script') {
        this.params.appendChild(TM.el('span', { class: 'hint', text: 'Uses the strategy currently loaded in the TradeScript editor tab.' }));
        return;
      }
      const def = TM.bt.BUILTIN[sel.value];
      def.params.forEach(([k, d]) => {
        this.params.appendChild(TM.el('label', { style: 'display:inline-flex;flex-direction:column;gap:2px;font-size:10px;color:var(--text-faint)' },
          TM.el('span', { text: k }), TM.el('input', { dataset: { pk: k }, type: 'number', value: d, step: 'any', style: 'width:64px;height:28px;background:var(--panel2);border:1px solid var(--border2);border-radius:6px;padding:0 8px;color:var(--text)' })));
      });
    },
    runSel() {
      const panel = TM.charts && TM.charts.active();
      if (!panel || !panel.data.length) { TM.toast(TM.t('no_data'), 'warn'); return; }
      const sel = TM.$('#bt-strategy').value;
      if (sel === 'signals') { TM.sigtest.runChart(this.results); return; }
      let strat;
      if (sel === 'script') {
        const { ast, errs } = TM.script.compile(TM.$('.ed-input') ? TM.$('.ed-input').value : '');
        if (errs.length || !ast) { TM.toast(TM.t('compile_err') + ': ' + (errs[0] ? errs[0].msg : ''), 'err'); return; }
        const { out, errors } = TM.script.run(ast, panel.data, { tfMin: panel.tfMin });
        if (errors.length) { TM.toast(TM.t('run_err') + ': ' + errors[0].msg, 'err'); return; }
        if (out.header.kind !== 'strategy' || !out.cmds.length) { TM.toast('The editor script is not a strategy.', 'warn'); return; }
        strat = { kind: 'script', cmds: out.cmds, title: out.header.title };
      } else {
        const params = {};
        TM.$$('#bt-params input').forEach(inp => { params[inp.dataset.pk] = +inp.value; });
        strat = { kind: sel, params, title: TM.bt.BUILTIN[sel].name };
      }
      const res = TM.bt.run(panel.data, strat, TM.bt.optsFromUI());
      res.sym = panel.symbol; res.tf = panel.tf;
      this.showResult(res);
      TM.log('[tester] ' + strat.title + ' on ' + panel.symbol + ' ' + panel.tf + ' → ' + res.metrics.total + ' trades, net ' + TM.fmt.num(res.metrics.netPct, 2) + '%');
    },
    optimize() {
      const panel = TM.charts && TM.charts.active();
      if (!panel || !panel.data.length) { TM.toast(TM.t('no_data'), 'warn'); return; }
      const sel = TM.$('#bt-strategy').value;
      if (sel === 'script') { TM.toast('Optimization sweeps built-in strategy parameters — pick a built-in strategy.', 'warn', 4500); return; }
      const def = TM.bt.BUILTIN[sel];
      const opts = TM.bt.optsFromUI();
      const vals = (v) => Array.from(new Set([Math.max(2, Math.round(v * 0.5)), Math.max(2, Math.round(v * 0.75)), v, Math.round(v * 1.5), Math.round(v * 2)]));
      const grids = def.params.map(([k, d]) => [k, d, vals(d)]);
      /* sweep first two parameters (≤ 36 combos), rank by net % with ≥ 5 trades */
      /* out-of-sample check: net % of trades entered in the LAST 30% of the
         period — rankings on the full sample overfit the noise (the signals
         tester shows the same warning) */
      const cutT = panel.data[Math.max(0, Math.floor(panel.data.length * 0.7))].t;
      const oosPct = (res) => res.trades.filter(t => t.tIn >= cutT).reduce((a, t) => a + t.pnl, 0) / opts.capital * 100;
      const combos = [];
      const [k0, d0, g0] = grids[0];
      const g1 = grids[1] ? grids[1][2] : [null];
      for (const a of g0) for (const b of g1) {
        if (combos.length >= 36) break;
        const params = {}; params[k0] = a; if (b != null) params[grids[1][0]] = b;
        const res = TM.bt.run(panel.data, { kind: sel, params, title: def.name }, opts);
        combos.push({ params, m: res.metrics, oos: oosPct(res) });
      }
      combos.sort((x, y) => (y.m.total >= 5 ? y.m.netPct : -1e9) - (x.m.total >= 5 ? x.m.netPct : -1e9));
      const top = combos.filter(c => c.m.total >= 5).slice(0, 10);
      const tbl = TM.el('table', { class: 'tbl' },
        TM.el('thead', {}, TM.el('tr', {}, [TM.t('strategy_sel') + ' params', TM.t('total_trades'), TM.t('win_rate'), TM.t('profit_factor'), TM.t('net_profit'), 'OOS 30%'].map(h => TM.el('th', { text: h })))),
        TM.el('tbody', {}, top.map(c => TM.el('tr', {},
          TM.el('td', { text: Object.entries(c.params).map(([k, v]) => k + '=' + v).join(' · ') }),
          TM.el('td', { class: 'num', text: c.m.total }),
          TM.el('td', { class: 'num', text: TM.fmt.num(c.m.winRate, 1) + '%' }),
          TM.el('td', { class: 'num', text: isFinite(c.m.pf) ? TM.fmt.num(c.m.pf, 2) : '∞' }),
          TM.el('td', { class: 'num ' + (c.m.netPct >= 0 ? 'up' : 'down'), text: TM.fmt.num(c.m.netPct, 2) + '%' }),
          TM.el('td', { class: 'num ' + (c.oos >= 0 ? 'up' : 'down'), text: TM.fmt.num(c.oos, 2) + '%' })))));
      this.results.innerHTML = '';
      this.results.append(
        TM.el('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:8px' },
          TM.el('b', { text: 'Optimization — ' + def.name }),
          TM.el('span', { class: 'hint', text: combos.length + ' parameter combinations on ' + panel.symbol + ' ' + panel.tf + ' · ranked by in-sample net % (≥5 trades) · OOS = last 30% of the period' }),
          TM.el('span', { class: 'tb-spacer' }),
          TM.el('button', { class: 'btn sm ghost', text: '← ' + TM.t('close'), onclick: () => { this.results.innerHTML = '<div class="empty-note">' + TM.t('no_results') + '</div>'; } })),
        TM.el('div', { class: 'tbl-scroll', style: 'max-height:260px' }, tbl));
      TM.log('[optimizer] ' + def.name + ': ' + combos.length + ' combos, best ' + (top[0] ? TM.fmt.num(top[0].m.netPct, 2) + '%' : 'n/a'));
    },
    showResult(res) {
      this.last = res;
      const m = res.metrics;
      const stat = (v, l, cls) => TM.el('div', { class: 'stat' }, TM.el('div', { class: 'v ' + (cls || ''), text: v }), TM.el('div', { class: 'l', text: l }));
      const colorCls = (v) => v > 0 ? 'up' : v < 0 ? 'down' : '';
      const eqCanvas = TM.el('canvas', { style: 'width:100%;height:150px;display:block;background:var(--bg2);border:1px solid var(--border);border-radius:8px' });
      this.results.innerHTML = '';
      this.results.append(
        TM.el('div', { class: 'stat-grid' },
          stat(TM.fmt.num(m.netPct, 2) + '%', TM.t('net_profit'), colorCls(m.netPct)),
          stat(m.total, TM.t('total_trades')),
          stat(TM.fmt.num(m.winRate, 1) + '%', TM.t('win_rate')),
          stat(isFinite(m.pf) ? TM.fmt.num(m.pf, 2) : '∞', TM.t('profit_factor')),
          stat(TM.fmt.num(m.maxDD, 1) + '%', TM.t('max_dd'), 'down'),
          stat(TM.fmt.smart(m.avgWin), TM.t('avg_win'), 'up'),
          stat(TM.fmt.smart(m.avgLoss), TM.t('avg_loss'), 'down'),
          stat(TM.fmt.smart(m.expectancy), TM.t('expectancy'))
        ),
        TM.el('div', { class: 'sec-h', text: TM.t('equity_curve') }),
        eqCanvas,
        TM.el('div', { style: 'display:flex;gap:8px;margin:10px 0;align-items:center' },
          TM.el('span', { class: 'sec-h', style: 'margin:0', text: TM.t('trades_tbl') + ' (' + res.trades.length + ')' }),
          TM.el('span', { class: 'tb-spacer' }),
          TM.el('button', { class: 'btn sm ghost', html: TM.icon('download', 13) + ' ' + TM.t('export_csv'), onclick: () => this.exportCSV(res) })
        ),
        TM.el('div', { class: 'tbl-scroll', style: 'max-height:220px' }, this.tradesTable(res)),
        TM.el('div', { class: 'sec-h', text: TM.t('monthly') }),
        TM.el('div', { class: 'tbl-scroll', style: 'max-height:180px' }, this.monthlyTable(res))
      );
      this.drawEquity(eqCanvas, res);
    },
    drawEquity(cv, res) {
      const W = cv.clientWidth || 600, H = 150;
      const dpr = devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = H * dpr;
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const eq = res.equity; if (!eq.length) return;
      let lo = Math.min(...eq, res.opts.capital), hi = Math.max(...eq, res.opts.capital);
      if (hi - lo < 1e-9) hi = lo + 1;
      const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
      const x = (i) => i / Math.max(1, eq.length - 1) * (W - 8) + 4;
      const y = (v) => H - 8 - (v - lo) / (hi - lo) * (H - 16);
      /* grid */
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      for (let g = 0; g <= 3; g++) { const yy = 8 + g * (H - 16) / 3; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
      const y0 = y(res.opts.capital);
      ctx.strokeStyle = 'rgba(141,154,173,0.6)'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W, y0); ctx.stroke(); ctx.setLineDash([]);
      const up = eq[eq.length - 1] >= res.opts.capital;
      const col = up ? '#26a69a' : '#ef5350';
      ctx.beginPath();
      eq.forEach((v, i) => { if (i === 0) ctx.moveTo(x(i), y(v)); else ctx.lineTo(x(i), y(v)); });
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.lineTo(x(eq.length - 1), H); ctx.lineTo(x(0), H); ctx.closePath();
      ctx.fillStyle = up ? 'rgba(38,166,154,0.10)' : 'rgba(239,83,80,0.10)'; ctx.fill();
      ctx.fillStyle = '#8d9aad'; ctx.font = '10px system-ui';
      ctx.fillText(TM.fmt.price(hi, 0), 6, 14);
      ctx.fillText(TM.fmt.price(lo, 0), 6, H - 4);
    },
    tradesTable(res) {
      const dec = res.sym && TM.SYM_MAP[res.sym] ? TM.SYM_MAP[res.sym].digits : 2;
      const tbl = TM.el('table', { class: 'tbl' },
        TM.el('thead', {}, TM.el('tr', {},
          ['Entry time', 'Exit time', TM.t('side'), TM.t('qty'), TM.t('entry_price'), TM.t('exit_price'), TM.t('pnl'), 'Reason'].map(h => TM.el('th', { text: h })))),
        TM.el('tbody', {}, res.trades.slice().reverse().map(t => TM.el('tr', {},
          TM.el('td', { text: TM.fmt.dt(t.tIn, TM.TF_MIN[res.tf] || 15) }),
          TM.el('td', { text: TM.fmt.dt(t.tOut, TM.TF_MIN[res.tf] || 15) }),
          TM.el('td', { text: t.side === 1 ? TM.t('long') : TM.t('short'), class: t.side === 1 ? 'up' : 'down' }),
          TM.el('td', { class: 'num', text: TM.fmt.smart(t.qty, 4) }),
          TM.el('td', { class: 'num', text: TM.fmt.price(t.entry, dec) }),
          TM.el('td', { class: 'num', text: TM.fmt.price(t.exit, dec) }),
          TM.el('td', { class: 'num ' + (t.pnl > 0 ? 'up' : 'down'), text: TM.fmt.num(t.pnl, 2) }),
          TM.el('td', { text: t.reason })
        ))));
      return tbl;
    },
    monthlyTable(res) {
      if (!res.monthly.length) return TM.el('div', { class: 'empty-note', text: '—' });
      return TM.el('table', { class: 'tbl' },
        TM.el('thead', {}, TM.el('tr', {}, ['Month', TM.t('pnl'), '%', TM.t('total_trades')].map(h => TM.el('th', { text: h })))),
        TM.el('tbody', {}, res.monthly.map(m => TM.el('tr', {},
          TM.el('td', { text: m.month }),
          TM.el('td', { class: 'num ' + (m.pnl > 0 ? 'up' : 'down'), text: TM.fmt.num(m.pnl, 2) }),
          TM.el('td', { class: 'num ' + (m.pct > 0 ? 'up' : 'down'), text: TM.fmt.num(m.pct, 2) + '%' }),
          TM.el('td', { class: 'num', text: m.n })
        ))));
    },
    exportCSV(res) {
      const dec = 6;
      let csv = 'TRADEMASTER PRO — Backtest report\n';
      csv += 'Symbol,' + (res.sym || '') + ',Timeframe,' + (res.tf || '') + '\n';
      csv += 'Net profit %,' + TM.fmt.num(res.metrics.netPct, 3) + ',Trades,' + res.metrics.total + ',Win rate %,' + TM.fmt.num(res.metrics.winRate, 2) + ',PF,' + (isFinite(res.metrics.pf) ? TM.fmt.num(res.metrics.pf, 3) : 'inf') + ',MaxDD %,' + TM.fmt.num(res.metrics.maxDD, 2) + '\n\n';
      csv += 'entry_time,exit_time,side,qty,entry,exit,pnl,reason\n';
      for (const t of res.trades) csv += [new Date(t.tIn).toISOString(), new Date(t.tOut).toISOString(), t.side === 1 ? 'long' : 'short', t.qty.toFixed(dec), t.entry.toFixed(dec), t.exit.toFixed(dec), t.pnl.toFixed(2), t.reason].join(',') + '\n';
      csv += '\nmonth,pnl,pct,trades\n';
      for (const m of res.monthly) csv += [m.month, m.pnl.toFixed(2), m.pct.toFixed(2), m.n].join(',') + '\n';
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = TM.el('a', { href: URL.createObjectURL(blob), download: 'trademaster_backtest.csv' });
      document.body.appendChild(a); a.click(); a.remove();
    }
  };
})();
