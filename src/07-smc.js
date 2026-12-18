/* ============================================================
   TRADEMASTER PRO — smc.js
   Smart Money Concepts: swings, BOS/CHoCH, order blocks, FVG,
   liquidity sweeps, equal highs/lows, premium/discount, S/R.
   Non-repainting: uses closed candles only.
   ============================================================ */
TM.smc = {
  /* fewer drawing layers by default on phones (saved choices still win) */
  cfg: TM.store.get('smcCfg', Object.assign({ bos: true, ob: true, fvg: true, sweep: true, eqh: true, pd: false, sr: true, zigzag: true, supply: true },
    Math.min(innerWidth, innerHeight) <= 640 ? { fvg: false, eqh: false, zigzag: false } : {})),
  setCfg(k, v) { TM.smc.cfg[k] = v; TM.store.set('smcCfg', TM.smc.cfg); TM.bus.emit('smcCfg'); },

  compute(panel) {
    const data = panel.data;
    if (!data || data.length < 30 || PRICE_TYPES.includes(panel.type)) return null;
    const atrs = atrArr(data, 14);
    const aNow = atrs[atrs.length - 1] || (data[data.length - 1].h - data[data.length - 1].l) || 1;
    /* --- swings (fractal pivots) --- */
    const pivots = (L, R) => {
      const out = [];
      for (let i = L; i < data.length - R; i++) {
        let isH = true, isL = true;
        for (let j = i - L; j <= i + R; j++) {
          if (j === i) continue;
          if (data[j].h >= data[i].h) isH = false;
          if (data[j].l <= data[i].l) isL = false;
        }
        if (isH) out.push({ i, t: data[i].t, p: data[i].h, type: 'H' });
        if (isL) out.push({ i, t: data[i].t, p: data[i].l, type: 'L' });
      }
      return out;
    };
    const minor = pivots(3, 3);
    const major = pivots(5, 5);
    /* --- structure: BOS / CHoCH --- */
    const events = [];
    let trend = 0, lastSH = null, lastSL = null;
    let mi = 0;
    const sorted = minor.slice().sort((a, b) => a.i - b.i);
    for (let i = 0; i < data.length; i++) {
      while (mi < sorted.length && sorted[mi].i + 3 <= i) {
        const pv = sorted[mi];
        if (pv.type === 'H' && (lastSH == null || pv.p > lastSH.p || pv.i > lastSH.i)) lastSH = pv;
        if (pv.type === 'L' && (lastSL == null || pv.p < lastSL.p || pv.i > lastSL.i)) lastSL = pv;
        mi++;
      }
      const c = data[i].c;
      if (lastSH && c > lastSH.p) {
        events.push({ kind: trend === -1 ? 'CHoCH' : 'BOS', dir: 1, t1: lastSH.t, t2: data[i].t, price: lastSH.p, i });
        trend = 1; lastSH = null;
      }
      if (lastSL && c < lastSL.p) {
        events.push({ kind: trend === 1 ? 'CHoCH' : 'BOS', dir: -1, t1: lastSL.t, t2: data[i].t, price: lastSL.p, i });
        trend = -1; lastSL = null;
      }
    }
    const structureTrend = trend;
    /* --- order blocks --- */
    const obs = [];
    for (const ev of events.slice(-10)) {
      let found = null;
      for (let j = ev.i - 1; j >= Math.max(0, ev.i - 12); j--) {
        const k = data[j];
        if (ev.dir === 1 && k.c < k.o) { found = j; break; }
        if (ev.dir === -1 && k.c > k.o) { found = j; break; }
      }
      if (found == null) continue;
      const ob = data[found];
      const zone = { dir: ev.dir, top: ob.h, bot: ob.l, t1: ob.t, t2: data[ev.i].t, mitigated: false, price: ob.c };
      for (let j = ev.i + 1; j < data.length; j++) {
        if (ev.dir === 1 && data[j].c < zone.bot) { zone.mitigated = true; zone.t2 = data[j].t; break; }
        if (ev.dir === -1 && data[j].c > zone.top) { zone.mitigated = true; zone.t2 = data[j].t; break; }
        zone.t2 = data[j].t;
      }
      obs.push(zone);
    }
    /* --- fair value gaps --- */
    const fvgs = [];
    for (let i = 2; i < data.length; i++) {
      const gapUp = data[i].l - data[i - 2].h;
      const gapDn = data[i - 2].l - data[i].h;
      const minGap = aNow * 0.12;
      if (gapUp > minGap) fvgs.push({ dir: 1, top: data[i].l, bot: data[i - 2].h, t1: data[i - 1].t, t2: data[i].t });
      else if (gapDn > minGap) fvgs.push({ dir: -1, top: data[i - 2].l, bot: data[i].h, t1: data[i - 1].t, t2: data[i].t });
    }
    const fvgsOpen = [];
    for (const g of fvgs.slice(-40)) {
      let filled = false;
      const gi = panel.idxByTime ? panel.idxByTime(g.t2) : null;
      for (let j = (gi == null ? 0 : gi) + 1; j < data.length; j++) {
        if (g.dir === 1 && data[j].l <= g.bot) { filled = true; break; }
        if (g.dir === -1 && data[j].h >= g.top) { filled = true; break; }
        g.t2 = data[j].t;
      }
      if (!filled) fvgsOpen.push(g);
    }
    const fvgsKeep = fvgsOpen.slice(-10);
    /* --- liquidity sweeps --- */
    const sweeps = [];
    const mH = major.filter(p => p.type === 'H'), mL = major.filter(p => p.type === 'L');
    for (const pv of mH.slice(-14)) {
      for (let j = pv.i + 5; j < Math.min(data.length, pv.i + 40); j++) {
        if (data[j].h > pv.p && data[j].c < pv.p) { sweeps.push({ t: data[j].t, p: pv.p, dir: 1 }); break; }
      }
    }
    for (const pv of mL.slice(-14)) {
      for (let j = pv.i + 5; j < Math.min(data.length, pv.i + 40); j++) {
        if (data[j].l < pv.p && data[j].c > pv.p) { sweeps.push({ t: data[j].t, p: pv.p, dir: -1 }); break; }
      }
    }
    /* --- equal highs / lows --- */
    const eqs = [];
    const used = new Set();
    for (const list of [mH, mL]) {
      for (let a = 0; a < list.length; a++) {
        for (let b = a + 1; b < list.length; b++) {
          if (used.has(a) || used.has(b)) continue;
          if (Math.abs(list[a].p - list[b].p) <= aNow * 0.14) {
            eqs.push({ type: list[a].type === 'H' ? 'EQH' : 'EQL', t1: list[a].t, t2: list[b].t, p: (list[a].p + list[b].p) / 2 });
            used.add(a); used.add(b);
          }
        }
      }
    }
    /* --- premium / discount from dominant range --- */
    let zones = null;
    {
      const from = Math.max(0, data.length - 150);
      let hh = -Infinity, ll = Infinity, t1 = data[from].t;
      for (let i = from; i < data.length; i++) { hh = Math.max(hh, data[i].h); ll = Math.min(ll, data[i].l); }
      const mid = (hh + ll) / 2;
      zones = { t1, t2: data[data.length - 1].t, hh, ll, mid };
    }
    /* --- support & resistance clusters --- */
    const srs = [];
    {
      const pts = major.slice(-40);
      const cl = 0.3 * aNow;
      const clusters = [];
      for (const pv of pts) {
        const c = clusters.find(cc => Math.abs(cc.p - pv.p) < cl);
        if (c) { c.n++; c.p = (c.p * (c.n - 1) + pv.p) / c.n; c.t2 = pv.t; }
        else clusters.push({ p: pv.p, n: 1, t1: pv.t, t2: pv.t, type: pv.type });
      }
      clusters.filter(c => c.n >= 2).slice(-6).forEach(c => srs.push(c));
    }
    /* --- zigzag --- */
    const zig = [];
    {
      const mp = major.slice().sort((a, b) => a.i - b.i);
      let last = null;
      for (const pv of mp) {
        if (last && last.type === pv.type) {
          if ((pv.type === 'H' && pv.p > last.p) || (pv.type === 'L' && pv.p < last.p)) zig[zig.length - 1] = pv;
        } else { zig.push(pv); last = pv; }
      }
    }
    return { events: events.slice(-8), obs: obs.slice(-8), fvgs: fvgsKeep, sweeps: sweeps.slice(-8), eqs: eqs.slice(-6), zones, srs, zig, trend: structureTrend, aNow, pivots: minor.slice(-30) };
  },

  /* ------- rendering ------- */
  renderUnder(panel, ctx) {
    const cfg = TM.smc.cfg;
    if (!panel.smc) return;
    const pal = panel._chartPal();
    const mp = panel.mainPane();
    const rd = panel.getRData();
    const data = panel.data;
    const time2x = (t) => panel.xOfTime(t);
    const xL = 0, xR = panel.W - panel.axW;
    const rect = (t1, t2, top, bot, fill, border, label, labelCol) => {
      let x1 = time2x(t1), x2 = time2x(t2);
      if (x1 == null || x2 == null) return;
      if (t2 >= data[data.length - 1].t) x2 = xR;
      if (x2 < 0 || x1 > xR) return;
      const y1 = panel.yP(mp, top), y2 = panel.yP(mp, bot);
      const h = Math.max(1.5, y2 - y1);
      ctx.fillStyle = fill;
      ctx.fillRect(Math.max(xL, x1), y1, Math.min(x2, xR) - Math.max(xL, x1), h);
      ctx.strokeStyle = border; ctx.lineWidth = 1;
      ctx.strokeRect(Math.max(xL, x1), y1, Math.min(x2, xR) - Math.max(xL, x1), h);
      if (label && x2 > 40) {
        ctx.fillStyle = labelCol; ctx.font = '700 9px system-ui'; ctx.textAlign = 'left';
        ctx.fillText(label, Math.max(xL, x1) + 4, y1 - 3 > mp.y ? y1 - 3 : y1 + 10);
      }
    };
    if (cfg.ob) for (const z of panel.smc.obs) {
      const a = z.mitigated ? 0.05 : 0.13;
      const lbl = cfg.supply ? (z.dir === 1 ? 'DEMAND' : 'SUPPLY') : (z.dir === 1 ? 'OB+' : 'OB−');
      rect(z.t1, z.t2, z.top, z.bot,
        z.dir === 1 ? panel.hexA(pal.up, a) : panel.hexA(pal.down, a),
        z.dir === 1 ? panel.hexA(pal.up, 0.5) : panel.hexA(pal.down, 0.5),
        lbl, z.dir === 1 ? pal.up : pal.down);
    }
    if (cfg.supply && cfg.ob) {
      /* supply/demand = extended order blocks (same source, alternate label) */
    }
    if (cfg.fvg) for (const g of panel.smc.fvgs) {
      rect(g.t1, g.t2, g.top, g.bot,
        g.dir === 1 ? panel.hexA(pal.accent, 0.10) : panel.hexA(pal.purple, 0.10),
        g.dir === 1 ? panel.hexA(pal.accent, 0.45) : panel.hexA(pal.purple, 0.45),
        g.dir === 1 ? 'FVG↑' : 'FVG↓', g.dir === 1 ? pal.accent : pal.purple);
    }
    if (cfg.pd && panel.smc.zones) {
      const z = panel.smc.zones;
      rect(z.t1, z.t2, z.hh, z.mid, panel.hexA(pal.down, 0.05), panel.hexA(pal.down, 0.25), 'PREMIUM', pal.down);
      rect(z.t1, z.t2, z.mid, z.ll, panel.hexA(pal.up, 0.05), panel.hexA(pal.up, 0.25), 'DISCOUNT', pal.up);
    }
  },

  renderOver(panel, ctx) {
    const cfg = TM.smc.cfg;
    if (!panel.smc) return;
    const pal = panel._chartPal();
    const mp = panel.mainPane();
    const smc = panel.smc;
    const xR = panel.W - panel.axW;
    ctx.save();
    ctx.font = '700 9px system-ui';
    if (cfg.bos) for (const ev of smc.events) {
      const x1 = panel.xOfTime(ev.t1), x2 = panel.xOfTime(ev.t2);
      if (x1 == null || x2 == null) continue;
      const y = panel.yP(mp, ev.price);
      const col = ev.kind === 'CHoCH' ? pal.warn : (ev.dir === 1 ? pal.accent : pal.purple);
      ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(Math.min(x2, xR), y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.fillText(ev.kind + (ev.dir === 1 ? ' ▲' : ' ▼'), Math.min(x2, xR) + 3, y + 3);
    }
    if (cfg.sweep) for (const s of smc.sweeps) {
      const x = panel.xOfTime(s.t);
      if (x == null || x < 0 || x > xR) continue;
      const y = panel.yP(mp, s.p);
      ctx.fillStyle = pal.warn;
      ctx.beginPath(); ctx.moveTo(x, y + (s.dir === 1 ? -8 : 8)); ctx.lineTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.closePath(); ctx.fill();
      ctx.fillText('SWEEP', x - 14, y + (s.dir === 1 ? -11 : 16));
    }
    if (cfg.eqh) for (const e of smc.eqs) {
      const x1 = panel.xOfTime(e.t1), x2 = panel.xOfTime(e.t2);
      if (x1 == null || x2 == null) continue;
      const y = panel.yP(mp, e.p);
      ctx.strokeStyle = panel.hexA(pal.text, 0.5); ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(Math.min(x2, xR), y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = pal.faint; ctx.fillText(e.type, Math.min(x2, xR) - 26, y - 3);
    }
    if (cfg.sr) for (const s of smc.srs) {
      const y = panel.yP(mp, s.p);
      if (y < mp.y || y > mp.y + mp.h) continue;
      ctx.strokeStyle = panel.hexA(pal.faint, 0.55); ctx.lineWidth = 1; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(xR, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = pal.faint; ctx.textAlign = 'right';
      ctx.fillText((s.type === 'H' ? 'R' : 'S') + ' ×' + s.n, xR - 4, y - 3);
      ctx.textAlign = 'left';
    }
    if (cfg.zigzag && smc.zig.length > 1) {
      ctx.strokeStyle = panel.hexA(pal.text, 0.35); ctx.lineWidth = 1;
      ctx.beginPath();
      let st = false;
      for (const pv of smc.zig) {
        const x = panel.xOfTime(pv.t), y = panel.yP(mp, pv.p);
        if (x == null) continue;
        if (!st) { ctx.moveTo(x, y); st = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
};
