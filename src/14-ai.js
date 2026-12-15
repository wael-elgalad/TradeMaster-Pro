/* ============================================================
   TRADEMASTER PRO — ai.js
   Rule-based market analyst: trend classification, structure,
   key levels, indicator interpretation, patterns, scenarios,
   risk assessment. Deterministic — every output is traceable to
   the loaded series; no fabricated prices, no certainty claims.
   ============================================================ */
TM.ai = {
  analyze(panel) {
    const d = panel.data, meta = panel.meta, dec = meta.digits;
    if (d.length < 80) return { html: '<div class="empty-note">' + TM.t('no_data') + '</div>', text: '' };
    const math = TM.ind.math;
    const cl = d.map(k => k.c);
    const e21 = math.ema(cl, 21), e50 = math.ema(cl, 50), e200 = math.ema(cl, Math.min(200, Math.floor(d.length / 2)));
    const rsiV = math.rsi(cl, 14), macdH = math.macd(cl, 12, 26, 9).hist, adxV = math.adx(d, 14);
    const atrs = atrArr(d, 14);
    const aNow = atrs[atrs.length - 1] || 1;
    const i = d.length - 1, c = d[i].c;
    const F = (v) => TM.fmt.price(v, dec);
    const sec = (title) => '<div class="sec-h">' + title + '</div>';

    /* --- multi-timeframe trend --- */
    const tfRow = (label, ups, downs) => {
      const st = ups && ups > downs ? '<span class="up">▲ ' + TM.t('bull_case') + '</span>' : downs && downs > ups ? '<span class="down">▼ ' + TM.t('bear_case') + '</span>' : '<span class="flat">• Neutral</span>';
      return '<div class="kv"><span class="k">' + label + '</span><span class="v">' + st + '</span></div>';
    };
    let mtf = '';
    [[1, panel.tf], [4, panel.tf], [16, panel.tf]].forEach(([mult, base]) => {
      const agg = mult === 1 ? d : TM.aggregate(d, mult);
      if (agg.length < 55) { mtf += tfRow(base + (mult > 1 ? ' ×' + mult : ''), 0, 0); return; }
      const ac = agg.map(k => k.c);
      const a1 = math.ema(ac, 21), a2 = math.ema(ac, 50);
      const j = agg.length - 1;
      const up = a1[j] > a2[j] && ac[j] > a1[j] ? 2 : a1[j] > a2[j] ? 1 : 0;
      const dn = a1[j] < a2[j] && ac[j] < a1[j] ? 2 : a1[j] < a2[j] ? 1 : 0;
      mtf += tfRow(base + (mult > 1 ? ' ×' + mult : ''), up, dn);
    });

    /* --- structure --- */
    const smc = panel.smc;
    const lastEv = smc && smc.events.length ? smc.events[smc.events.length - 1] : null;
    const structTxt = lastEv
      ? 'Last structural event: <b style="color:' + (lastEv.dir === 1 ? 'var(--up)' : 'var(--down)') + '">' + lastEv.kind + ' ' + (lastEv.dir === 1 ? 'up' : 'down') + '</b> at ' + F(lastEv.price) + ' (' + TM.fmt.ago(lastEv.t2) + ' ago). Structure now reads ' + (smc.trend === 1 ? 'bullish' : smc.trend === -1 ? 'bearish' : 'undecided') + '.'
      : 'No clear structural break in the loaded window.';

    /* --- key levels --- */
    const win = d.slice(-120);
    const hh = Math.max(...win.map(k => k.h)), ll = Math.min(...win.map(k => k.l));
    let lvls = '';
    lvls += '<div class="kv"><span class="k">120-bar high</span><span class="v">' + F(hh) + '</span></div>';
    lvls += '<div class="kv"><span class="k">120-bar low</span><span class="v">' + F(ll) + '</span></div>';
    (smc ? smc.srs.slice(0, 3) : []).forEach(s => lvls += '<div class="kv"><span class="k">' + (s.type === 'H' ? 'Resistance' : 'Support') + ' cluster ×' + s.n + '</span><span class="v">' + F(s.p) + '</span></div>');
    (smc ? smc.obs.filter(z => !z.mitigated).slice(-2) : []).forEach(z => lvls += '<div class="kv"><span class="k">' + (z.dir === 1 ? 'Bullish OB zone' : 'Bearish OB zone') + '</span><span class="v">' + F(z.bot) + ' – ' + F(z.top) + '</span></div>');
    if (smc && smc.zones) lvls += '<div class="kv"><span class="k">Equilibrium (50%)</span><span class="v">' + F(smc.zones.mid) + '</span></div>';

    /* --- indicators --- */
    let inds = '';
    const indRow = (name, val, txt) => inds += '<div class="kv"><span class="k">' + name + '</span><span class="v">' + val + ' — ' + txt + '</span></div>';
    const r = rsiV[rsiV.length - 2] != null ? rsiV[rsiV.length - 2] : rsiV[i];
    indRow('RSI(14)', r != null ? r.toFixed(1) : '—', r == null ? '' : r > 70 ? 'overbought; momentum stretched' : r > 55 ? 'bullish momentum zone' : r < 30 ? 'oversold; watch for reversal attempts' : r < 45 ? 'bearish momentum zone' : 'neutral');
    indRow('MACD hist', macdH[i] != null ? macdH[i].toFixed(Math.min(6, dec + 2)) : '—', macdH[i] == null ? '' : macdH[i] > 0 ? (macdH[i] >= macdH[i - 1] ? 'bullish & expanding' : 'bullish but fading') : (macdH[i] <= macdH[i - 1] ? 'bearish & expanding' : 'bearish but fading'));
    const ax = adxV.adx[i];
    indRow('ADX(14)', ax != null ? ax.toFixed(1) : '—', ax == null ? '' : ax > 25 ? 'trending market' : ax > 18 ? 'trend building' : 'range / weak trend');
    indRow('EMA 21/50', F(e21[i]) + ' / ' + F(e50[i]), e21[i] > e50[i] ? 'bullish alignment' : 'bearish alignment');
    indRow('ATR(14)', F(aNow), 'volatility ≈ ' + (aNow / c * 100).toFixed(2) + '% of price');

    /* --- candlestick patterns (last 3 bars) --- */
    let pats = '';
    const detect = (k, pk) => {
      const body = Math.abs(k.c - k.o), range = Math.max(1e-12, k.h - k.l);
      const out = [];
      if (body / range < 0.12) out.push('Doji (indecision)');
      if (k.c > k.o && pk && pk.c < pk.o && k.c >= pk.o && k.o <= pk.c) out.push('Bullish engulfing');
      if (k.c < k.o && pk && pk.c > pk.o && k.c <= pk.o && k.o >= pk.c) out.push('Bearish engulfing');
      if (k.c > k.o && (Math.min(k.o, k.c) - k.l) > body * 2 && (k.h - Math.max(k.o, k.c)) < body) out.push('Hammer / pin bar');
      if (k.c < k.o && (k.h - Math.max(k.o, k.c)) > body * 2 && (Math.min(k.o, k.c) - k.l) < body) out.push('Shooting star / pin bar');
      return out;
    };
    for (let j = Math.max(1, d.length - 3); j < d.length; j++) {
      detect(d[j], d[j - 1]).forEach(p => pats += '<div class="kv"><span class="k">' + TM.fmt.dt(d[j].t, panel.tfMin) + '</span><span class="v">' + p + '</span></div>');
    }
    if (smc && smc.sweeps.length) {
      const s = smc.sweeps[smc.sweeps.length - 1];
      pats += '<div class="kv"><span class="k">Liquidity</span><span class="v">Sweep of ' + (s.dir === 1 ? 'highs' : 'lows') + ' at ' + F(s.p) + ' (' + TM.fmt.ago(s.t) + ' ago)</span></div>';
    }
    if (!pats) pats = '<div class="kv"><span class="k">—</span><span class="v">No textbook pattern in the last 3 bars</span></div>';

    /* --- scenarios --- */
    const up1 = smc && smc.srs.length ? Math.max(...smc.srs.filter(s => s.p > c).map(s => s.p), hh) : hh;
    const dn1 = smc && smc.srs.length ? Math.min(...smc.srs.filter(s => s.p < c).map(s => s.p), ll) : ll;
    const scen = (label, col, trigger, targets) => '<div class="kv"><span class="k" style="color:' + col + '">' + label + '</span><span class="v">' + trigger + ' → ' + targets + '</span></div>';
    let scenHtml = '';
    scenHtml += scen(TM.t('bull_case'), 'var(--up)', 'hold above ' + F(c - aNow), F(up1) + ', then ' + F(up1 + aNow * 2));
    scenHtml += scen(TM.t('base_case'), 'var(--text-dim)', 'range ' + F(c - aNow) + ' – ' + F(c + aNow), 'mean at ' + F((hh + ll) / 2));
    scenHtml += scen(TM.t('bear_case'), 'var(--down)', 'close below ' + F(c - aNow), F(dn1) + ', then ' + F(dn1 - aNow * 2));

    /* --- latest signal explanation --- */
    const sigs = TM.signals.all(panel);
    let sigHtml = '';
    if (sigs.length) {
      const s = sigs[sigs.length - 1];
      sigHtml += '<div class="kv"><span class="k">Latest</span><span class="v">' + TM.t(s.strength) + ' (' + s.score + ') · ' + (s.confirmed ? TM.t('confirmed') : TM.t('provisional')) + '</span></div>';
      s.factors.slice(0, 6).forEach(f => sigHtml += '<div class="kv"><span class="k" style="color:' + (f.w > 0 ? 'var(--up)' : 'var(--down)') + '">' + (f.w > 0 ? '+' : '') + f.w + '</span><span class="v">' + f.txt + '</span></div>');
    } else sigHtml = '<div class="hint">No signal in the current window — confluence score sits in the neutral band.</div>';

    /* --- risk --- */
    const riskPct = (aNow / c * 100).toFixed(2);
    const riskHtml = '<div class="kv"><span class="k">ATR / price</span><span class="v">' + riskPct + '%</span></div>' +
      '<div class="kv"><span class="k">1% risk example</span><span class="v">On a $10,000 account risking 1% ($100), a stop ' + F(aNow) + ' away implies ≈ ' + TM.fmt.smart(100 / aNow, 4) + ' units — sized to your own account and jurisdiction.</span></div>';

    /* --- strategy code suggestion (regime → matching TradeScript template) --- */
    const axSug = adxV.adx[i] != null ? adxV.adx[i] : 0;
    const trending = axSug > 22;
    const tplIdx = trending ? 3 : 4;
    const tpl = TM.script.TEMPLATES[tplIdx];
    const codeSug =
      '<div class="hint" style="padding:4px 2px">' + (trending
        ? 'Regime: trending (ADX ' + axSug.toFixed(0) + ') → trend-following template fits better.'
        : 'Regime: ranging / weak trend (ADX ' + axSug.toFixed(0) + ') → mean-reversion template fits better.') + '</div>' +
      '<pre style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:10px;font-family:var(--mono);font-size:11px;overflow:auto;max-height:170px;white-space:pre">' + TM.htmlSafe(tpl.code.split('\n').slice(0, 14).join('\n')) + '</pre>' +
      '<button class="btn sm ghost" data-lt="' + tplIdx + '">' + TM.icon('terminal', 13) + ' ' + TM.t('load_editor') + '</button>';

    const html =
      '<div class="hint" style="background:var(--accent-soft);border:1px solid var(--border2);border-radius:8px;padding:8px 10px;margin-bottom:12px">' + TM.icon('info', 13) + ' ' + TM.t('ai_disclaimer') + '</div>' +
      sec(TM.t('mtf')) + mtf +
      sec(TM.t('structure')) + '<div class="hint" style="padding:4px 2px">' + structTxt + '</div>' +
      sec(TM.t('key_levels')) + lvls +
      sec(TM.t('indicators_lbl')) + inds +
      sec(TM.t('patterns')) + pats +
      sec(TM.t('scenarios')) + scenHtml +
      sec(TM.t('signals')) + sigHtml +
      sec(TM.t('risk_lbl')) + riskHtml +
      sec(TM.t('code_sug')) + codeSug;

    const text =
      TM.t('analyst_report') + ' — ' + panel.symbol + ' ' + panel.tf + ' (' + TM.fmt.date(Date.now()) + ')\n' +
      TM.t('ai_disclaimer') + '\n\n' + html.replace(/<[^>]+>/g, ' ').replace(/\s+\n/g, '\n').replace(/[ ]{2,}/g, ' ');
    return { html, text };
  }
};

