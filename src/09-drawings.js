/* ============================================================
   TRADEMASTER PRO — drawings.js
   Drawing tools: trend, hline, vline, ray, fib retr/ext, rect,
   circle, channel, pitchfork, text, brush, measure, long/short
   position boxes. Time-anchored, persisted per symbol+TF.
   ============================================================ */
TM.draw = {
  TOOLS: [
    { id: 'cursor', pts: 0 }, { id: 'crosshair', pts: 0 },
    { id: 'trend', pts: 2 }, { id: 'hline', pts: 1 }, { id: 'vline', pts: 1 }, { id: 'ray', pts: 2 },
    { id: 'fib', pts: 2 }, { id: 'fibext', pts: 2 }, { id: 'rect', pts: 2 }, { id: 'circle', pts: 2 },
    { id: 'channel', pts: 3 }, { id: 'pitchfork', pts: 3 }, { id: 'text', pts: 1 }, { id: 'brush', pts: 0 },
    { id: 'measure', pts: 2 }, { id: 'long', pts: 2 }, { id: 'short', pts: 2 }
  ],
  FIB_LEVELS: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1],
  FIB_EXT: [0, 0.382, 0.618, 1, 1.618, 2.618],
  COLORS: { trend: '#3b82f6', hline: '#a78bfa', vline: '#a78bfa', ray: '#3b82f6', fib: '#3b82f6', fibext: '#f5a623', rect: '#f5a623', circle: '#22d3ee', channel: '#26a69a', pitchfork: '#a78bfa', text: '#f5a623', brush: '#ef5350', measure: '#f5a623', long: '#26a69a', short: '#ef5350' },

  _point(panel, x, y) {
    const mp = panel.mainPane();
    const i = Math.round(panel.iOfX(x));
    let p = panel.pAtY(mp, Math.min(y, mp.y + mp.h - 2));
    const t = panel.timeByIdx(i);
    return t == null ? null : { t, p };
  },
  _px(panel, pt) { return { x: panel.xOfTime(pt.t), y: panel.yP(panel.mainPane(), pt.p) }; },

  onDown(panel, x, y, e) {
    const tool = panel.tool;
    if (PRICE_TYPES.includes(panel.type)) return false;
    if (tool === 'cursor' || tool === 'crosshair') {
      const hit = this.hitTest(panel, x, y);
      panel.selected = hit ? hit.d : null;
      if (hit && !hit.d.locked) { panel._selDrag = hit; panel.over.setPointerCapture(e.pointerId); panel._dragStart = { x, y, pts: hit.d.pts.map(p => ({ ...p })) }; }
      return !!hit;
    }
    const pt = this._point(panel, x, y);
    if (!pt) return true;
    if (tool === 'measure') {
      if (panel.measure) panel.measure = null;
      panel.pending = { type: 'measure', pts: [pt, pt] };
      return true;
    }
    if (tool === 'text') { this._textPrompt(panel, pt); return true; }
    if (tool === 'brush') { panel.pending = { type: 'brush', pts: [pt] }; return true; }
    const def = this.TOOLS.find(t => t.id === tool);
    if (!def) return false;
    if (!panel.pending) panel.pending = { type: tool, pts: [] };
    panel.pending.pts.push(pt);
    if (tool === 'long' || tool === 'short') {
      if (panel.pending.pts.length === 1) {
        const k = panel.data[panel.data.length - 1];
        const atrV = Math.max(panel.meta.tick, Math.abs(k.h - k.l) || panel.meta.tick * 10);
        const dir = tool === 'long' ? 1 : -1;
        panel.pending._auto = { atrV, dir };
      } else if (panel.pending.pts.length === 2) {
        const entry = panel.pending.pts[0];
        const dir = panel.pending._auto.dir;
        const R = Math.abs(entry.p - panel.pending.pts[1].p) || panel.pending._auto.atrV;
        const t2 = panel.timeByIdx(Math.round(panel.iOfX(x)) + Math.max(6, Math.round(panel.view.bars / 8)));
        panel.pending.pts[1] = { t: t2, p: entry.p - dir * R };
        panel.pending.pts.push({ t: t2, p: entry.p + dir * 2 * R });
      }
    }
    if (panel.pending.pts.length >= def.pts + ((tool === 'long' || tool === 'short') ? 1 : 0)) {
      const d = { id: TM.uid(), type: tool, pts: panel.pending.pts, color: this.COLORS[tool] || '#3b82f6', width: 1.6, locked: false };
      if (tool === 'text') d.text = panel.pending._text || 'Text';
      panel.drawings.push(d);
      panel.selected = d;
      panel.pending = null;
      panel.saveDrawings();
      panel.tool = 'cursor';
      TM.bus.emit('tool');
      panel.invalidate();
    } else panel.invalidate();
    return true;
  },
  onMove(panel, x, y) {
    if (panel.pending) {
      const pt = this._point(panel, x, y);
      if (!pt) return;
      if (panel.pending.type === 'measure' || panel.pending.type === 'rect' || panel.pending.type === 'circle' || panel.pending.type === 'fib' || panel.pending.type === 'fibext') {
        if (panel.pending.pts.length === 1) panel.pending.pts.push(pt); else panel.pending.pts[1] = pt;
      } else if (panel.pending.type === 'brush') panel.pending.pts.push(pt);
      else if (panel.pending.type === 'trend' || panel.pending.type === 'ray') {
        if (panel.pending.pts.length === 1) panel.pending.pts.push(pt); else panel.pending.pts[1] = pt;
      } else if (panel.pending.pts.length >= 2) panel.pending.pts[panel.pending.pts.length - 1] = pt;
      panel.invalidate();
      return;
    }
    if (panel._selDrag) {
      const { d, pi, mode } = panel._selDrag;
      if (d.locked) return;
      const pt = this._point(panel, x, y); if (!pt) return;
      if (mode === 'anchor' && pi != null) d.pts[pi] = pt;
      else {
        const iNow = panel.iOfX(x), i0 = panel.iOfX(panel._dragStart.x);
        const dt = panel.timeByIdx(Math.round(iNow)) - panel.timeByIdx(Math.round(i0));
        const dp = pt.p - panel.pAtY(panel.mainPane(), panel._dragStart.y);
        d.pts = panel._dragStart.pts.map(p0 => ({ t: p0.t + dt, p: p0.p + dp }));
      }
      /* no saveDrawings() here: this fires on every pointermove — persistence
         happens once in onUp when the drag ends */
      panel.invalidate();
      return;
    }
    /* hover cursor for grabbable drawings */
    if (panel.tool === 'cursor') panel.over.style.cursor = this.hitTest(panel, x, y) ? 'move' : 'default';
  },
  onUp(panel, x, y, e) {
    if (panel.pending && panel.pending.type === 'measure') { panel.measure = panel.pending; panel.pending = null; panel.invalidate(); return; }
    if (panel.pending && panel.pending.type === 'brush') {
      if (panel.pending.pts.length > 2) {
        panel.drawings.push({ id: TM.uid(), type: 'brush', pts: panel.pending.pts, color: this.COLORS.brush, width: 2.5, locked: false });
        panel.saveDrawings();
      }
      panel.pending = null; panel.tool = 'cursor'; TM.bus.emit('tool'); panel.invalidate();
    }
    if (panel._selDrag) panel.saveDrawings();   /* persist the finished drag once */
    panel._selDrag = null; panel._dragStart = null;
    if (panel.over.hasPointerCapture && panel.over.hasPointerCapture(e.pointerId)) panel.over.releasePointerCapture(e.pointerId);
  },

  hitTest(panel, x, y) {
    const mp = panel.mainPane();
    for (let k = panel.drawings.length - 1; k >= 0; k--) {
      const d = panel.drawings[k];
      for (let pi = 0; pi < d.pts.length; pi++) {
        const px = this._px(panel, d.pts[pi]);
        if (Math.hypot(px.x - x, px.y - y) < 8) return { d, pi, mode: 'anchor' };
      }
      const pxs = d.pts.map(p => this._px(panel, p));
      let body = false;
      switch (d.type) {
        case 'hline': body = Math.abs(pxs[0].y - y) < 5; break;
        case 'vline': body = Math.abs(pxs[0].x - x) < 5; break;
        case 'trend': case 'ray': body = this._distSeg(x, y, pxs[0], pxs[1]) < 6; break;
        case 'rect': { const x1 = Math.min(pxs[0].x, pxs[1].x), x2 = Math.max(pxs[0].x, pxs[1].x); const y1 = Math.min(pxs[0].y, pxs[1].y), y2 = Math.max(pxs[0].y, pxs[1].y); body = x > x1 && x < x2 && y > y1 && y < y2; break; }
        case 'circle': { const cx = (pxs[0].x + pxs[1].x) / 2, cy = (pxs[0].y + pxs[1].y) / 2; const rx = Math.abs(pxs[1].x - pxs[0].x) / 2, ry = Math.abs(pxs[1].y - pxs[0].y) / 2; body = rx > 0 && ry > 0 && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1; break; }
        case 'fib': case 'fibext': case 'measure': { const x1 = Math.min(pxs[0].x, pxs[1].x), x2 = Math.max(pxs[0].x, pxs[1].x); const y1 = Math.min(pxs[0].y, pxs[1].y), y2 = Math.max(pxs[0].y, pxs[1].y); body = x > x1 && x < x2 && y > y1 && y < y2; break; }
        case 'channel': { const o = this._offset(pxs); body = this._distSeg(x, y, pxs[0], pxs[1]) < 6 || this._distSeg(x, y, { x: pxs[0].x + o.x, y: pxs[0].y + o.y }, { x: pxs[1].x + o.x, y: pxs[1].y + o.y }) < 6; break; }
        case 'pitchfork': body = this._distSeg(x, y, pxs[0], pxs[1]) < 6 || this._distSeg(x, y, pxs[0], pxs[2]) < 6; break;
        case 'text': body = Math.abs(pxs[0].x - x) < 40 && Math.abs(pxs[0].y - y) < 12; break;
        case 'brush': { for (let j = 1; j < pxs.length && !body; j++) body = this._distSeg(x, y, pxs[j - 1], pxs[j]) < 6; break; }
        case 'long': case 'short': {
          body = Math.abs(pxs[0].y - y) < 5 || Math.abs(pxs[1].y - y) < 5 || Math.abs(pxs[2].y - y) < 5 ||
            (x > pxs[0].x && x < pxs[1].x && y > Math.min(pxs[0].y, pxs[1].y) && y < Math.max(pxs[0].y, pxs[1].y)) ||
            (x > pxs[0].x && x < pxs[1].x && y > Math.min(pxs[0].y, pxs[2].y) && y < Math.max(pxs[0].y, pxs[2].y));
          break;
        }
      }
      if (body) return { d, pi: null, mode: 'move' };
    }
    return null;
  },
  _distSeg(x, y, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy;
    if (!L2) return Math.hypot(x - a.x, y - a.y);
    let t = ((x - a.x) * dx + (y - a.y) * dy) / L2;
    t = TM.clamp(t, 0, 1);
    return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
  },
  _offset(pxs) {
    const dx = pxs[1].x - pxs[0].x, dy = pxs[1].y - pxs[0].y;
    const L2 = dx * dx + dy * dy || 1;
    const t = TM.clamp(((pxs[2].x - pxs[0].x) * dx + (pxs[2].y - pxs[0].y) * dy) / L2, 0, 1);
    return { x: pxs[2].x - (pxs[0].x + t * dx), y: pxs[2].y - (pxs[0].y + t * dy) };
  },

  _line(ctx, a, b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); },
  _drawShape(ctx, panel, d, preview) {
    const pal = panel._chartPal();
    const pxs = d.pts.map(p => this._px(panel, p));
    if (pxs.some(p => p.x == null)) return;
    ctx.save();
    ctx.strokeStyle = d.color; ctx.fillStyle = this.hexA2(d.color, 0.14);
    ctx.lineWidth = d.width || 1.6;
    if (preview) { ctx.setLineDash([5, 4]); ctx.globalAlpha = 0.85; }
    switch (d.type) {
      case 'trend': if (pxs.length >= 2) this._line(ctx, pxs[0], pxs[1]); break;
      case 'ray': {
        if (pxs.length < 2) break;
        const dx = pxs[1].x - pxs[0].x, dy = pxs[1].y - pxs[0].y;
        const k = dx === 0 ? 1000 : (panel.W - panel.axW - pxs[0].x) / dx;
        this._line(ctx, pxs[0], { x: pxs[0].x + dx * Math.max(1, k), y: pxs[0].y + dy * Math.max(1, k) });
        break;
      }
      case 'hline': this._line(ctx, { x: 0, y: pxs[0].y }, { x: panel.W - panel.axW, y: pxs[0].y });
        ctx.fillStyle = d.color; ctx.font = '700 9.5px system-ui'; ctx.textAlign = 'left';
        ctx.fillText(TM.fmt.price(d.pts[0].p, panel.meta.digits), 6, pxs[0].y - 4);
        break;
      case 'vline': this._line(ctx, { x: pxs[0].x, y: 0 }, { x: pxs[0].x, y: panel.plotH }); break;
      case 'rect': {
        if (pxs.length < 2) break;
        const x1 = Math.min(pxs[0].x, pxs[1].x), x2 = Math.max(pxs[0].x, pxs[1].x);
        const y1 = Math.min(pxs[0].y, pxs[1].y), y2 = Math.max(pxs[0].y, pxs[1].y);
        ctx.fillRect(x1, y1, x2 - x1, y2 - y1); ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
        break;
      }
      case 'circle': {
        if (pxs.length < 2) break;
        ctx.beginPath();
        ctx.ellipse((pxs[0].x + pxs[1].x) / 2, (pxs[0].y + pxs[1].y) / 2, Math.abs(pxs[1].x - pxs[0].x) / 2, Math.abs(pxs[1].y - pxs[0].y) / 2, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        break;
      }
      case 'channel': {
        if (pxs.length < 2) break;
        const o = pxs.length > 2 ? this._offset(pxs) : { x: 0, y: 40 };
        this._line(ctx, pxs[0], pxs[1]);
        this._line(ctx, { x: pxs[0].x + o.x, y: pxs[0].y + o.y }, { x: pxs[1].x + o.x, y: pxs[1].y + o.y });
        ctx.beginPath();
        ctx.moveTo(pxs[0].x, pxs[0].y); ctx.lineTo(pxs[1].x, pxs[1].y);
        ctx.lineTo(pxs[1].x + o.x, pxs[1].y + o.y); ctx.lineTo(pxs[0].x + o.x, pxs[0].y + o.y);
        ctx.closePath(); ctx.fill();
        break;
      }
      case 'pitchfork': {
        if (pxs.length < 3) break;
        const mid = { x: (pxs[1].x + pxs[2].x) / 2, y: (pxs[1].y + pxs[2].y) / 2 };
        ctx.lineWidth = 1.4;
        this._line(ctx, pxs[0], pxs[1]);
        this._line(ctx, pxs[0], pxs[2]);
        const dx = mid.x - pxs[0].x, dy = mid.y - pxs[0].y;
        const k = dx === 0 ? 100 : (panel.W - panel.axW - pxs[0].x) / dx;
        this._line(ctx, pxs[0], { x: pxs[0].x + dx * Math.max(1, k), y: pxs[0].y + dy * Math.max(1, k) });
        break;
      }
      case 'fib': case 'fibext': {
        if (pxs.length < 2) break;
        const levels = d.type === 'fib' ? this.FIB_LEVELS : this.FIB_EXT;
        const p1 = d.pts[0].p, p2 = d.pts[1].p;
        const x1 = pxs[0].x, x2 = pxs[1].x, xl = Math.min(x1, x2), xr = Math.max(x1, x2);
        ctx.font = '600 9.5px system-ui'; ctx.textAlign = 'left';
        let prevY = null, prevLv = null;
        const lvls = d.type === 'fib' ? levels.map(l => ({ l, p: p1 + (p2 - p1) * l })) : levels.map(l => ({ l, p: p2 + (p2 - p1) * l }));
        for (const { l, p } of lvls) {
          const y = panel.yP(panel.mainPane(), p);
          if (prevY != null && d.type === 'fib') {
            ctx.fillStyle = this.hexA2(l > prevLv && l > 0.5 && l < 1 ? '#ef5350' : '#3b82f6', 0.06);
            ctx.fillRect(xl, Math.min(y, prevY), xr - xl, Math.abs(y - prevY));
          }
          ctx.strokeStyle = this.hexA2(d.color, l === 0 || l === 1 ? 1 : 0.75);
          this._line(ctx, { x: xl, y }, { x: xr, y });
          ctx.fillStyle = d.color;
          ctx.fillText(l.toFixed(3) + ' — ' + TM.fmt.price(p, panel.meta.digits), xl + 4, y - 3);
          prevY = y; prevLv = l;
        }
        break;
      }
      case 'text': {
        ctx.fillStyle = d.color; ctx.font = '700 12px system-ui'; ctx.textAlign = 'left';
        ctx.fillText(d.text || 'Text', pxs[0].x + 4, pxs[0].y + 4);
        break;
      }
      case 'brush': {
        ctx.lineWidth = d.width || 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.beginPath();
        pxs.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.stroke();
        break;
      }
      case 'measure': {
        if (pxs.length < 2) break;
        const a = d.pts[0], b = d.pts[1];
        const x1 = pxs[0].x, x2 = pxs[1].x, y1 = pxs[0].y, y2 = pxs[1].y;
        ctx.fillStyle = this.hexA2('#f5a623', 0.10);
        ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
        ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
        const dp = b.p - a.p, dpct = (b.p / a.p - 1) * 100;
        const bars = Math.round((b.t - a.t) / panel.tfMs);
        const dur = Math.round((b.t - a.t) / 60000);
        const durTxt = dur >= 1440 ? (dur / 1440).toFixed(1) + 'd' : dur >= 60 ? (dur / 60).toFixed(1) + 'h' : dur + 'm';
        const txt = (dp >= 0 ? '+' : '') + TM.fmt.price(dp, panel.meta.digits) + ' (' + TM.fmt.pct(dpct) + ')  |  ' + bars + ' ' + TM.t('st_bars') + '  ·  ' + durTxt;
        ctx.font = '700 11px system-ui';
        const tw = ctx.measureText(txt).width + 12;
        const cx = (Math.min(x1, x2) + Math.max(x1, x2)) / 2, cy = Math.min(y1, y2) - 8;
        ctx.fillStyle = '#f5a623';
        ctx.fillRect(TM.clamp(cx - tw / 2, 0, panel.W - tw), cy - 14, tw, 20);
        ctx.fillStyle = '#0b0e14'; ctx.textAlign = 'center';
        ctx.fillText(txt, TM.clamp(cx, tw / 2, panel.W - tw / 2), cy);
        break;
      }
      case 'long': case 'short': {
        if (pxs.length < 3) break;
        const dir = d.type === 'long' ? 1 : -1;
        const entry = pxs[0], sl = pxs[1], tp = pxs[2];
        const x2 = Math.max(entry.x + 30, sl.x);
        const box = (ya, yb, col) => {
          ctx.fillStyle = this.hexA2(col, 0.16);
          ctx.fillRect(entry.x, Math.min(ya, yb), x2 - entry.x, Math.abs(yb - ya));
          ctx.strokeStyle = this.hexA2(col, 0.7);
          ctx.strokeRect(entry.x, Math.min(ya, yb), x2 - entry.x, Math.abs(yb - ya));
        };
        box(entry.y, sl.y, pal.down);
        box(entry.y, tp.y, pal.up);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = pal.accent; this._line(ctx, { x: entry.x - 10, y: entry.y }, { x: x2, y: entry.y });
        ctx.strokeStyle = pal.down; this._line(ctx, { x: entry.x, y: sl.y }, { x: x2, y: sl.y });
        ctx.strokeStyle = pal.up; this._line(ctx, { x: entry.x, y: tp.y }, { x: x2, y: tp.y });
        const R = Math.abs(entry.y - sl.y), RR = Math.abs(tp.y - entry.y);
        ctx.fillStyle = pal.dim; ctx.font = '700 9.5px system-ui'; ctx.textAlign = 'left';
        ctx.fillText('ENTRY ' + TM.fmt.price(d.pts[0].p, panel.meta.digits), entry.x + 3, entry.y - 4);
        ctx.fillStyle = pal.down; ctx.fillText('SL ' + TM.fmt.price(d.pts[1].p, panel.meta.digits), entry.x + 3, Math.max(sl.y, entry.y) + 11);
        ctx.fillStyle = pal.up; ctx.fillText('TP ' + TM.fmt.price(d.pts[2].p, panel.meta.digits), entry.x + 3, Math.min(tp.y, entry.y) - 4);
        ctx.fillStyle = pal.warn;
        ctx.fillText('R:R 1 : ' + (RR / Math.max(1, R)).toFixed(1), x2 - 70, entry.y - 4);
        break;
      }
    }
    ctx.restore();
  },
  hexA2(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  },

  render(panel, ctx) {
    if (PRICE_TYPES.includes(panel.type)) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, panel.W - panel.axW, panel.plotH); ctx.clip();
    for (const d of panel.drawings) this._drawShape(ctx, panel, d, false);
    if (panel.measure) this._drawShape(ctx, panel, panel.measure, false);
    ctx.restore();
  },
  renderOverlay(panel, ctx) {
    if (PRICE_TYPES.includes(panel.type)) return;
    if (panel.pending) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, panel.W - panel.axW, panel.plotH); ctx.clip();
      const tmp = panel.pending.type === 'brush' || panel.pending.type === 'measure'
        ? panel.pending
        : { type: panel.pending.type, pts: panel.pending.pts, color: this.COLORS[panel.pending.type] || '#3b82f6', width: 1.6 };
      this._drawShape(ctx, panel, tmp, true);
      ctx.restore();
      /* anchor hint */
      for (const pt of panel.pending.pts) {
        const px = this._px(panel, pt);
        ctx.fillStyle = '#3b82f6'; ctx.beginPath(); ctx.arc(px.x, px.y, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (panel.selected) {
      const d = panel.selected;
      ctx.save();
      for (const pt of d.pts) {
        const px = this._px(panel, pt);
        ctx.fillStyle = panel._chartPal().panel; ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px.x, px.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  },
  _textPrompt(panel, pt) {
    const inp = TM.el('input', { style: 'position:fixed;z-index:700;width:200px;background:var(--panel2);border:1px solid var(--accent);border-radius:6px;padding:6px 8px;outline:none;color:var(--text)', placeholder: 'Text + Enter' });
    document.body.appendChild(inp);
    const r = panel.over.getBoundingClientRect();
    const px = this._px(panel, pt);
    inp.style.left = TM.clamp(r.left + px.x, 8, innerWidth - 210) + 'px';
    inp.style.top = TM.clamp(r.top + px.y - 12, 8, innerHeight - 40) + 'px';
    setTimeout(() => inp.focus(), 30);
    const commit = () => {
      const v = inp.value.trim();
      if (v) {
        panel.drawings.push({ id: TM.uid(), type: 'text', pts: [pt], color: this.COLORS.text, width: 1, locked: false, text: v });
        panel.saveDrawings(); panel.invalidate();
      }
      inp.remove();
      panel.tool = 'cursor'; TM.bus.emit('tool');
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { inp.remove(); panel.tool = 'cursor'; TM.bus.emit('tool'); } });
    inp.addEventListener('blur', commit);
  },
  deleteSelected(panel) {
    if (!panel.selected) return;
    panel.drawings = panel.drawings.filter(d => d !== panel.selected);
    panel.selected = null; panel.saveDrawings(); panel.invalidate();
    TM.toast(TM.t('drawing_deleted'), 'info', 2200);
  },
  clearAll(panel) {
    panel.drawings = []; panel.selected = null; panel.saveDrawings(); panel.invalidate();
    TM.toast(TM.t('drawings_cleared'), 'info', 2200);
  },
  toggleLockAll(panel) {
    const anyUnlocked = panel.drawings.some(d => !d.locked);
    panel.drawings.forEach(d => { d.locked = anyUnlocked; });
    panel.saveDrawings(); panel.invalidate();
    TM.toast(TM.t('draw_locked'), 'info', 2000);
  }
};
