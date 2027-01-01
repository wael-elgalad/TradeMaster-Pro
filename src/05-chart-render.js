/* ============================================================
   TRADEMASTER PRO — chart.js (rendering)
   ============================================================ */
Object.assign(ChartPanel.prototype, {
  _chartPal() {
    if (this._pal && this._palTheme === TM.theme) return this._pal;
    const cs = getComputedStyle(document.documentElement);
    const g = (n) => cs.getPropertyValue(n).trim();
    this._pal = {
      text: g('--text'), dim: g('--text-dim'), faint: g('--text-faint'), grid: g('--grid'),
      border: g('--border2'), panel: g('--panel2'), bg: g('--bg'),
      up: g('--up') || UP, down: g('--down') || DOWN, accent: g('--accent2') || '#60a5fa',
      warn: g('--warn') || '#f5a623', purple: g('--purple') || '#a78bfa', cyan: g('--cyan') || '#22d3ee'
    };
    this._palTheme = TM.theme;
    return this._pal;
  },
  hexA(hex, a) {
    if (!hex || hex[0] !== '#') return hex;
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  },

  /* ================= main render ================= */
  render() {
    const ctx = this.bctx, W = this.W, H = this.H;
    ctx.clearRect(0, 0, W, H);
    this.emptyEl.style.display = this.loading ? 'flex' : 'none';
    if (!this.data.length) {
      ctx.fillStyle = this._chartPal().faint; ctx.font = '13px ' + 'system-ui';
      ctx.textAlign = 'center'; ctx.fillText(TM.t('no_data'), W / 2, H / 2);
      return;
    }
    /* one bad drawing pass (a corrupt drawing, a NaN-heavy indicator) must not
       kill rendering permanently — catch, log (throttled), keep the loop alive */
    try {
      this.clampView(); this.layout(); this.computeRanges();
      const rd = this.getRData();
      const pal = this._chartPal();
      this._watermark(ctx);
      this._drawPaneMain(ctx, rd, pal);
      for (const p of this.panes) if (!p.main) this._drawSub(ctx, p, rd, pal);
      this._axes(ctx, rd, pal);
      if (TM.draw) TM.draw.render(this, ctx);
      this._legend();
      this._renderOverlay();
    } catch (e) {
      const now = Date.now();
      if (!this._lastRenderErr || now - this._lastRenderErr > 1000) {
        this._lastRenderErr = now;
        TM.log('render failed (' + this.symbol + ' ' + this.tf + '): ' + e.message, 'warn');
      }
    }
  },

  _watermark(ctx) {
    const pal = this._chartPal(), mp = this.mainPane();
    ctx.save();
    ctx.globalAlpha = 0.05; ctx.fillStyle = pal.text;
    ctx.font = '700 44px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.symbol, (this.W - this.axW) / 2, mp.y + mp.h * 0.5);
    ctx.globalAlpha = 0.04; ctx.font = '600 16px system-ui';
    ctx.fillText(this.tf.toUpperCase(), (this.W - this.axW) / 2, mp.y + mp.h * 0.5 + 34);
    ctx.restore();
  },

  _hGrid(ctx, pane, pal) {
    const [lo, hi] = pane.range;
    const step = niceStep((hi - lo) / 5);
    let v = Math.ceil(lo / step) * step;
    ctx.save();
    ctx.strokeStyle = pal.grid; ctx.lineWidth = 1;
    while (v < hi) {
      const y = Math.round(this.yP(pane, v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W - this.axW, y); ctx.stroke();
      v += step;
    }
    ctx.restore();
  },

  /* ================= main pane ================= */
  _drawPaneMain(ctx, rd, pal) {
    const mp = this.mainPane();
    ctx.save();
    ctx.beginPath(); ctx.rect(0, mp.y, this.W - this.axW, mp.h); ctx.clip();
    this._hGrid(ctx, mp, pal);
    if (TM.sessions) TM.sessions.renderUnder(this, ctx);
    if (this.smc && TM.smc) TM.smc.renderUnder(this, ctx);
    this._drawSeries(ctx, rd, pal);
    if (this.showVolume) this._volume(ctx, rd, pal);
    if (TM.smc) TM.smc.renderOver(this, ctx);
    this._drawMainInds(ctx, rd, pal);
    this._drawSignals(ctx, rd, pal);
    if (TM.patterns) TM.patterns.renderOver(this, ctx);
    this._bidAsk(ctx, pal);
    ctx.restore();
    /* outside the pane clip so the axis label is never cut off */
    this._lastPriceLine(ctx, pal);
  },

  _drawSeries(ctx, rd, pal) {
    const mp = this.mainPane();
    const [i0, i1] = this.visI;
    const w = this.barW(), bw = Math.max(1, Math.min(16, w * 0.72));
    const meta = this.meta;
    const yP = (p) => this.yP(mp, p);
    const type = this.type;
    ctx.save();
    if (type === 'line' || type === 'area' || type === 'baseline') {
      const base = type === 'baseline' ? (() => { let s = 0, n = 0; for (let i = i0; i < i1; i++) { if (rd[i]) { s += rd[i].c; n++; } } return n ? s / n : mp.range[0]; })() : null;
      ctx.beginPath();
      let started = false;
      for (let i = i0; i < i1; i++) { const k = rd[i]; if (!k) continue; const x = this.xOfI(i), y = yP(k.c); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); }
      if (type === 'area') {
        const grad = ctx.createLinearGradient(0, mp.y, 0, mp.y + mp.h);
        grad.addColorStop(0, this.hexA(pal.accent, 0.35)); grad.addColorStop(1, this.hexA(pal.accent, 0.02));
        ctx.save(); ctx.lineTo(this.xOfI(i1 - 1), mp.y + mp.h); ctx.lineTo(this.xOfI(i0), mp.y + mp.h); ctx.closePath();
        ctx.fillStyle = grad; ctx.fill(); ctx.restore();
        ctx.beginPath(); started = false;
        for (let i = i0; i < i1; i++) { const k = rd[i]; if (!k) continue; const x = this.xOfI(i), y = yP(k.c); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); }
      }
      if (type === 'baseline') {
        const yb = yP(base);
        ctx.save();
        ctx.lineTo(this.xOfI(i1 - 1), yb); ctx.lineTo(this.xOfI(i0), yb); ctx.closePath();
        ctx.fillStyle = this.hexA(pal.up, 0.18); ctx.fill();
        ctx.beginPath(); started = false;
        for (let i = i0; i < i1; i++) { const k = rd[i]; if (!k) continue; const x = this.xOfI(i), y = yP(k.c); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); }
        ctx.lineTo(this.xOfI(i1 - 1), yb); ctx.lineTo(this.xOfI(i0), yb); ctx.closePath();
        ctx.fillStyle = this.hexA(pal.down, 0.18); ctx.fill();
        ctx.restore();
        ctx.save(); ctx.strokeStyle = this.hexA(pal.text, 0.35); ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(0, yb); ctx.lineTo(this.W - this.axW, yb); ctx.stroke(); ctx.restore();
      }
      ctx.strokeStyle = pal.accent; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore(); return;
    }
    if (type === 'kagi') {
      ctx.lineWidth = 3; ctx.lineCap = 'butt';
      let prevX = null, prevEnd = null;
      rd.forEach((col, i) => {
        if (i >= i1 || i < i0 - 2) return;
        const x = this.xOfI(i);
        const start = i === 0 ? (col.st != null ? col.st : col.top) : (rd[i - 1] ? rd[i - 1].end : col.top);
        ctx.strokeStyle = col.dir > 0 ? pal.up : pal.down;
        ctx.beginPath(); ctx.moveTo(x, yP(start)); ctx.lineTo(x, yP(col.end)); ctx.stroke();
        if (prevX != null) { ctx.beginPath(); ctx.moveTo(prevX, yP(start)); ctx.lineTo(x, yP(start)); ctx.stroke(); }
        prevX = x; prevEnd = col.end;
      });
      ctx.restore(); return;
    }
    if (type === 'pnf') {
      const cellW = Math.max(2, Math.min(16, w * 0.8));
      rd.forEach((col, i) => {
        if (i < i0 || i >= i1) return;
        const x = this.xOfI(i);
        const n = col.to - col.from + 1;
        const cellH = Math.max(2, (col.pTop - col.pBot) / n);
        for (let b = col.from; b <= col.to; b++) {
          const y = col.pTop - (b - col.from + 0.5) * cellH;
          const yy = yP(y), r = Math.max(1.5, Math.min(cellH, cellW) / 2 - 1);
          ctx.strokeStyle = col.dir > 0 ? pal.up : pal.down; ctx.lineWidth = 1.3;
          if (col.dir > 0) { ctx.beginPath(); ctx.moveTo(x - r, yy - r); ctx.lineTo(x + r, yy + r); ctx.moveTo(x + r, yy - r); ctx.lineTo(x - r, yy + r); ctx.stroke(); }
          else { ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2); ctx.stroke(); }
        }
      });
      ctx.restore(); return;
    }
    /* candles / hollow / heikin / bars / renko */
    for (let i = i0; i < i1; i++) {
      const k = rd[i]; if (!k) continue;
      const x = Math.round(this.xOfI(i)) + 0.5;
      const up = k.c >= k.o;
      const col = up ? pal.up : pal.down;
      if (type === 'bars') {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, Math.min(2.5, w * 0.2));
        ctx.beginPath();
        ctx.moveTo(x, yP(k.h)); ctx.lineTo(x, yP(k.l));
        ctx.moveTo(x - bw / 2, yP(k.o)); ctx.lineTo(x, yP(k.o));
        ctx.moveTo(x, yP(k.c)); ctx.lineTo(x + bw / 2, yP(k.c));
        ctx.stroke(); continue;
      }
      if (type !== 'renko') {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, Math.min(2, w * 0.16));
        ctx.beginPath(); ctx.moveTo(x, yP(k.h)); ctx.lineTo(x, yP(k.l)); ctx.stroke();
      }
      const y1 = yP(Math.max(k.o, k.c)), y2 = yP(Math.min(k.o, k.c));
      const hh = Math.max(1, y2 - y1);
      if (type === 'hollow' && up) { ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.strokeRect(x - bw / 2 + 0.5, y1 + 0.5, bw - 1, hh - 1); }
      else { ctx.fillStyle = col; ctx.fillRect(x - bw / 2, y1, bw, hh); }
    }
    ctx.restore();
  },

  _volume(ctx, rd, pal) {
    const mp = this.mainPane();
    if (!mp.vmax) return;
    const [i0, i1] = this.visI;
    const w = this.barW(), bw = Math.max(1, Math.min(16, w * 0.72));
    const zoneH = mp.h * 0.18, y0 = mp.y + mp.h - zoneH;
    for (let i = i0; i < i1; i++) {
      const k = rd[i]; if (!k || !k.v) continue;
      const h = (k.v / mp.vmax) * zoneH;
      const x = this.xOfI(i);
      const up = k.c >= k.o;
      ctx.fillStyle = this.hexA(up ? pal.up : pal.down, 0.4);
      ctx.fillRect(x - bw / 2, y0 + (zoneH - h), bw, h);
    }
  },

  _drawMainInds(ctx, rd, pal) {
    const mp = this.mainPane();
    const [i0, i1] = this.visI;
    for (const ind of this.indicators) {
      if (ind.pane !== 'main' || ind.visible === false) continue;
      if (ind.type === 'volprofile') { this._volProfile(ctx, rd, pal, ind); continue; }
      const res = this._indCache.get(ind.id); if (!res) continue;
      for (const fill of (res.fills || [])) {
        const A = res.lines[fill.a], B = res.lines[fill.b];
        if (!A || !B) continue;
        const offA = A.offset || 0, offB = B.offset || 0;
        if (offA !== offB) continue;
        ctx.beginPath();
        let st = false;
        for (let s = i0 - offA; s <= i1 - offA; s++) { const v = A.data[s]; if (v == null || !isFinite(v)) continue; const x = this.xOfI(s + offA), y = this.yP(mp, v); if (!st) { ctx.moveTo(x, y); st = true; } else ctx.lineTo(x, y); }
        for (let s = i1 - offA; s >= i0 - offA; s--) { const v = B.data[s]; if (v == null || !isFinite(v)) continue; ctx.lineTo(this.xOfI(s + offA), this.yP(mp, v)); }
        ctx.closePath(); ctx.fillStyle = fill.color; ctx.fill();
      }
      for (const ln of res.lines) {
        const off = ln.offset || 0;
        const colors = ln.colors;
        ctx.lineWidth = ln.width || 1.4;
        if (ln.dash) ctx.setLineDash([4, 4]); else ctx.setLineDash([]);
        if (colors) {
          let cur = null;
          for (let s = Math.max(0, i0 - off); s <= Math.min(ln.data.length - 1, i1 - off + 1); s++) {
            const v = ln.data[s];
            if (v == null || !isFinite(v)) { cur = null; continue; }
            const c = colors[s] || pal.accent;
            if (c !== cur) {
              if (cur !== null) ctx.stroke();
              ctx.beginPath(); ctx.strokeStyle = c; cur = c;
              const pv = s > 0 ? ln.data[s - 1] : null;
              if (pv != null && isFinite(pv)) ctx.moveTo(this.xOfI(s - 1 + off), this.yP(mp, pv)); else ctx.moveTo(this.xOfI(s + off), this.yP(mp, v));
            }
            ctx.lineTo(this.xOfI(s + off), this.yP(mp, v));
          }
          ctx.stroke();
        } else {
          ctx.strokeStyle = ln.color || pal.accent;
          ctx.beginPath(); let st = false;
          for (let s = Math.max(0, i0 - off); s <= Math.min(ln.data.length - 1, i1 - off + 1); s++) {
            const v = ln.data[s];
            if (v == null || !isFinite(v)) { st = false; continue; }
            const x = this.xOfI(s + off), y = this.yP(mp, v);
            if (!st) { ctx.moveTo(x, y); st = true; } else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      for (const dots of (res.dots || [])) {
        for (let s = i0; s < i1; s++) {
          const v = dots.data[s]; if (v == null || !isFinite(v)) continue;
          ctx.fillStyle = (dots.colors && dots.colors[s]) || pal.accent;
          ctx.beginPath(); ctx.arc(this.xOfI(s), this.yP(mp, v), 1.8, 0, Math.PI * 2); ctx.fill();
        }
      }
      for (const sh of (res.shapes || [])) {
        for (let s = i0; s < i1; s++) {
          const v = sh.data[s]; if (!v) continue;
          const x = this.xOfI(s);
          const k = rd[s]; if (!k) continue;
          const atLow = sh.location !== 'above';
          const y = atLow ? this.yP(mp, k.l) + 10 : this.yP(mp, k.h) - 10;
          ctx.fillStyle = sh.color || pal.accent;
          ctx.beginPath();
          if (atLow) { ctx.moveTo(x, y - 7); ctx.lineTo(x - 5, y + 4); ctx.lineTo(x + 5, y + 4); }
          else { ctx.moveTo(x, y + 7); ctx.lineTo(x - 5, y - 4); ctx.lineTo(x + 5, y - 4); }
          ctx.closePath(); ctx.fill();
          if (sh.text) { ctx.fillStyle = pal.text; ctx.font = '700 9px system-ui'; ctx.textAlign = 'center'; ctx.fillText(sh.text, x, y + (atLow ? 14 : -10)); }
        }
      }
    }
  },

  _drawSignals(ctx, rd, pal) {
    const mp = this.mainPane();
    for (const sig of this.signals) {
      const i = this.idxByTime(sig.t); if (i == null || i < this.visI[0] - 2 || i > this.visI[1] + 2) continue;
      const k = rd[Math.round(i)]; if (!k) continue;
      const x = this.xOfI(Math.round(i));
      const buy = sig.dir > 0;
      const y = buy ? this.yP(mp, k.l) + 16 : this.yP(mp, k.h) - 16;
      const col = buy ? pal.up : pal.down;
      ctx.fillStyle = col;
      ctx.beginPath();
      if (buy) { ctx.moveTo(x, y - 6); ctx.lineTo(x - 6, y + 6); ctx.lineTo(x + 6, y + 6); }
      else { ctx.moveTo(x, y + 6); ctx.lineTo(x - 6, y - 6); ctx.lineTo(x + 6, y - 6); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = this.hexA(pal.bg, 0.9); ctx.lineWidth = 1; ctx.stroke();
    }
  },

  _lastPriceLine(ctx, pal) {
    const mp = this.mainPane(), last = this.data[this.data.length - 1];
    if (!last) return;
    const p = last.c;
    const inRange = p >= mp.range[0] && p <= mp.range[1];
    /* pin to the pane edge when the price is scrolled out of view */
    const y = inRange ? this.yP(mp, p) : TM.clamp(this.yP(mp, p), mp.y + 9, mp.y + mp.h - 9);
    const up = last.c >= last.o;
    ctx.save();
    if (inRange) {
      ctx.strokeStyle = up ? pal.up : pal.down; ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W - this.axW, y); ctx.stroke();
      ctx.setLineDash([]);
    }
    const txt = TM.fmt.price(p, this.meta.digits);
    ctx.font = '700 10.5px ' + 'system-ui';
    ctx.fillStyle = up ? pal.up : pal.down;
    if (!inRange) ctx.globalAlpha = 0.72;
    ctx.fillRect(this.W - this.axW, y - 8.5, this.axW, 17);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, this.W - this.axW / 2, y);
    ctx.restore();
  },

  _bidAsk(ctx, pal) {
    const tk = TM.tickers[this.symbol];
    if (!tk || tk.bid == null) return;
    const mp = this.mainPane();
    for (const [p, col, lbl] of [[tk.bid, pal.cyan, 'BID'], [tk.ask, pal.warn, 'ASK']]) {
      if (p == null || p < mp.range[0] || p > mp.range[1]) continue;
      const y = this.yP(mp, p);
      ctx.save();
      ctx.strokeStyle = this.hexA(col, 0.7); ctx.setLineDash([1, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W - this.axW, y); ctx.stroke();
      ctx.fillStyle = this.hexA(col, 0.9); ctx.font = '700 8.5px system-ui'; ctx.textAlign = 'left';
      ctx.fillText(lbl, 4, y - 3);
      ctx.restore();
    }
  },

  /* ================= sub panes ================= */
  _drawSub(ctx, p, rd, pal) {
    const res = this._indCache.get(p.ind.id); if (!res) return;
    const [i0, i1] = this.visI;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, p.y, this.W - this.axW, p.h); ctx.clip();
    ctx.strokeStyle = pal.grid; ctx.beginPath(); ctx.moveTo(0, p.y + 0.5); ctx.lineTo(this.W, p.y + 0.5); ctx.stroke();
    this._hGrid(ctx, p, pal);
    if (res.zeroLine) {
      const y = this.yP(p, 0);
      ctx.strokeStyle = this.hexA(pal.faint, 0.5); ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W - this.axW, y); ctx.stroke(); ctx.setLineDash([]);
    }
    if (res.hist) {
      const zw = this.barW() * 0.62;
      for (let i = i0; i < i1; i++) {
        const v = res.hist[i]; if (v == null || !isFinite(v)) continue;
        const y0 = this.yP(p, 0), y1 = this.yP(p, v);
        ctx.fillStyle = (res.histColors && res.histColors[i]) || pal.accent;
        ctx.fillRect(this.xOfI(i) - zw / 2, Math.min(y0, y1), zw, Math.max(1, Math.abs(y1 - y0)));
      }
    }
    for (const fill of (res.fills || [])) {
      const A = res.lines[fill.a], B = res.lines[fill.b]; if (!A || !B) continue;
      ctx.beginPath(); let st = false;
      for (let s = Math.max(0, i0); s <= i1; s++) { const v = A.data[s]; if (v == null || !isFinite(v)) continue; if (!st) { ctx.moveTo(this.xOfI(s), this.yP(p, v)); st = true; } else ctx.lineTo(this.xOfI(s), this.yP(p, v)); }
      for (let s = i1; s >= i0; s--) { const v = B.data[s]; if (v == null || !isFinite(v)) continue; ctx.lineTo(this.xOfI(s), this.yP(p, v)); }
      ctx.closePath(); ctx.fillStyle = fill.color; ctx.fill();
    }
    for (const ln of res.lines) {
      ctx.strokeStyle = ln.color || pal.accent; ctx.lineWidth = ln.width || 1.4;
      if (ln.dash) ctx.setLineDash([4, 4]); else ctx.setLineDash([]);
      ctx.beginPath(); let st = false;
      for (let s = Math.max(0, i0); s <= Math.min(ln.data.length - 1, i1); s++) {
        const v = ln.data[s]; if (v == null || !isFinite(v)) { st = false; continue; }
        const x = this.xOfI(s), y = this.yP(p, v);
        if (!st) { ctx.moveTo(x, y); st = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (res.hlines) for (const h of res.hlines) {
      const y = this.yP(p, h.price);
      ctx.strokeStyle = this.hexA(pal.faint, 0.6); ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W - this.axW, y); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
  },

  /* ================= axes ================= */
  _axes(ctx, rd, pal) {
    ctx.save();
    ctx.font = '10px system-ui'; ctx.textBaseline = 'middle';
    /* price axes */
    for (const p of this.panes) {
      const [lo, hi] = p.range;
      const step = niceStep((hi - lo) / 5);
      const dec = Math.max(0, Math.min(this.meta.digits, Math.max(0, -Math.floor(Math.log10(step)))));
      let v = Math.ceil(lo / step) * step;
      while (v < hi) {
        const y = Math.round(this.yP(p, v)) + 0.5;
        if (y > p.y + 6 && y < p.y + p.h - 4) {
          ctx.fillStyle = pal.faint; ctx.textAlign = 'left';
          ctx.fillText(TM.fmt.num(v, dec), this.W - this.axW + 6, y);
        }
        v += step;
      }
    }
    /* time axis */
    const [i0, i1] = this.visI;
    const w = this.barW();
    const minPx = 74;
    let step = Math.ceil(minPx / w);
    const nice = [1, 2, 3, 5, 10, 15, 20, 30, 60, 90, 120, 240, 480, 960, 1920];
    step = nice.find(n => n >= step) || step;
    ctx.textAlign = 'center';
    let prevDay = null;
    for (let i = Math.max(0, Math.ceil(i0 / step) * step); i <= Math.min(rd.length - 1, i1); i += step) {
      const k = rd[i]; if (!k) continue;
      const x = this.xOfI(i);
      if (x > this.W - this.axW - 8) break;
      const d = new Date(k.t);
      const dayKey = d.getUTCFullYear() + '-' + d.getUTCMonth() + '-' + d.getUTCDate();
      const isDay = prevDay !== null && dayKey !== prevDay;
      const label = this.tfMin < 1440 ? (isDay ? TM.fmt.date(k.t) : TM.fmt.hm(k.t)) : (this.tfMin < 10080 ? TM.fmt.date(k.t) : new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(d));
      ctx.fillStyle = isDay ? pal.dim : pal.faint;
      ctx.fillText(label, x, this.H - this.axB / 2);
      ctx.strokeStyle = isDay ? this.hexA(pal.faint, 0.4) : pal.grid;
      ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, this.plotH); ctx.stroke();
      prevDay = dayKey;
    }
    /* axis bg separation */
    ctx.strokeStyle = pal.border;
    ctx.beginPath(); ctx.moveTo(this.W - this.axW + 0.5, 0); ctx.lineTo(this.W - this.axW + 0.5, this.H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, this.plotH + 0.5); ctx.lineTo(this.W, this.plotH + 0.5); ctx.stroke();
    ctx.restore();
  },

  /* ================= overlay (crosshair etc.) ================= */
  _renderOverlay() {
    const ctx = this.octx, pal = this._chartPal();
    ctx.clearRect(0, 0, this.W, this.H);
    if (!this.data.length) return;
    const hv = this.hover;
    if (hv && hv.inPlot && this.panes) {
      const rd = this.getRData();
      const si = TM.clamp(Math.round(hv.i), 0, rd.length - 1);
      const x = Math.round(this.xOfI(si)) + 0.5;
      ctx.save();
      ctx.strokeStyle = this.hexA(pal.text, 0.4); ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.plotH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, Math.round(hv.y) + 0.5); ctx.lineTo(this.W - this.axW, Math.round(hv.y) + 0.5); ctx.stroke();
      ctx.setLineDash([]);
      /* price label */
      const mp = this.mainPane();
      const p = this.pAtY(mp, hv.y);
      if (hv.y < mp.y + mp.h) {
        const txt = TM.fmt.price(p, this.meta.digits);
        ctx.font = '700 10px system-ui';
        const tw = ctx.measureText(txt).width;
        ctx.fillStyle = pal.panel; ctx.strokeStyle = pal.border;
        ctx.fillRect(this.W - this.axW, hv.y - 9, this.axW - 1, 18);
        ctx.strokeRect(this.W - this.axW, hv.y - 9, this.axW - 1, 18);
        ctx.fillStyle = pal.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(txt, this.W - this.axW / 2, hv.y);
      }
      /* time label */
      if (rd[si]) {
        const tl = this.tfMin < 1440 ? TM.fmt.dt(rd[si].t, this.tfMin) : TM.fmt.date(rd[si].t);
        ctx.font = '600 10px system-ui';
        const tw2 = ctx.measureText(tl).width + 12;
        ctx.fillStyle = pal.panel; ctx.strokeStyle = pal.border;
        ctx.fillRect(TM.clamp(x - tw2 / 2, 0, this.W - tw2), this.plotH + 1, tw2, this.axB - 3);
        ctx.strokeRect(TM.clamp(x - tw2 / 2, 0, this.W - tw2), this.plotH + 1, tw2, this.axB - 3);
        ctx.fillStyle = pal.text; ctx.textAlign = 'center';
        ctx.fillText(tl, TM.clamp(x, tw2 / 2, this.W - tw2 / 2), this.plotH + this.axB / 2 - 1);
      }
      ctx.restore();
    }
    if (this._syncX != null) {
      ctx.save();
      ctx.strokeStyle = this.hexA(pal.cyan, 0.65); ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(Math.round(this._syncX) + 0.5, 0); ctx.lineTo(Math.round(this._syncX) + 0.5, this.plotH); ctx.stroke();
      ctx.restore();
    }
    if (TM.draw) TM.draw.renderOverlay(this, ctx);
  },

  /* ================= legend ================= */
  _legend() {
    if (!this.data.length) { this.lgMain.textContent = this.symbol; return; }
    const rd = this.getRData();
    const len = rd.length;
    const hi = this.hover && this.hover.i != null ? TM.clamp(Math.round(this.hover.i), 0, len - 1) : len - 1;
    const k = rd[hi];
    if (!k) return;
    const pal = this._chartPal();
    const prev = rd[hi - 1];
    const up = k.c >= k.o;
    const col = up ? pal.up : pal.down;
    const chg = prev ? (k.c / prev.c - 1) * 100 : 0;
    const dec = this.meta.digits;
    const srcTxt = this.mode === 'live' ? (this.srcTag === 'yahoo' ? 'LIVE · YAHOO' : this.srcTag === 'ecb' ? 'LIVE · ECB FX' : 'LIVE · BINANCE') : TM.t('demo_data_note');
    const srcBadge = '<span class="lg-src ' + (this.mode === 'live' ? 'b-live' : 'b-demo') + '">' + srcTxt + '</span>';
    let h = this.symbol + ' · ' + this.tf + ' · ' + TM.t(CT_LABEL[this.type]) + ' ' + srcBadge + ' ';
    h += '<span class="' + (up ? 'up' : 'down') + '">O ' + TM.fmt.price(k.o, dec) + '  H ' + TM.fmt.price(k.h, dec) + '  L ' + TM.fmt.price(k.l, dec) + '  C ' + TM.fmt.price(k.c, dec) + '  ' + TM.fmt.pct(chg) + (k.v ? '  V ' + TM.fmt.smart(k.v) : '') + '</span>';
    /* DOM writes only when the content actually changed — _legend() runs on
       every pointermove frame, and identical innerHTML assignments still cost
       parse + layout (gear/x act via the sidebar, so no listeners live here) */
    if (h !== this._lgMainHtml) { this.lgMain.innerHTML = h; this._lgMainHtml = h; }
    /* indicator rows */
    let rows = '';
    for (const ind of this.indicators) {
      if (ind.visible === false) continue;
      const res = this._indCache.get(ind.id); if (!res) continue;
      const def = TM.ind.list[ind.type] || { name: ind.type };
      let vals = '';
      const at = TM.clamp(hi, 0, (res.lines[0] ? res.lines[0].data.length : len) - 1);
      res.lines.forEach((ln, li) => {
        let v = ln.data[at - (ln.offset || 0)];
        if (v == null) v = ln.data[at];
        vals += '<span style="color:' + TM.cssColor(ln.color, pal.accent) + '">' + (res.lines.length > 1 || ln.title ? TM.htmlSafe(ln.title || def.name) + ' ' : '') + (v != null && isFinite(v) ? TM.fmt.num(v, Math.min(4, Math.max(2, dec))) : '—') + '</span>';
      });
      if (res.hist) { const v = res.hist[at]; vals += '<span style="color:' + pal.dim + '">hist ' + (v != null ? TM.fmt.num(v, 2) : '—') + '</span>'; }
      rows += '<span class="lg-ind" data-ind="' + TM.htmlSafe(ind.id) + '"><b style="color:' + TM.cssColor(res.lines[0] && res.lines[0].color, pal.accent) + '">' + TM.htmlSafe(ind.title || def.name) + '</b> ' + vals +
        '<span class="lg-gear" data-act="gear">' + TM.icon('gear', 10) + '</span><span class="lg-x" data-act="del">' + TM.icon('x', 10) + '</span></span>';
    }
    if (rows !== this._lgRowsHtml) { this.lgRows.innerHTML = rows; this._lgRowsHtml = rows; }
  }
});