(function () {
  const ui = TM.ui = TM.ui || {};
  ui.ai = {
    inited: false,
    ensure() {
      if (this.inited) return;
      this.inited = true;
      const root = TM.$('#bt-ai');
      root.innerHTML = '';
      root.classList.add('bt-pane');
      this.content = TM.el('div', { id: 'ai-content' });
      root.append(
        TM.el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:10px' },
          TM.el('b', { text: TM.t('ai_analyst') }),
          TM.el('span', { class: 'tb-spacer' }),
          TM.el('button', { class: 'btn sm ghost', html: TM.icon('list', 13) + ' ' + TM.t('copy_report'), onclick: () => {
            const t = this._lastText || '';
            navigator.clipboard && navigator.clipboard.writeText(t).then(() => TM.toast('Report copied', 'ok', 2000), () => {});
          } }),
          TM.el('button', { class: 'btn primary sm', html: TM.icon('zap', 13) + ' ' + TM.t('run_analysis'), onclick: () => this.run() })),
        this.content);
      this.content.addEventListener('click', (e) => {
        const b = e.target.closest('[data-lt]');
        if (b) {
          TM.ui.tabs.bottom('script');
          TM.ui.script.ensure();
          TM.ui.script.input.value = TM.script.TEMPLATES[+b.dataset.lt].code;
          TM.ui.script.paint(); TM.ui.script.checkSoon();
          TM.toast('Template loaded in TradeScript editor', 'ok', 2500);
        }
      });
      this.content.innerHTML = '<div class="empty-note">' + TM.t('run_analysis') + ' → deterministic report of the active chart.</div>';
    },
    run() {
      const p = TM.charts && TM.charts.active();
      if (!p || !p.data.length) { TM.toast(TM.t('no_data'), 'warn'); return; }
      const rep = TM.ai.analyze(p);
      this.content.innerHTML = rep.html;
      this._lastText = rep.text;
      TM.log('[analyst] report generated for ' + p.symbol + ' ' + p.tf);
    }
  };
})();
