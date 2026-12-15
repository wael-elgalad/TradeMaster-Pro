/* ============================================================
   TRADEMASTER PRO — script-ui.js (editor + run pipeline)
   ============================================================ */
(function () {
  const EDITOR_DEFAULT =
`// Welcome to TradeScript — the TRADEMASTER PRO scripting language.
// Columnar series language: functions operate on whole series.
// Try the EMA cross below, then press "Compile & Run".

indicator("My First Indicator", overlay=true)

fast = ema(close, 21)
slow = ema(close, 50)
buy = crossover(fast, slow)
sell = crossunder(fast, slow)

plot(fast, color="orange", title="EMA 21")
plot(slow, color="blue", title="EMA 50")
plotshape(buy, "BUY", style=triangleup, color="green")
plotshape(sell, "SELL", style=triangledown, color="red")
`;

  const ui = TM.ui = TM.ui || {};

  ui.script = {
    inited: false, cur: null, _cmpTimer: null,

    ensure() {
      if (this.inited) return;
      this.inited = true;
      const root = TM.$('#bt-script');
      root.innerHTML = '';
      root.classList.add('bt-pane');
      this.files = TM.el('div', { class: 'ed-files' });
      const tb = TM.el('div', { class: 'ed-toolbar' },
        this.files,
        TM.el('button', { class: 'btn sm', html: TM.icon('plus', 13) + '<span class="btn-txt"> ' + TM.t('new_script') + '</span>', onclick: () => this.newScript() }),
        TM.el('button', { class: 'btn sm', html: TM.icon('save', 13) + '<span class="btn-txt"> ' + TM.t('save_script') + '</span>', onclick: () => this.save() }),
        TM.el('button', { class: 'btn sm', html: TM.icon('book', 13) + '<span class="btn-txt"> ' + TM.t('templates') + '</span>', onclick: (e) => this.templatesMenu(e.currentTarget) }),
        TM.el('button', { class: 'btn sm', html: TM.icon('refresh', 13) + '<span class="btn-txt"> ' + TM.t('versions') + '</span>', onclick: (e) => this.versionsMenu(e.currentTarget) }),
        TM.el('button', { class: 'btn sm danger', html: TM.icon('trash', 13), onclick: () => this.del() }),
        TM.el('span', { class: 'tb-spacer' }),
        TM.el('button', { class: 'btn primary sm', html: TM.icon('play', 13) + '<span class="btn-txt"> ' + TM.t('compile_run') + '</span>', onclick: () => this.run() }),
        TM.el('button', { class: 'btn ghost sm', html: TM.icon('flask', 13) + '<span class="btn-txt"> ' + TM.t('backtest_btn') + '</span>', onclick: () => this.backtest() })
      );
      this.gutter = TM.el('div', { class: 'ed-gutter' });
      this.hl = TM.el('pre', { class: 'ed-hl' });
      this.input = TM.el('textarea', { class: 'ed-input', spellcheck: 'false', 'data-i18n-ph': '' });
      this.cmp = TM.el('div', { class: 'cmp-pop', style: 'display:none' });
      const stack = TM.el('div', { class: 'ed-stack' }, this.hl, this.input, this.cmp);
      const main = TM.el('div', { class: 'ed-main' }, this.gutter, stack);
      this.errBox = TM.el('div', { class: 'ed-errors' });
      root.append(tb, main, this.errBox);
      TM.el('div', { class: 'hint', style: 'padding:6px 2px 0', text: TM.t('script_header_note') + ' — Ctrl+Enter: run · Ctrl+S: save' });

      this.input.addEventListener('input', () => { this.paint(); this.checkSoon(); });
      this.input.addEventListener('scroll', () => this.syncScroll());
      this.input.addEventListener('keydown', (e) => this.keydown(e));
      this.input.addEventListener('keyup', (e) => { if (e.key === 'Escape') this.cmp.style.display = 'none'; });
      this.errBox.addEventListener('click', (e) => {
        const er = e.target.closest('[data-ln]');
        if (er) this.gotoLine(+er.dataset.ln);
      });

      const saved = TM.store.get('scripts', []);
      if (saved.length) this.load(saved[0].id);
      else { this.cur = { id: null, name: TM.t('untitled'), code: EDITOR_DEFAULT }; this.paint(); this.refreshFiles(); }
    },

    /* ---------- scripts storage ---------- */
    list() { return TM.store.get('scripts', []); },
    setList(l) { TM.store.set('scripts', l); },
    newScript() {
      this.cur = { id: TM.uid(), name: 'Script ' + (this.list().length + 1), code: EDITOR_DEFAULT };
      this.setList(this.list().concat([{ id: this.cur.id, name: this.cur.name, code: this.cur.code, ts: Date.now() }]));
      this.paint(); this.refreshFiles(); this.input.focus();
    },
    load(id) {
      const s = this.list().find(x => x.id === id); if (!s) return;
      this.cur = { id: s.id, name: s.name, code: s.code };
      this.paint(); this.refreshFiles();
    },
    save() {
      if (!this.cur) return;
      const l = this.list();
      const s = l.find(x => x.id === this.cur.id);
      this.cur.code = this.input.value;
      if (s) { s.code = this.cur.code; s.ts = Date.now(); }
      else l.push({ id: this.cur.id, name: this.cur.name, code: this.cur.code, ts: Date.now() });
      this.setList(l);
      const vk = 'sver.' + this.cur.id;
      const vers = TM.store.get(vk, []);
      if (!vers.length || vers[vers.length - 1].code !== this.cur.code) vers.push({ ts: Date.now(), code: this.cur.code });
      TM.store.set(vk, vers.slice(-20));
      this.refreshFiles();
      TM.toast(TM.t('script_saved'), 'ok', 2200);
    },
    del() {
      if (!this.cur) return;
      const l = this.list().filter(x => x.id !== this.cur.id);
      this.setList(l); TM.store.del('sver.' + this.cur.id);
      this.cur = l.length ? { id: l[0].id, name: l[0].name, code: l[0].code } : { id: null, name: TM.t('untitled'), code: EDITOR_DEFAULT };
      this.paint(); this.refreshFiles();
      TM.toast(TM.t('script_deleted'), 'info', 2200);
    },
    templatesMenu(anchor) {
      TM.menu(TM.script.TEMPLATES.map(t => ({ label: t.name, icon: 'book', onClick: () => { this.input.value = t.code; this.cur = this.cur || { id: TM.uid(), name: t.name }; this.cur.name = t.name; this.paint(); this.checkSoon(); } })), anchor);
    },
    versionsMenu(anchor) {
      if (!this.cur || !this.cur.id) { TM.toast(TM.t('no_script_sel'), 'warn'); return; }
      const vers = TM.store.get('sver.' + this.cur.id, []).slice().reverse();
      if (!vers.length) { TM.toast(TM.t('no_scripts'), 'info'); return; }
      TM.menu(vers.slice(0, 12).map((v, i) => ({ label: TM.fmt.date(v.ts) + ' ' + TM.fmt.hm(v.ts), sub: v.code.split('\n').length + ' ln', onClick: () => { this.input.value = v.code; this.paint(); TM.toast(TM.t('ver_restored'), 'ok', 2000); } })), anchor);
    },
    refreshFiles() {
      this.files.innerHTML = '';
      this.list().forEach(s => {
        const c = TM.el('button', { class: 'ed-file' + (this.cur && this.cur.id === s.id ? ' active' : ''), text: s.name, onclick: () => this.load(s.id) });
        this.files.appendChild(c);
      });
    },

    /* ---------- editor mechanics ---------- */
    paint() {
      const code = this.input.value;
      this.hl.innerHTML = this.highlight(code) + '\n';
      const lines = code.split('\n').length;
      let g = '';
      const errLines = new Set((this._lastErrs || []).map(e => e.line));
      for (let i = 1; i <= Math.max(lines, 1); i++) g += '<div class="' + (errLines.has(i) ? 'err-ln' : '') + '">' + i + '</div>';
      this.gutter.innerHTML = g;
      this.syncScroll();
    },
    syncScroll() {
      this.hl.scrollTop = this.input.scrollTop; this.hl.scrollLeft = this.input.scrollLeft;
      this.gutter.scrollTop = this.input.scrollTop;
    },
    highlight(code) {
      const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const KW = new Set(['if', 'else', 'for', 'to', 'while', 'and', 'or', 'not', 'true', 'false', 'var', 'indicator', 'strategy', 'input', 'plot', 'plotshape', 'hline', 'alertcondition', 'strategy.entry', 'strategy.close']);
      const BUILTIN = TM.script.BUILTIN_NAMES || new Set();
      let out = '', i = 0;
      while (i < code.length) {
        const rest = code.slice(i);
        let m;
        if ((m = rest.match(/^\/\/.*/))) { out += '<span class="tk-cm">' + esc(m[0]) + '</span>'; i += m[0].length; continue; }
        if ((m = rest.match(/^("[^"]*"|'[^']*')/))) { out += '<span class="tk-str">' + esc(m[0]) + '</span>'; i += m[0].length; continue; }
        if ((m = rest.match(/^[0-9][0-9_.]*/))) { out += '<span class="tk-num">' + esc(m[0]) + '</span>'; i += m[0].length; continue; }
        if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_.]*/))) {
          const w = m[0];
          const cls = KW.has(w) ? 'tk-kw' : (BUILTIN.has ? (BUILTIN.has(w) ? 'tk-bi' : '') : (BUILTIN.includes && BUILTIN.includes(w) ? 'tk-bi' : ''));
          out += cls ? '<span class="' + cls + '">' + esc(w) + '</span>' : esc(w);
          i += w.length; continue;
        }
        if ((m = rest.match(/^[+\-*/%=<>!():\[\],]/))) { out += '<span class="tk-op">' + esc(m[0]) + '</span>'; i += m[0].length; continue; }
        out += esc(code[i]); i++;
      }
      return out;
    },
    keydown(e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = this.input.selectionStart, t = this.input.selectionEnd;
        this.input.value = this.input.value.slice(0, s) + '    ' + this.input.value.slice(t);
        this.input.selectionStart = this.input.selectionEnd = s + 4;
        this.paint(); return;
      }
      if (e.key === 'Enter') {
        const s = this.input.selectionStart;
        const line = this.input.value.slice(0, s).split('\n').pop();
        const ind = (line.match(/^ */) || [''])[0];
        const extra = /\b(if|else|for|while|=>)$/.test(line.trimEnd()) ? '    ' : '';
        e.preventDefault();
        this.input.value = this.input.value.slice(0, s) + '\n' + ind + extra + this.input.value.slice(this.input.selectionEnd);
        this.input.selectionStart = this.input.selectionEnd = s + 1 + ind.length + extra.length;
        this.paint(); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); this.run(); return; }
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); this.save(); return; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) setTimeout(() => this.complete(), 10);
      if (e.key === 'Escape') this.cmp.style.display = 'none';
    },
    complete() {
      const s = this.input.selectionStart;
      const before = this.input.value.slice(0, s);
      const m = before.match(/[A-Za-z_][A-Za-z0-9_.]*$/);
      if (!m || m[0].length < 2) { this.cmp.style.display = 'none'; return; }
      const w = m[0].toLowerCase();
      const names = (typeof TM.script.BUILTIN_NAMES !== 'undefined' && TM.script.BUILTIN_NAMES) || [];
      const KW = ['if', 'else', 'for', 'to', 'while', 'and', 'or', 'not', 'var', 'indicator', 'strategy', 'input', 'plot', 'plotshape', 'hline', 'alertcondition'];
      const cands = KW.concat(names).filter(n => n.toLowerCase().startsWith(w) && n !== m[0]).slice(0, 8);
      if (!cands.length) { this.cmp.style.display = 'none'; return; }
      const lines = before.split('\n');
      const col = lines[lines.length - 1].length, row = lines.length;
      const stack = this.cmp.parentElement;
      this.cmp.innerHTML = '';
      cands.forEach((c, i) => {
        const it = TM.el('div', { class: 'cmp-item' + (i === 0 ? ' sel' : ''), text: c }, TM.el('span', { class: 'd', text: KW.includes(c) ? 'keyword' : 'function' }));
        it.addEventListener('mousedown', (e) => { e.preventDefault(); this.applyCmp(c, m[0].length); });
        this.cmp.appendChild(it);
      });
      this.cmp.style.display = 'block';
      const x = TM.clamp(10 + col * 7.6, 4, stack.clientWidth - 210);
      const y = TM.clamp(8 + row * 19 - this.input.scrollTop + 20, 4, stack.clientHeight - 90);
      this.cmp.style.left = x + 'px'; this.cmp.style.top = y + 'px';
      this._cmpWordLen = m[0].length;
      this._cmpSel = 0;
    },
    applyCmp(word, back) {
      const s = this.input.selectionStart;
      this.input.value = this.input.value.slice(0, s - back) + word + this.input.value.slice(s);
      this.input.selectionStart = this.input.selectionEnd = s - back + word.length;
      this.cmp.style.display = 'none';
      this.paint(); this.input.focus();
    },
    gotoLine(ln) {
      const lines = this.input.value.split('\n');
      let pos = 0;
      for (let i = 0; i < Math.min(ln - 1, lines.length); i++) pos += lines[i].length + 1;
      this.input.focus(); this.input.selectionStart = this.input.selectionEnd = pos;
      this.input.scrollTop = Math.max(0, (ln - 5) * 19);
      this.syncScroll();
    },
    checkSoon() { clearTimeout(this._cmpTimer); this._cmpTimer = setTimeout(() => this.check(), 500); },
    check() {
      const { errs } = TM.script.compile(this.input.value);
      this._lastErrs = errs;
      if (errs.length) {
        this.errBox.innerHTML = errs.slice(0, 6).map(e => '<div class="er" data-ln="' + e.line + '">line ' + e.line + ': ' + TM.htmlSafe(e.msg) + '</div>').join('');
      } else {
        this.errBox.innerHTML = '<div class="ok">✓ ' + TM.t('compile_ok') + '</div>';
      }
      this.paint();
    },

    /* ---------- run on chart ---------- */
    run() {
      const panel = TM.charts && TM.charts.active();
      if (!panel || !panel.data.length) { TM.toast(TM.t('no_data'), 'warn'); return; }
      const code = this.input.value;
      const { ast, errs } = TM.script.compile(code);
      if (errs.length || !ast) {
        this._lastErrs = errs; this.errBox.innerHTML = errs.slice(0, 6).map(e => '<div class="er" data-ln="' + e.line + '">line ' + e.line + ': ' + TM.htmlSafe(e.msg) + '</div>').join('');
        TM.toast(TM.t('compile_err'), 'err'); return;
      }
      const { out, errors } = TM.script.run(ast, panel.data, { tfMin: panel.tfMin });
      if (errors.length) {
        this.errBox.innerHTML = errors.map(e => '<div class="er" data-ln="' + e.line + '">line ' + e.line + ': ' + TM.htmlSafe(e.msg) + '</div>').join('');
        TM.toast(TM.t('run_err') + ': ' + errors[0].msg, 'err'); return;
      }
      out.logs.forEach(l => TM.log('[script] ' + l, 'script'));
      this.errBox.innerHTML = '<div class="ok">✓ ' + TM.t('compile_ok') + ' — ' + out.plots.length + ' plots · ' + out.shapes.length + ' shapes</div>';
      /* inject as chart overlay/pane */
      if (!this.cur) this.cur = { id: TM.uid(), name: out.header.title };
      this._attach(panel, ast, out);
      TM.toast((out.header.kind === 'strategy' ? 'Strategy' : 'Indicator') + ' "' + out.header.title + '" → chart', 'ok', 2400);
    },
    _attach(panel, ast, out) {
      const sid = this.cur.id || 'anon';
      const prev = panel.indicators.findIndex(x => x.type === 'script' && x.scriptId === sid);
      if (prev >= 0) { panel.indicators.splice(prev, 1); }
      const inst = {
        id: TM.uid(), type: 'script', scriptId: sid, pane: out.header.overlay ? 'main' : 'sub',
        visible: true, inputs: {}, colors: ['#3b82f6'], title: out.header.title, _ast: ast
      };
      panel.indicators.push(inst);
      panel._indCache.set(inst.id, { lines: out.plots.map(p => ({ title: p.title, color: p.color, data: p.data, width: p.width, offset: p.offset })), shapes: out.shapes, hlines: out.hlines, zeroLine: !out.header.overlay });
      panel._scriptConds = out.alerts.map(a => ({ title: a.title, last: a.last }));
      panel.recomputeAll();
      panel.invalidate();
    },
    backtest() {
      const panel = TM.charts && TM.charts.active();
      if (!panel || !panel.data.length) { TM.toast(TM.t('no_data'), 'warn'); return; }
      const { ast, errs } = TM.script.compile(this.input.value);
      if (errs.length || !ast) { TM.toast(TM.t('compile_err') + ': ' + errs[0].msg, 'err'); return; }
      const { out, errors } = TM.script.run(ast, panel.data, { tfMin: panel.tfMin });
      if (errors.length) { TM.toast(TM.t('run_err') + ': ' + errors[0].msg, 'err'); return; }
      if (out.header.kind !== 'strategy' || !out.cmds.length) {
        TM.toast('Not a strategy script (use strategy(...) + strategy.entry / strategy.close).', 'warn', 5000);
        return;
      }
      const res = TM.bt.run(panel.data, { kind: 'script', cmds: out.cmds, title: out.header.title }, TM.bt.optsFromUI());
      TM.ui.tester.showResult(res);
      TM.ui.tabs.bottom('tester');
      TM.log('[backtest] ' + out.header.title + ': ' + res.metrics.total + ' trades, net ' + TM.fmt.num(res.metrics.netPct, 2) + '%');
    }
  };
})();
