/* ============================================================
   TRADEMASTER PRO — script.js (TradeScript engine)
   Independent sandboxed scripting language (NOT Pine Script).
   Columnar series semantics, indentation blocks, whitelist
   builtins, op/time budgets. NO eval / NO host access.
   ============================================================ */
TM.script = (() => {
  const KW = new Set(['if', 'else', 'for', 'to', 'while', 'and', 'or', 'not', 'true', 'false', 'var']);
  class TSErr extends Error {
    constructor(msg, line) { super(msg); this.line = line; }
  }
  /* bare style constants accepted by plotshape() */
  const STYLE_CONSTS = new Set(['triangleup', 'triangledown', 'circle', 'cross', 'labelup', 'labeldown', 'xcross']);

  /* ---------------- LEXER ---------------- */
  function lex(src) {
    const toks = [];
    let i = 0, line = 1;
    const lines = src.replace(/\r/g, '').split('\n');
    const stack = [0];
    for (let li = 0; li < lines.length; li++) {
      let raw = lines[li];
      line = li + 1;
      /* comments */
      const ci = raw.search(/(^|[^:"'])\/\//);
      if (ci >= 0) {
        let q = null, cut = -1;
        for (let j = 0; j < raw.length - 1; j++) {
          const ch = raw[j];
          if (q) { if (ch === q) q = null; continue; }
          if (ch === '"' || ch === "'") q = ch;
          if (ch === '/' && raw[j + 1] === '/') { cut = j; break; }
        }
        raw = cut >= 0 ? raw.slice(0, cut) : raw.slice(0, ci >= 0 ? ci : raw.length);
      }
      const indent = raw.match(/^ */)[0].length;
      if (raw.trim() === '') continue;
      const cur = stack[stack.length - 1];
      if (indent > cur) { stack.push(indent); toks.push({ t: 'indent', line }); }
      else while (indent < stack[stack.length - 1]) { stack.pop(); toks.push({ t: 'dedent', line }); }
      let j = indent;
      const push = (t, v, col) => toks.push({ t, v, line, col: col == null ? j : col });
      while (j < raw.length) {
        const c = raw[j];
        if (c === ' ' || c === '\t') { j++; continue; }
        if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(raw[j + 1] || ''))) {
          let k = j;
          while (k < raw.length && /[0-9._eE]/.test(raw[k])) {
            if ((raw[k] === 'e' || raw[k] === 'E') && !/[0-9+\-]/.test(raw[k + 1] || '')) break;
            k++;
          }
          push('num', parseFloat(raw.slice(j, k).replace(/_/g, '')), j); j = k; continue;
        }
        if (c === '"' || c === "'") {
          let k = j + 1, s = '';
          while (k < raw.length && raw[k] !== c) { s += raw[k]; k++; }
          if (k >= raw.length) throw new TSErr('Unterminated string', line);
          push('str', s, j); j = k + 1; continue;
        }
        if (/[A-Za-z_]/.test(c)) {
          let k = j;
          while (k < raw.length && /[A-Za-z0-9_.]/.test(raw[k])) k++;
          const w = raw.slice(j, k);
          push(KW.has(w) ? 'kw' : (w.startsWith('strategy.') ? 'id' : 'id'), w, j);
          j = k; continue;
        }
        const three = raw.slice(j, j + 2);
        if (three === '==' || three === '!=' || three === '<=' || three === '>=' || three === '=>' || three === '&&' || three === '||' || three === ':=') { push('op', three, j); j += 2; continue; }
        if ('+-*/%<>=()[]{},!?:'.includes(c)) { push('op', c, j); j++; continue; }
        throw new TSErr('Unexpected character "' + c + '"', line);
      }
      toks.push({ t: 'nl', line });
    }
    while (stack.length > 1) { stack.pop(); toks.push({ t: 'dedent', line }); }
    toks.push({ t: 'eof', line });
    return toks;
  }

  /* ---------------- PARSER ---------------- */
  function parse(toks) {
    let p = 0;
    const errs = [];
    const peek = () => toks[p];
    const next = () => toks[p++];
    const at = (t, v) => peek().t === t && (v == null || peek().v === v);
    const eat = (t, v) => { if (at(t, v)) { return next(); } errs.push({ line: peek().line, msg: 'Expected ' + (v || t) + ' but found "' + (peek().v != null ? peek().v : peek().t) + '"' }); return null; };
    const skipNl = () => { while (at('nl')) next(); };

    function parseBlock() {
      const stmts = [];
      if (!at('indent')) { errs.push({ line: peek().line, msg: 'Expected an indented block' }); return stmts; }
      next();
      while (!at('dedent') && !at('eof')) {
        const s = parseStmt();
        if (s) stmts.push(s);
        while (at('nl')) next();
      }
      if (at('dedent')) next();
      return stmts;
    }

    function parseStmt() {
      const ln = peek().line;
      if (at('kw', 'if')) {
        next();
        const cond = parseExpr();
        const body = parseBlock();
        let els = null;
        skipNl();
        if (at('kw', 'else')) { next(); skipNl(); els = parseBlock(); }
        return { k: 'if', cond, body, els, line: ln };
      }
      if (at('kw', 'for')) {
        next();
        const id = eat('id');
        eat('op', '=');
        const from = parseExpr();
        eat('kw', 'to');
        const to = parseExpr();
        let by = null;
        if (at('kw', 'by')) { next(); by = parseExpr(); }
        const body = parseBlock();
        return { k: 'for', id, from, to, by, body, line: ln };
      }
      if (at('kw', 'while')) {
        next();
        const cond = parseExpr();
        const body = parseBlock();
        return { k: 'while', cond, body, line: ln };
      }
      /* function definition: name(a, b) => expr */
      if (at('id') && toks[p + 1] && toks[p + 1].t === 'op' && toks[p + 1].v === '(') {
        let q = p + 2, depth = 1;
        while (q < toks.length && depth > 0) { if (toks[q].t === 'op' && toks[q].v === '(') depth++; if (toks[q].t === 'op' && toks[q].v === ')') depth--; q++; }
        if (depth === 0 && toks[q] && toks[q].t === 'op' && toks[q].v === '=>') {
          const name = next().v;
          next(); /* ( */
          const params = [];
          while (!at('op', ')')) {
            if (at('id')) params.push(next().v); else eat('id');
            if (at('op', ',')) next();
          }
          eat('op', ')');
          eat('op', '=>');
          const expr = parseExpr();
          return { k: 'fndef', name, params, expr, line: ln };
        }
      }
      if (at('kw', 'var')) {
        next();
        const id = eat('id');
        eat('op', '=');
        return { k: 'var', id, expr: parseExpr(), line: ln };
      }
      if (at('id')) {
        const save = p;
        const id = next().v;
        if (at('op', '=') || at('op', ':=')) {
          const op = next().v;
          return { k: 'assign', id, op, expr: parseExpr(), line: ln };
        }
        p = save;
      }
      const expr = parseExpr();
      return { k: 'expr', expr, line: ln };
    }

    function parseExpr() { return parseOr(); }
    function parseOr() {
      let l = parseAnd();
      while (at('kw', 'or') || at('op', 'or') || at('op', '||')) { next(); l = { k: 'or', l, r: parseAnd() }; }
      return l;
    }
    function parseAnd() {
      let l = parseNot();
      while (at('kw', 'and') || at('op', 'and') || at('op', '&&')) { next(); l = { k: 'and', l, r: parseNot() }; }
      return l;
    }
    function parseNot() {
      if (at('op', '!') || at('kw', 'not')) { next(); return { k: 'not', e: parseNot() }; }
      return parseCmp();
    }
    function parseCmp() {
      let l = parseAdd();
      while (at('op', '==') || at('op', '!=') || at('op', '<') || at('op', '<=') || at('op', '>') || at('op', '>=')) {
        const op = next().v;
        l = { k: 'cmp', op, l, r: parseAdd() };
      }
      return l;
    }
    function parseAdd() {
      let l = parseMul();
      while (at('op', '+') || at('op', '-')) { const op = next().v; l = { k: 'bin', op, l, r: parseMul() }; }
      return l;
    }
    function parseMul() {
      let l = parseUnary();
      while (at('op', '*') || at('op', '/') || at('op', '%')) { const op = next().v; l = { k: 'bin', op, l, r: parseUnary() }; }
      return l;
    }
    function parseUnary() {
      if (at('op', '-')) { next(); return { k: 'neg', e: parseUnary() }; }
      if (at('op', '+')) { next(); return parseUnary(); }
      return parsePostfix();
    }
    function parsePostfix() {
      let e = parsePrimary();
      for (;;) {
        if (at('op', '[')) {
          next();
          const idx = parseExpr();
          eat('op', ']');
          e = { k: 'hist', e, idx, line: peek().line };
        } else if (at('op', '(') && (e.k === 'id' || e.k === 'member')) {
          next();
          const args = [];
          while (!at('op', ')')) {
            if (at('id') && toks[p + 1] && toks[p + 1].v === '=') {
              const name = next().v; next();
              args.push({ name, expr: parseExpr() });
            } else args.push({ expr: parseExpr() });
            if (at('op', ',')) next();
          }
          eat('op', ')');
          e = { k: 'call', callee: e, args, line: peek().line };
        } else break;
      }
      return e;
    }
    function parsePrimary() {
      const tk = peek();
      if (tk.t === 'num') { next(); return { k: 'num', v: tk.v }; }
      if (tk.t === 'str') { next(); return { k: 'str', v: tk.v }; }
      if (tk.t === 'kw' && (tk.v === 'true' || tk.v === 'false')) { next(); return { k: 'bool', v: tk.v === 'true' }; }
      if (tk.t === 'op' && tk.v === '(') { next(); const e = parseExpr(); eat('op', ')'); return e; }
      if (tk.t === 'id') { next(); return { k: 'id', name: tk.v, line: tk.line }; }
      errs.push({ line: tk.line, msg: 'Unexpected "' + (tk.v != null ? tk.v : tk.t) + '" in expression' });
      next();
      return { k: 'num', v: 0 };
    }

    const prog = [];
    skipNl();
    while (!at('eof')) {
      const s = parseStmt();
      if (s) prog.push(s);
      if (peek().t !== 'nl' && peek().t !== 'eof' && peek().t !== 'dedent') {
        errs.push({ line: peek().line, msg: 'Unexpected "' + (peek().v != null ? peek().v : peek().t) + '"' });
        while (!at('nl') && !at('eof')) next();
      }
      while (at('nl')) next();
    }
    return { prog, errs };
  }

  /* ---------------- INTERPRETER ---------------- */
  const COLOR_MAP = {
    green: '#26a69a', red: '#ef5350', blue: '#3b82f6', orange: '#f5a623', purple: '#a78bfa',
    cyan: '#22d3ee', yellow: '#fdd835', white: '#d7dfe9', gray: '#8d9aad', teal: '#26a69a'
  };
  class Series {
    constructor(a) { this.a = a; }
    get len() { return this.a.length; }
    at(i) { return i >= 0 && i < this.a.length ? this.a[i] : null; }
    static from(v, n) { if (v instanceof Series) return v; return new Series(new Array(n).fill(typeof v === 'boolean' ? (v ? 1 : 0) : v)); }
    static const(v, n) { return new Series(new Array(n).fill(typeof v === 'boolean' ? (v ? 1 : 0) : v)); }
  }
  const isSer = (v) => v instanceof Series;
  const truthy = (v) => v == null ? false : (typeof v === 'number' ? v !== 0 : !!v);

  function zipN(a, b) {
    const A = isSer(a) ? a.a : null, B = isSer(b) ? b.a : null;
    const n = Math.max(A ? A.length : 0, B ? B.length : 0);
    return { A, B, n };
  }
  function bin(op, a, b) {
    const { A, B, n } = zipN(a, b);
    if (!A && !B) return binScalar(op, a, b);
    const out = new Array(n);
    const av = isSer(a) ? null : a, bv = isSer(b) ? null : b;
    for (let i = 0; i < n; i++) {
      const x = A ? A[i] : av, y = B ? B[i] : bv;
      out[i] = (x == null || y == null) ? null : binScalar(op, x, y);
    }
    return new Series(out);
  }
  function binScalar(op, x, y) {
    switch (op) {
      case '+': return x + y;
      case '-': return x - y;
      case '*': return x * y;
      case '/': return y === 0 ? null : x / y;
      case '%': return y === 0 ? null : x % y;
      case '==': return x === y ? 1 : 0;
      case '!=': return x !== y ? 1 : 0;
      case '<': return x < y ? 1 : 0;
      case '<=': return x <= y ? 1 : 0;
      case '>': return x > y ? 1 : 0;
      case '>=': return x >= y ? 1 : 0;
      case 'and': return (truthy(x) && truthy(y)) ? 1 : 0;
      case 'or': return (truthy(x) || truthy(y)) ? 1 : 0;
      default: throw new TSErr('Unknown operator ' + op, 0);
    }
  }

  function run(ast, candles, opts) {
    opts = opts || {};
    const N = candles.length;
    const rt = { ops: 0, t0: Date.now(), depth: 0, loops: 0 };
    const errors = [];
    const out = { header: { kind: 'indicator', title: 'Script', overlay: false }, inputs: {}, plots: [], shapes: [], hlines: [], alerts: [], cmds: [], logs: [] };

    const tick = (n) => {
      rt.ops += n || 1;
      if (rt.ops > 5e6) throw new TSErr('Execution budget exceeded (safety limit)', 0);
      if ((rt.ops & 2047) === 0 && Date.now() - rt.t0 > 1600) throw new TSErr('Execution timeout (safety limit)', 0);
    };
    const pre = TM.ind.math;
    const closes = candles.map(k => k.c);
    const opens = candles.map(k => k.o);
    const highs = candles.map(k => k.h);
    const lows = candles.map(k => k.l);
    const vols = candles.map(k => k.v);
    const srcOf = (sel) => sel === 'open' ? opens : sel === 'high' ? highs : sel === 'low' ? lows :
      sel === 'hl2' ? candles.map(k => (k.h + k.l) / 2) :
      sel === 'hlc3' ? candles.map(k => (k.h + k.l + k.c) / 3) :
      sel === 'ohlc4' ? candles.map(k => (k.o + k.h + k.l + k.c) / 4) : closes;

    const toSrc = (v) => {
      if (isSer(v)) return v;
      if (typeof v === 'string' && ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'].includes(v)) return new Series(srcOf(v));
      return Series.const(v == null ? 0 : v, N);
    };

    const glob = new Map();
    glob.set('close', new Series(closes));
    glob.set('open', new Series(opens));
    glob.set('high', new Series(highs));
    glob.set('low', new Series(lows));
    glob.set('volume', new Series(vols));
    glob.set('hl2', new Series(candles.map(k => (k.h + k.l) / 2)));
    glob.set('hlc3', new Series(candles.map(k => (k.h + k.l + k.c) / 3)));
    glob.set('bar_index', new Series(candles.map((_, i) => i)));
    glob.set('na', Series.const(null, N));

    /* header */
    function hdr(kind, args) {
      const a0 = args[0] && args[0].expr;
      out.header.kind = kind;
      out.header.title = typeof evalE(a0) === 'string' ? evalE(a0) : 'Script';
      for (const a of args.slice(1)) {
        if (a.name === 'overlay') out.header.overlay = truthy(evalE(a.expr));
        if (a.name === 'initial_capital') out.header.capital = +evalE(a.expr) || 10000;
        if (a.name === 'commission') out.header.commission = +evalE(a.expr) || 0.05;
      }
      return 0;
    }
    function arrArg(a) { return a && a.expr; }

    const mapMath = (v, f) => isSer(v) ? new Series(v.a.map(x => x == null ? null : f(x))) : f(v);
    const foldMath = (vals, f) => {
      if (!vals.some(isSer)) return f(...vals);
      const ss = vals.map(toSrc);
      return new Series(Array.from({ length: N }, (_, i) => { const xs = ss.map(q => q.a[i]); return xs.some(x => x == null) ? null : f(...xs); }));
    };
    const BUILTINS = {
      indicator: (args) => hdr('indicator', args),
      strategy: (args) => hdr('strategy', args),
      input: (args) => {
        let title = 'Input', defval = 0, min = null, max = null;
        for (const a of args) {
          const v = evalE(a.expr);
          if (!a.name && typeof v === 'string') title = v;
          if (a.name === 'title') title = v;
          if (a.name === 'defval') defval = v;
          if (a.name === 'min') min = v;
          if (a.name === 'max') max = v;
        }
        out.inputs[title] = { defval, min, max };
        return defval;
      },
      plot: (args) => {
        tick();
        const v = evalE(arrArg(args[0]));
        let title = null, color = '#3b82f6', width = 1.5, offset = 0;
        for (const a of args.slice(1)) {
          const ev = evalE(a.expr);
          if (a.name === 'title') title = String(ev);
          if (a.name === 'color') color = COLOR_MAP[String(ev)] || (typeof ev === 'string' && ev.startsWith('#') ? ev : '#3b82f6');
          if (a.name === 'linewidth') width = +ev || 1.5;
          if (a.name === 'offset') offset = +ev || 0;
        }
        const s = toSrc(v);
        out.plots.push({ title: title || (s._title || 'plot'), color, data: s.a.slice(), width, offset });
        return 0;
      },
      plotshape: (args) => {
        tick();
        const v = evalE(arrArg(args[0]));
        let text = '', style = 'triangleup', color = '#26a69a';
        for (const a of args.slice(1)) {
          const ev = evalE(a.expr);
          if (!a.name && typeof ev === 'string') text = ev;
          if (a.name === 'text') text = String(ev);
          if (a.name === 'style') style = String(ev);
          if (a.name === 'color') color = COLOR_MAP[String(ev)] || (typeof ev === 'string' && ev.startsWith('#') ? ev : '#26a69a');
        }
        const s = toSrc(v);
        out.shapes.push({ data: s.a.slice(), text, style, color });
        return 0;
      },
      hline: (args) => { out.hlines.push({ price: +evalE(arrArg(args[0])) || 0 }); return 0; },
      alertcondition: (args) => {
        const cond = evalE(arrArg(args[0]));
        const s = toSrc(cond);
        let title = 'Alert', msg = '';
        for (const a of args.slice(1)) {
          const ev = evalE(a.expr);
          if (a.name === 'title' || (!a.name && !title)) title = String(ev);
          if (a.name === 'message') msg = String(ev);
        }
        out.alerts.push({ title, msg, last: truthy(s.a[s.a.length - 1]) });
        return 0;
      },
      print: (args) => { const v = evalE(arrArg(args[0])); out.logs.push(isSer(v) ? ('series[' + v.len + '] last=' + fmtV(v.a[v.a.length - 1])) : fmtV(v)); return 0; },
      /* math */
      /* math: every function works on numbers and on whole series (element-wise, na stays na) */
      abs: (a) => mapMath(evalE(a[0].expr), Math.abs), sqrt: (a) => mapMath(evalE(a[0].expr), Math.sqrt),
      floor: (a) => mapMath(evalE(a[0].expr), Math.floor), ceil: (a) => mapMath(evalE(a[0].expr), Math.ceil),
      round: (a) => mapMath(evalE(a[0].expr), Math.round), log: (a) => mapMath(evalE(a[0].expr), Math.log), exp: (a) => mapMath(evalE(a[0].expr), Math.exp),
      min: (a) => foldMath(a.map(x => evalE(x.expr)), Math.min), max: (a) => foldMath(a.map(x => evalE(x.expr)), Math.max),
      pow: (a) => { const x = evalE(a[0].expr), y = evalE(a[1].expr); return (isSer(x) || isSer(y)) ? foldMath([x, y], Math.pow) : Math.pow(x, y); },
      nz: (a) => {
        const v = evalE(a[0].expr), z = a[1] ? evalE(a[1].expr) : 0;
        if (!isSer(v)) return v == null ? z : v;
        return new Series(v.a.map(x => x == null ? z : x));
      },
      color: (a) => COLOR_MAP[String(evalE(a[0].expr))] || '#3b82f6',
      /* series funcs */
      sma: (a) => new Series(pre.sma(toSrc(evalE(a[0].expr)).a, Math.round(+evalE(a[1].expr)))),
      ema: (a) => new Series(pre.ema(toSrc(evalE(a[0].expr)).a, Math.round(+evalE(a[1].expr)))),
      wma: (a) => new Series(pre.wma(toSrc(evalE(a[0].expr)).a, Math.round(+evalE(a[1].expr)))),
      rsi: (a) => new Series(pre.rsi(toSrc(evalE(a[0].expr)).a, Math.round(+evalE(a[1].expr)))),
      stdev: (a) => new Series(pre.stdev(toSrc(evalE(a[0].expr)).a, Math.round(+evalE(a[1].expr)))),
      highest: (a) => new Series(pre.highest(toSrc(evalE(a[0].expr)).a, Math.round(+evalE(a[1].expr)))),
      lowest: (a) => new Series(pre.lowest(toSrc(evalE(a[0].expr)).a, Math.round(+evalE(a[1].expr)))),
      change: (a) => { const s = toSrc(evalE(a[0].expr)).a; return new Series(s.map((v, i) => i ? (v != null && s[i - 1] != null ? v - s[i - 1] : null) : null)); },
      roc: (a) => { const s = toSrc(evalE(a[0].expr)).a, n = +evalE(a[1].expr); return new Series(s.map((v, i) => i >= n && s[i - n] ? (v / s[i - n] - 1) * 100 : null)); },
      mom: (a) => { const s = toSrc(evalE(a[0].expr)).a, n = +evalE(a[1].expr); return new Series(s.map((v, i) => i >= n ? v - s[i - n] : null)); },
      crossover: (a) => { const A = toSrc(evalE(a[0].expr)).a, B = toSrc(evalE(a[1].expr)).a; return new Series(A.map((v, i) => i && v != null && B[i] != null && B[i - 1] != null && A[i - 1] != null && (v > B[i] && A[i - 1] <= B[i - 1]) ? 1 : 0)); },
      crossunder: (a) => { const A = toSrc(evalE(a[0].expr)).a, B = toSrc(evalE(a[1].expr)).a; return new Series(A.map((v, i) => i && v != null && B[i] != null && B[i - 1] != null && A[i - 1] != null && (v < B[i] && A[i - 1] >= B[i - 1]) ? 1 : 0)); },
      atr: (a) => new Series(pre.atr(candles, Math.round(+evalE(a[0].expr)))),
      vwap: () => new Series(pre.vwap(candles, opts.tfMin || 15)),
      obv: () => new Series(pre.obv(candles)),
      mfi: (a) => new Series(pre.mfi(candles, Math.round(+evalE(a[0].expr)))),
      stoch_k: (a) => new Series(pre.stoch(candles, Math.round(+evalE(a[0].expr)), 1, 3).k),
      stoch_d: (a) => new Series(pre.stoch(candles, Math.round(+evalE(a[0].expr)), 1, 3).d),
      macd_line: () => new Series(pre.macd(closes, 12, 26, 9).line),
      macd_signal: () => new Series(pre.macd(closes, 12, 26, 9).signal),
      macd_hist: () => new Series(pre.macd(closes, 12, 26, 9).hist),
      adx: () => new Series(pre.adx(candles, 14).adx),
      /* strategy commands */
      'strategy.entry': (args) => {
        const id = String(evalE(arrArg(args[0])));
        let dir = 'long', when = null, qty = 1, sl = null, tp = null;
        for (const a of args.slice(1)) {
          const ev = evalE(a.expr);
          if (!a.name && (ev === 'long' || ev === 'short')) dir = ev;
          if (a.name === 'dir') dir = String(ev);
          if (a.name === 'when') when = toSrc(ev);
          if (a.name === 'qty') qty = +ev || 1;
          if (a.name === 'sl') sl = isSer(ev) ? ev : Series.const(+ev || null, N);
          if (a.name === 'tp') tp = isSer(ev) ? ev : Series.const(+ev || null, N);
        }
        if (when) for (let i = 0; i < N; i++) if (truthy(when.a[i])) out.cmds.push({ i, action: 'entry', id, dir, qty, sl: sl ? sl.a[i] : null, tp: tp ? tp.a[i] : null });
        return 0;
      },
      'strategy.close': (args) => {
        const id = String(evalE(arrArg(args[0])));
        let when = null;
        for (const a of args.slice(1)) if (a.name === 'when') when = toSrc(evalE(a.expr));
        if (when) for (let i = 0; i < N; i++) if (truthy(when.a[i])) out.cmds.push({ i, action: 'close', id });
        return 0;
      }
    };
    /* pivots: pivothigh(left, right) on high / pivotlow(left, right) on low, or pivothigh(src, left, right).
       The value appears on the bar where the pivot is CONFIRMED (right bars later), exactly like TradingView.
       Ties: equal values on the left disqualify the bar, equal values on the right do not (first of equals wins). */
    const pivotOf = (args, isHigh) => {
      let src, L, R;
      if (args.length >= 3) { src = toSrc(evalE(args[0].expr)).a; L = Math.round(+evalE(args[1].expr)); R = Math.round(+evalE(args[2].expr)); }
      else { src = isHigh ? highs : lows; L = Math.round(+evalE(args[0].expr)); R = Math.round(+evalE(args[1].expr)); }
      if (!(L >= 1 && R >= 1)) throw new TSErr('pivot lookback must be >= 1', 0);
      const o = new Array(N).fill(null);
      for (let j = L; j + R < N; j++) {
        tick();
        const v = src[j]; if (v == null) continue;
        let ok = true;
        for (let k = 1; k <= L && ok; k++) { const w = src[j - k]; if (w == null || (isHigh ? w >= v : w <= v)) ok = false; }
        for (let k = 1; k <= R && ok; k++) { const w = src[j + k]; if (w == null || (isHigh ? w > v : w < v)) ok = false; }
        if (ok) o[j + R] = v;
      }
      return new Series(o);
    };
    BUILTINS.pivothigh = (args) => pivotOf(args, true);
    BUILTINS.pivotlow = (args) => pivotOf(args, false);
    /* valuewhen(cond, src, n): value of src on the n-th most recent bar (0 = latest, including this bar) where cond was true */
    BUILTINS.valuewhen = (args) => {
      const c = toSrc(evalE(args[0].expr)).a, s = toSrc(evalE(args[1].expr)).a, occ = args[2] ? Math.max(0, Math.round(+evalE(args[2].expr))) : 0;
      const hits = [], o = new Array(N).fill(null);
      for (let i = 0; i < N; i++) { tick(); if (truthy(c[i])) hits.push(i); o[i] = hits.length > occ ? s[hits[hits.length - 1 - occ]] : null; }
      return new Series(o);
    };
    /* barssince(cond): bars since cond was last true (0 on that bar), na before the first time */
    BUILTINS.barssince = (args) => {
      const c = toSrc(evalE(args[0].expr)).a, o = new Array(N).fill(null);
      let last = -1;
      for (let i = 0; i < N; i++) { tick(); if (truthy(c[i])) last = i; o[i] = last >= 0 ? i - last : null; }
      return new Series(o);
    };
    BUILTINS.iif = (args) => {
      const c = evalE(args[0].expr), A = evalE(args[1].expr), B = evalE(args[2].expr);
      if (!isSer(c)) return truthy(c) ? A : B;
      const sa = toSrc(A), sb = toSrc(B);
      return new Series(c.a.map((v, i) => truthy(v) ? sa.a[i] : sb.a[i]));
    };
    function fmtV(v) { return typeof v === 'number' ? (Math.abs(v) > 1e6 ? v.toExponential(3) : +v.toFixed(6)).toString() : String(v); }

    function evalE(e, env) {
      tick();
      switch (e.k) {
        case 'num': return e.v;
        case 'str': return e.v;
        case 'bool': return e.v ? 1 : 0;
        case 'id': {
          if (env && env.has(e.name)) return env.get(e.name);
          if (glob.has(e.name)) return glob.get(e.name);
          if (STYLE_CONSTS.has(e.name)) return e.name;
          if (BUILTINS[e.name]) return { __fn: e.name };
          if (BUILTINS['strategy.' + e.name]) return { __fn: 'strategy.' + e.name };
          throw new TSErr('Unknown identifier "' + e.name + '"', e.line || 0);
        }
        case 'and': case 'or': {
          const l = evalE(e.l, env), r = evalE(e.r, env);
          return bin(e.k, l, r);
        }
        case 'not': { const v = evalE(e.e, env); if (isSer(v)) return new Series(v.a.map(x => truthy(x) ? 0 : 1)); return truthy(v) ? 0 : 1; }
        case 'cmp': return bin(e.op, evalE(e.l, env), evalE(e.r, env));
        case 'bin': return bin(e.op, evalE(e.l, env), evalE(e.r, env));
        case 'neg': { const v = evalE(e.e, env); return isSer(v) ? new Series(v.a.map(x => x == null ? null : -x)) : -v; }
        case 'hist': {
          const v = evalE(e.e, env);
          const k = evalE(e.idx, env);
          if (!isSer(v)) return v;
          const kk = Math.round(+k);
          if (kk < 0) throw new TSErr('History offset must be >= 0 (e.g. close[1])', e.line);
          if (kk > v.len) return Series.const(null, v.len);
          return new Series(new Array(kk).fill(null).concat(v.a.slice(0, v.len - kk)));   /* x[k] = the value k bars ago */
        }
        case 'call': {
          const name = e.callee.k === 'id' ? e.callee.name : null;
          if (env && env.has(name) && env.get(name) && env.get(name).__user) {
            const f = env.get(name);
            if (f.params.length !== e.args.length) throw new TSErr('Function "' + name + '" expects ' + f.params.length + ' args', e.line);
            const sc = new Map();
            f.params.forEach((pn, i) => sc.set(pn, evalE(e.args[i].expr, env)));
            return evalE(f.expr, sc);
          }
          const fn = name && (BUILTINS[name] || BUILTINS['strategy.' + name]);
          if (!fn) throw new TSErr('Unknown function "' + name + '"', e.line);
          return fn(e.args, env);
        }
        default: throw new TSErr('Cannot evaluate node ' + e.k, 0);
      }
    }

    function scalarOf(v, ctxLine) {
      if (isSer(v)) {
        const last = v.a[v.a.length - 1];
        if (last == null) throw new TSErr('Series has no last value for scalar context; use iif() for element-wise logic', ctxLine);
        return last;
      }
      return v;
    }

    function exec(stmts, env) {
      rt.depth++;
      if (rt.depth > 40) throw new TSErr('Nesting too deep', 0);
      try {
        for (const st of stmts) {
          tick();
          switch (st.k) {
            case 'var': case 'assign': {
              const v = evalE(st.expr, env);
              if (st.k === 'var') { if (!env.has(st.id)) env.set(st.id, v); }
              else if (st.op === ':=' || !env.has(st.id)) env.set(st.id, v);
              else env.set(st.id, v);
              break;
            }
            case 'fndef': env.set(st.name, { __user: true, params: st.params, expr: st.expr }); break;
            case 'expr': evalE(st.expr, env); break;
            case 'if': {
              const c = truthy(scalarOf(evalE(st.cond, env), st.line));
              if (c) exec(st.body, env); else if (st.els) exec(st.els, env);
              break;
            }
            case 'for': {
              const a = scalarOf(evalE(st.from, env), st.line), b = scalarOf(evalE(st.to, env), st.line);
              const by = st.by ? scalarOf(evalE(st.by, env), st.line) : null;
              const step = by ? Math.sign(+by) * Math.abs(+by) : (+b >= +a ? 1 : -1);
              for (let v = +a; step > 0 ? v <= +b : v >= +b; v += step) {
                if (++rt.loops > 20000) throw new TSErr('Loop limit exceeded (safety)', st.line);
                env.set(st.id, v);
                exec(st.body, env);
              }
              break;
            }
            case 'while': {
              let guard = 0;
              while (truthy(scalarOf(evalE(st.cond, env), st.line))) {
                if (++guard > 20000 || ++rt.loops > 20000) throw new TSErr('Loop limit exceeded (safety)', st.line);
                exec(st.body, env);
              }
              break;
            }
          }
        }
      } finally { rt.depth--; }
    }

    /* run */
    try {
      const env = glob;
      exec(ast.prog, env);
      /* plot shape styles → locations */
      out.shapes.forEach(s => { s.location = (s.style === 'triangledown' || s.style === 'labeldown' || s.style === 'cross') ? 'above' : 'below'; s.style = s.style === 'circle' ? 'circle' : s.style; });
      /* trim plots to data length & sanitize */
      out.plots.forEach(pl => { if (pl.data.length !== N) pl.data = pl.data.slice(0, N); });
      out.shapes.forEach(sh => { if (sh.data.length !== N) sh.data = sh.data.slice(0, N); });
    } catch (e) {
      if (e instanceof TSErr) errors.push({ line: e.line || 0, msg: e.message });
      else { errors.push({ line: 0, msg: 'Runtime: ' + e.message }); TM.log('TradeScript runtime: ' + e.message, 'error'); }
    }
    return { out, errors };
  }

  function compile(code) {
    try {
      const toks = lex(code);
      const ast = parse(toks);
      return { ast, errs: ast.errs };
    } catch (e) {
      return { ast: null, errs: [{ line: e.line || 1, msg: e.message }] };
    }
  }

  /* ---------------- templates ---------------- */
  const TEMPLATES = [
    { name: 'EMA Cross (indicator)', code:
`// TradeScript — EMA cross indicator
indicator("My First Indicator", overlay=true)

fast = ema(close, 21)
slow = ema(close, 50)

buySignal = crossover(fast, slow)
sellSignal = crossunder(fast, slow)

plot(fast, color="orange", title="Fast EMA 21")
plot(slow, color="blue", title="Slow EMA 50")
plotshape(buySignal, "BUY", style=triangleup, color="green")
plotshape(sellSignal, "SELL", style=triangledown, color="red")
alertcondition(buySignal, title="EMA cross up", message="Fast EMA crossed above slow EMA")
` },
    { name: 'RSI bands (indicator)', code:
`// TradeScript — RSI with thresholds in a sub-pane
indicator("RSI Bands", overlay=false)

len = input("Length", defval=14)
r = rsi(close, len)

plot(r, color="purple", title="RSI")
hline(70)
hline(30)
plotshape(r < 30, "OS", style=circle, color="green")
plotshape(r > 70, "OB", style=circle, color="red")
` },
    { name: 'Donchian breakout (indicator)', code:
`// TradeScript — Donchian channel breakout
indicator("Donchian Breakout", overlay=true)

n = input("Length", defval=20)
up = highest(high, n)
dn = lowest(low, n)

plot(up, color="green", title="Upper")
plot(dn, color="red", title="Lower")
plotshape(close > close[1] and close >= up[1], "BRK", style=triangleup, color="blue")
alertcondition(close >= up[1], title="Breakout", message="Price broke the Donchian upper band")
` },
    { name: 'EMA cross strategy', code:
`// TradeScript — EMA cross strategy (run in Strategy Tester)
strategy("EMA Cross Strategy", overlay=true, initial_capital=10000, commission=0.05)

fast = ema(close, 21)
slow = ema(close, 50)
buy = crossover(fast, slow)
sell = crossunder(fast, slow)

plot(fast, color="orange")
plot(slow, color="blue")

strategy.entry("Long", "long", when=buy)
strategy.close("Long", when=sell)
` },
    { name: 'RSI reversion strategy', code:
`// TradeScript — RSI mean-reversion strategy
strategy("RSI Reversion", overlay=false, initial_capital=10000, commission=0.05)

len = input("Length", defval=14)
r = rsi(close, len)

buy = crossover(r, 30)
sell = crossover(r, 55)

plot(r, color="purple", title="RSI")
hline(70)
hline(30)

strategy.entry("Long", "long", when=buy)
strategy.close("Long", when=sell)
` },
    { name: 'Trendlines with Breaks (LuxAlgo port)', code:
`// Trendlines with Breaks — TradeScript port
// Original Pine Script v5 indicator: "Trendlines with Breaks [LuxAlgo]" © LuxAlgo
// Licensed CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/).
// This port is a derivative work: keep this notice, use it non-commercially, share alike.
//
// Pine keeps state from bar to bar (var / :=). TradeScript works on whole series, so the
// recurrence  upper := ph ? ph : upper - slope_ph  is written in closed form:
//   upper = (price of last pivot high) - (slope at that pivot) * (bars since that pivot)
// using pivothigh / pivotlow / valuewhen / barssince.
indicator("Trendlines with Breaks [LuxAlgo port]", overlay=true)

len = input("Swing detection lookback", defval=14, min=2, max=100)
mult = input("Slope", defval=1, min=0)
method = input("Slope method (0=ATR, 1=Stdev, 2=Linreg)", defval=0, min=0, max=2)
backpaint = input("Backpainting (1=on, 0=off)", defval=1, min=0, max=1)

n = bar_index
ph = pivothigh(len, len)
pl = pivotlow(len, len)
newHigh = ph > 0
newLow = pl > 0

// slope per bar, chosen by method
slopeAtr = atr(len) / len * mult
slopeStd = stdev(close, len) / len * mult
varN = (len * len - 1) / 12
slopeLin = abs(sma(close * n, len) - sma(close, len) * sma(n, len)) / varN / 2 * mult
slope = iif(method == 0, slopeAtr, iif(method == 1, slopeStd, slopeLin))

// state at the most recent pivot
slopeH = valuewhen(newHigh, slope, 0)
slopeL = valuewhen(newLow, slope, 0)
pivotH = valuewhen(newHigh, ph, 0)
pivotL = valuewhen(newLow, pl, 0)
ageH = barssince(newHigh)
ageL = barssince(newLow)

upper = pivotH - slopeH * ageH
lower = pivotL + slopeL * ageL

// breakouts: price closes beyond the projected line, until the next pivot resets it
upHit = close > upper - slopeH * len and not newHigh
dnHit = close < lower + slopeL * len and not newLow
upos = iif(ageH >= 0, iif(barssince(upHit) < ageH, 1, 0), 0)
dnos = iif(ageL >= 0, iif(barssince(dnHit) < ageL, 1, 0), 0)
breakUp = upos > upos[1]
breakDn = dnos > dnos[1]

// plots (backpainting shifts the lines back by len bars, like the original)
shift = iif(backpaint == 1, len, 0)
upLine = iif(backpaint == 1, upper, upper - slopeH * len)
dnLine = iif(backpaint == 1, lower, lower + slopeL * len)
plot(iif(newHigh, na, upLine), title="Upper", color="teal", offset=-shift)
plot(iif(newLow, na, dnLine), title="Lower", color="red", offset=-shift)

plotshape(breakUp, "Upper Break", style=labelup, color="teal", text="B")
plotshape(breakDn, "Lower Break", style=labeldown, color="red", text="B")

alertcondition(breakUp, title="Upward Breakout", message="Price broke the down-trendline upward")
alertcondition(breakDn, title="Downward Breakout", message="Price broke the up-trendline downward")
` },
    { name: 'ATR trailing bands', code:
`// TradeScript — ATR bands around price
indicator("ATR Bands", overlay=true)

n = input("ATR Length", defval=14)
mult = input("Multiplier", defval=2)
a = atr(n)

plot(close + mult * a, color="red", title="Upper")
plot(close - mult * a, color="green", title="Lower")
` }
  ];

  return { compile, run, TEMPLATES, Series, BUILTIN_NAMES: ['sma', 'ema', 'wma', 'rsi', 'stdev', 'highest', 'lowest', 'change', 'roc', 'mom', 'crossover', 'crossunder', 'atr', 'vwap', 'obv', 'mfi', 'stoch_k', 'stoch_d', 'macd_line', 'macd_signal', 'macd_hist', 'adx', 'abs', 'min', 'max', 'pow', 'sqrt', 'floor', 'ceil', 'round', 'log', 'exp', 'nz', 'iif', 'color', 'print', 'input', 'hline', 'alertcondition', 'plot', 'plotshape', 'indicator', 'strategy', 'strategy.entry', 'strategy.close'] };
})();
