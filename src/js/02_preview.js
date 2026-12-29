'use strict';
/* ==========================================================================
   Effekt-Vorschau im Artikeldetail (kategorieabhängig, pausierbar, statisch
   bei prefers-reduced-motion)
   ========================================================================== */
class PreviewStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.w = 1; this.h = 1; this.dpr = 1; this.u = 1;
    this.active = false; this.paused = false; this.reduced = false;
    this.item = null; this.mode = 'Batterie'; this.pal = PALETTES.gold; this.cols = PALETTES.gold.map(hexToRgb);
    this.particles = []; this.shells = []; this.flashes = []; this.rings = []; this.stars = [];
    this.timer = 0; this.time = 0; this.phase = 0; this.cycle = 0; this.acc = 0; this.last = 0; this.raf = 0; this.maxParticles = 520;
    this.frame = this.frame.bind(this);
    if (!this.ctx) return;
    this.makeStars();
    this.bindResizeObserver();
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (!this.active) return; const before = this.w + 'x' + this.h; this.resize(); if (before !== this.w + 'x' + this.h) { if (this.reduced) this.drawStatic(); else if (this.paused) this.render(); } }, 140); }, { passive: true });
  }
  resize() {
    if (!this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    this.w = w; this.h = h; this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.u = Math.min(w, h) / 380;
    this.maxParticles = w < 420 ? 380 : 540;
    if (this.ctx) this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
  makeStars() {
    const rnd = mulberry32(4242);
    this.stars = [];
    for (let i = 0; i < 34; i++) this.stars.push({ x: rnd(), y: rnd() * 0.78, r: 0.4 + rnd() * 1.1, a: 0.18 + rnd() * 0.55, sp: 0.6 + rnd() * 1.6, ph: rnd() * 6.28, c: rnd() < 0.2 ? '#7dd3fc' : (rnd() < 0.25 ? '#ffe3a3' : '#ffffff') });
  }
  bindResizeObserver() {
    if (!('ResizeObserver' in window) || !this.canvas) return;
    if (this._ro) this._ro.disconnect();
    this._ro = new ResizeObserver(() => {
      if (!this.active) return;
      const r = this.canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height));
      if (nw === this.w && nh === this.h) return;
      this.resize();
      if (this.reduced) this.drawStatic(); else if (this.paused) this.render();
    });
    this._ro.observe(this.canvas);
  }
  setItem(item) {
    this.item = item;
    this.mode = item.category || 'Batterie';
    this.pal = paletteFor(item);
    this.cols = this.pal.map(hexToRgb);
    this.reset();
    if (this.ctx) { this.resize(); this.makeStars(); }
    if (!this.active) return;
    if (this.reduced) this.drawStatic();
    else if (this.paused) this.render();
    else { this.last = performance.now(); this.startLoop(); }
  }
  setActive(active) {
    this.active = !!active;
    if (!this.active) { this.stopLoop(); return; }
    if (this.ctx) { this.resize(); this.makeStars(); }
    if (this.reduced) { this.stopLoop(); this.drawStatic(); }
    else if (this.paused) { this.stopLoop(); this.render(); }
    else { this.last = performance.now(); this.startLoop(); }
  }
  setReduced(v) {
    this.reduced = !!v;
    if (!this.active) return;
    if (this.reduced) { this.stopLoop(); this.drawStatic(); }
    else { this.reset(); this.paused = false; this.last = performance.now(); this.startLoop(); }
  }
  setPaused(v) {
    this.paused = !!v;
    if (!this.active || this.reduced) return;
    if (this.paused) { this.stopLoop(); this.render(); }
    else { this.last = performance.now(); this.startLoop(); }
  }
  startLoop() {
    if (!this.ctx || !this.active || this.paused || this.reduced) return;
    if (this.raf) return;
    this.raf = requestAnimationFrame(this.frame);
  }
  stopLoop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  frame(now) {
    if (!this.active || this.paused || this.reduced) { this.raf = 0; return; }
    if (this.canvas && this.canvas.clientWidth > 1 && Math.abs(this.canvas.clientWidth - this.w) > 1) this.resize();
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(dt, 0.04);
    this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.frame);
  }
  reset() {
    this.particles = []; this.shells = []; this.flashes = []; this.rings = [];
    this.timer = this.mode === 'Römische Lichter' ? 0.18 : 0.22;
    this.time = 0; this.phase = 0; this.cycle = 0; this.acc = 0;
  }
  addP(x, y, vx, vy, life, size, rgb, gravity, drag, opts) {
    const p = { x, y, px: x, py: y, vx, vy, life, maxLife: life, size, c: rgb, gravity, drag, tw: false, twF: 18, twP: 0, pop: false };
    if (opts) { p.tw = !!opts.tw; if (opts.twF) p.twF = opts.twF; if (opts.twP) p.twP = opts.twP; p.pop = !!opts.pop; }
    this.particles.push(p);
    return p;
  }
  emitBurst(x, y, count, opts) {
    opts = opts || {};
    const u = this.u;
    const kind = opts.kind || 'peony';
    const rawGold = PALETTES.gold.map(hexToRgb);
    const primary = kind === 'willow' ? rawGold[1] : (opts.primary || this.cols[0]);
    const secondary = kind === 'willow' ? rawGold[0] : (this.cols[1] || primary);
    const accent = kind === 'willow' ? rawGold[2] : (this.cols[2] || secondary);
    const white = [255, 250, 240];
    const room = this.maxParticles - this.particles.length;
    if (room < 8) return;
    const n = Math.min(count, room);
    let gravity = 34 * u, drag = 0.98, lifeMin = 0.9, lifeVar = 0.7, speedMin = 62, speedVar = 96;
    if (kind === 'ring') { gravity = 28 * u; drag = 0.984; lifeMin = 0.95; lifeVar = 0.45; speedMin = 104; speedVar = 14; }
    else if (kind === 'willow') { gravity = 66 * u; drag = 0.988; lifeMin = 1.45; lifeVar = 0.75; speedMin = 38; speedVar = 72; }
    else if (kind === 'chrysanthemum') { gravity = 40 * u; drag = 0.975; lifeMin = 1.0; lifeVar = 0.7; speedMin = 72; speedVar = 86; }
    else if (kind === 'crackle') { gravity = 48 * u; drag = 0.975; lifeMin = 0.4; lifeVar = 0.45; speedMin = 42; speedVar = 92; }
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      let angle, speed;
      if (kind === 'ring' && i < n * 0.8) {
        angle = baseAngle + (i / (n * 0.8)) * Math.PI * 2 + (Math.random() - 0.5) * 0.05;
        speed = (speedMin + Math.random() * speedVar) * u;
      } else {
        angle = Math.random() * Math.PI * 2;
        speed = (speedMin + Math.sqrt(Math.random()) * speedVar + Math.random() * 10) * u;
      }
      const cr = Math.random();
      const rgb = kind === 'crackle' ? (cr < 0.55 ? accent : (cr < 0.85 ? secondary : white)) : (cr < 0.7 ? primary : (cr < 0.9 ? secondary : (cr < 0.96 ? accent : white)));
      const size = (kind === 'willow' ? 1.35 : 1.0) + Math.random() * (kind === 'crackle' ? 0.8 : 1.0);
      const tw = kind === 'crackle' ? true : (kind === 'chrysanthemum' ? Math.random() < 0.4 : Math.random() < 0.22);
      this.addP(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, lifeMin + Math.random() * lifeVar, size * u * 1.08, rgb, gravity, drag, { tw, twF: 18 + Math.random() * 16, twP: Math.random() * 6.28 });
    }
    // Zentrum
    const inner = Math.min(8, Math.max(0, this.maxParticles - this.particles.length));
    for (let i = 0; i < inner; i++) {
      const a = Math.random() * 6.283, sp = (14 + Math.random() * 46) * u;
      this.addP(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.35 + Math.random() * 0.55, 1.0 * u, white, 20 * u, 0.97, { tw: true, twF: 25 + Math.random() * 10, twP: Math.random() * 6.28 });
    }
    this.flashes.push({ x, y, r: 64 * u, life: 0.28, max: 0.28, c: hexToRgb(primary) });
  }
  launchShell(opts) {
    const u = this.u;
    const o = opts || {};
    const x0 = this.w * (o.x0 == null ? 0.5 : o.x0), y0 = this.h * (o.y0 == null ? 0.87 : o.y0);
    const flight = o.flight || 0.55;
    const tx = this.w * (o.tx == null ? 0.5 : o.tx), ty = this.h * (o.ty == null ? 0.32 : o.ty);
    const rgb = hexToRgb(o.primary || this.pal[0]);
    this.shells.push({ x: x0, y: y0, px: x0, py: y0, vx: (tx - x0) / flight, vy: (ty - y0) / flight, ty, age: 0, flight, kind: o.kind || 'peony', count: o.count || 68, primary: o.primary || this.pal[0], rgb, trail: 0 });
  }
  emitContinuous(dt) {
    const u = this.u, mode = this.mode;
    const room = this.maxParticles - this.particles.length;
    if (room < 10) { this.acc = 0; return; }
    let rate = 95;
    if (mode === 'Jugendfeuerwerk') rate = 112;
    if (mode === 'Bodenfeuerwerk') rate = 96;
    this.acc += rate * dt;
    let n = Math.min(Math.floor(this.acc), room);
    this.acc -= Math.floor(this.acc);
    const cols = this.cols, white = [255, 248, 235];
    if (mode === 'Fontäne') {
      const x0 = this.w * 0.5, y0 = this.h * 0.80;
      for (let i = 0; i < n; i++) {
        const a = (Math.random() - 0.5) * 1.12;
        const sp = (145 + Math.random() * 190) * u;
        const col = Math.random() < 0.7 ? cols[0] : (Math.random() < 0.55 ? cols[1] : (Math.random() < 0.6 ? cols[2] : white));
        this.addP(x0 + (Math.random() - 0.5) * 9 * u, y0, Math.sin(a) * sp + (Math.random() - 0.5) * 26 * u, -Math.cos(a) * sp, 0.7 + Math.random() * 0.7, (1.0 + Math.random() * 1.25) * u, col, 275 * u, 0.992, { tw: Math.random() < 0.28, twF: 22 + Math.random() * 12, twP: Math.random() * 6.28 });
      }
    } else if (mode === 'Jugendfeuerwerk') {
      const tx = this.w * 0.6, ty = this.h * 0.4;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, sp = (12 + Math.random() * 92) * u;
        const r = Math.random();
        const col = r < 0.5 ? cols[0] : (r < 0.76 ? cols[1] : (r < 0.9 ? white : (r < 0.95 ? PALETTES.rose.map(hexToRgb)[1] : PALETTES.ice.map(hexToRgb)[0])));
        this.addP(tx + (Math.random() - 0.5) * 3 * u, ty + (Math.random() - 0.5) * 3 * u, Math.cos(a) * sp, Math.sin(a) * sp - 26 * u, 0.42 + Math.random() * 0.75, (0.9 + Math.random() * 0.9) * u, col, 98 * u, 0.99, { tw: Math.random() < 0.45, twF: 24 + Math.random() * 16, twP: Math.random() * 6.28 });
      }
    } else if (mode === 'Bodenfeuerwerk') {
      const hx = this.w * 0.5, hy = this.h * 0.81;
      this.phase += dt * 10.2;
      for (let i = 0; i < n; i++) {
        const a = this.phase + i * 0.55 + Math.random() * 0.3;
        const sp = (86 + Math.random() * 118) * u;
        const col = cols[(Math.floor(this.phase) + i) % 3] || cols[0];
        this.addP(hx + (Math.random() - 0.5) * 7 * u, hy, Math.cos(a) * sp, Math.sin(a) * sp * 0.42 - 44 * u, 0.55 + Math.random() * 0.45, (0.9 + Math.random() * 1.05) * u, col, 150 * u, 0.985, { tw: Math.random() < 0.3, twF: 22 + Math.random() * 12, twP: Math.random() * 6.28 });
      }
    }
  }
  update(dt) {
    const u = this.u, mode = this.mode;
    this.time += dt;
    this.timer -= dt;
    if (mode === 'Batterie' || mode === 'Sortiment') {
      if (this.timer <= 0) {
        const fan = mode === 'Sortiment' ? (Math.random() < 0.5 ? 2 : 1) : (Math.random() < 0.55 ? 2 : 1);
        const kinds = ['chrysanthemum', 'peony', 'ring', 'willow'];
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        const baseX = mode === 'Sortiment' ? 0.22 + Math.random() * 0.56 : 0.3 + Math.random() * 0.4;
        for (let k = 0; k < fan; k++) {
          const tx = clamp(baseX + (k - (fan - 1) / 2) * 0.15 + (Math.random() - 0.5) * 0.06, 0.14, 0.86);
          const primary = this.pal[Math.floor(Math.random() * 3)];
          this.launchShell({ tx, ty: 0.18 + Math.random() * 0.24, flight: 0.5 + Math.random() * 0.14, kind, count: mode === 'Sortiment' ? 80 : 68, primary });
        }
        this.timer = mode === 'Sortiment' ? 0.5 + Math.random() * 0.26 : 0.64 + Math.random() * 0.3;
      }
    } else if (mode === 'Rakete') {
      if (this.timer <= 0) {
        const kind = Math.random() < 0.55 ? 'willow' : 'chrysanthemum';
        this.launchShell({ tx: 0.26 + Math.random() * 0.48, ty: 0.18 + Math.random() * 0.16, flight: 0.6 + Math.random() * 0.14, kind, count: 104, primary: this.pal[Math.floor(Math.random() * 3)] });
        this.timer = 1.4 + Math.random() * 0.3;
      }
    } else if (mode === 'Single Shot') {
      if (this.timer <= 0) {
        this.launchShell({ tx: 0.5, ty: 0.26, flight: 0.62, kind: Math.random() < 0.5 ? 'chrysanthemum' : 'ring', count: 118, primary: this.pal[0] });
        this.timer = 1.6 + Math.random() * 0.25;
      }
    } else if (mode === 'Römische Lichter') {
      if (this.timer <= 0) {
        const hex = this.pal[this.cycle % 4] || this.pal[0];
        const rgb = hexToRgb(hex);
        const x0 = this.w * 0.5, y0 = this.h * 0.83;
        this.addP(x0, y0, (Math.random() - 0.5) * 46 * u, -(282 + Math.random() * 58) * u, 1.18, 3.4 * u, rgb, 118 * u, 1, { pop: true });
        this.flashes.push({ x: x0, y: y0, r: 26 * u, life: 0.18, max: 0.18, c: rgb });
        this.cycle++;
        this.timer = 0.24 + Math.random() * 0.06;
      }
    } else if (mode === 'Böller') {
      if (this.timer <= 0) {
        const x = this.w * 0.5, y = this.h * 0.44;
        const c0 = hexToRgb(this.cols[0]);
        this.flashes.push({ x, y, r: 92 * u, life: 0.3, max: 0.3, c: c0 });
        this.rings.push({ x, y, r: 6 * u, vr: 215 * u, life: 0.5, max: 0.5, c: hexToRgb(this.cols[1] ? '#ffffff' : this.pal[1]), w: 2.2 * u });
        this.rings.push({ x, y, r: 2 * u, vr: 132 * u, life: 0.64, max: 0.64, c: hexToRgb(this.pal[1]), w: 1.5 * u });
        this.emitBurst(x, y, 36, { kind: 'crackle', primary: this.pal[0] });
        this.timer = 0.96 + Math.random() * 0.14;
      }
    } else {
      this.emitContinuous(dt);
    }
    // Raketen / Kugeln
    if (this.shells.length) {
      for (const s of this.shells) {
        s.age += dt; s.px = s.x; s.py = s.y;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.trail -= dt;
        if (s.trail <= 0 && this.particles.length < this.maxParticles - 20) {
          s.trail = 0.014;
          const a = Math.random() * 6.28, sp = 4 + Math.random() * 18;
          this.addP(s.x + (Math.random() - 0.5) * 4, s.y + 3, Math.cos(a) * sp * u, 16 * u + Math.random() * 26 * u, 0.24 + Math.random() * 0.26, 0.8 * u, s.rgb, 12 * u, 0.975, { tw: Math.random() < 0.4, twF: 24, twP: Math.random() * 6.28 });
        }
        if (s.age >= s.flight || s.y <= s.ty) {
          this.emitBurst(s.x, Math.max(s.ty, s.y), s.count, { kind: s.kind, primary: s.primary });
          s.dead = true;
        }
      }
      this.shells = this.shells.filter(s => !s.dead);
    }
    this.updateParticles(dt);
    if (this.flashes.length) { for (const f of this.flashes) f.life -= dt; this.flashes = this.flashes.filter(f => f.life > 0); }
    if (this.rings.length) {
      for (const r of this.rings) { r.life -= dt; r.r += r.vr * dt; }
      this.rings = this.rings.filter(r => r.life > 0);
    }
  }
  updateParticles(dt) {
    const ps = this.particles;
    let dead = false;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        dead = true;
        if (p.pop) {
          const room = this.maxParticles - ps.length;
          if (room > 8) {
            const cols = this.cols, u = this.u;
            for (let k = 0; k < Math.min(9, room); k++) {
              const a = Math.random() * 6.283, sp = (22 + Math.random() * 62) * u;
              const rgb = Math.random() < 0.5 ? p.c : hexToRgb(this.pal[(k + 1) % 4] || this.pal[0]);
              this.addP(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.32 + Math.random() * 0.34, 1.0 * u, rgb, 30 * u, 0.97, { tw: true, twF: 26, twP: Math.random() * 6.28 });
            }
          }
        }
        continue;
      }
      p.px = p.x; p.py = p.y;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      if (p.drag) { const d = Math.pow(p.drag, dt * 60); p.vx *= d; p.vy *= d; }
    }
    if (dead) this.particles = ps.filter(p => p.life > 0);
  }
  render() {
    if (!this.ctx) return;
    const ctx = this.ctx, w = this.w, h = this.h, u = this.u, mode = this.mode;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(w * 0.5, h * 0.62, 0, w * 0.5, h * 0.62, Math.max(w, h) * 0.74);
    g.addColorStop(0, '#13203c'); g.addColorStop(0.55, '#0a1124'); g.addColorStop(1, '#04070f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Sterne
    for (const s of this.stars) {
      const tw = this.reduced ? 1 : 0.72 + 0.28 * Math.sin(this.time * s.sp + s.ph);
      ctx.globalAlpha = s.a * tw; ctx.fillStyle = s.c;
      ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Boden & Basis
    const gy = h * 0.885;
    const c0rgb = this.cols[0];
    const gg = ctx.createLinearGradient(0, gy - 30 * u, 0, h);
    gg.addColorStop(0, rgba(c0rgb, 0)); gg.addColorStop(0.4, rgba(c0rgb, 0.09)); gg.addColorStop(1, rgba(c0rgb, 0.015));
    ctx.fillStyle = gg; ctx.fillRect(0, gy - 30 * u, w, h - gy + 30 * u);
    ctx.strokeStyle = rgba(c0rgb, 0.22); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    this.drawBase(ctx, gy, u, mode);
    // Leuchtende Elemente
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.flashes) {
      const k = clamp(f.life / f.max, 0, 1), r = f.r * (1.7 - k * 0.7);
      const fg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      fg.addColorStop(0, rgba(f.c, 0.44 * k)); fg.addColorStop(0.35, rgba(f.c, 0.17 * k)); fg.addColorStop(1, rgba(f.c, 0));
      ctx.fillStyle = fg; ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
    }
    for (const r of this.rings) {
      const a = clamp(r.life / r.max, 0, 1);
      ctx.strokeStyle = rgba(r.c, a * 0.85); ctx.lineWidth = r.w; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.2832); ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (const p of this.particles) {
      let a = clamp(p.life / p.maxLife, 0, 1);
      if (p.tw) a *= 0.62 + 0.38 * Math.sin((p.maxLife - p.life) * p.twF + p.twP);
      if (a <= 0.01) continue;
      ctx.strokeStyle = rgba(p.c, a * 0.86); ctx.lineWidth = p.size;
      ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.fillStyle = rgba(p.c, Math.min(1, a * 1.3));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.85, 0, 6.2832); ctx.fill();
    }
    for (const s of this.shells) {
      const tx = s.x - s.vx * 0.06, ty = s.y - s.vy * 0.06;
      const sg = ctx.createLinearGradient(tx, ty, s.x, s.y);
      sg.addColorStop(0, rgba(s.rgb, 0)); sg.addColorStop(1, rgba(s.rgb, 0.95));
      ctx.strokeStyle = sg; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.fillStyle = rgba(s.rgb, 0.24); ctx.beginPath(); ctx.arc(s.x, s.y, 6.5 * u, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x, s.y, 2.1 * u, 0, 6.2832); ctx.fill();
    }
    // Leuchtpunkte an der Basis
    this.drawBaseGlow(ctx, gy, u, mode);
    ctx.restore();
  }
  drawBase(ctx, gy, u, mode) {
    const cx = this.w * 0.5, c0 = this.pal[0], c1 = this.pal[1] || c0;
    ctx.save();
    if (mode === 'Fontäne') {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, gy + 5 * u, 38 * u, 6 * u, 0, 0, 6.2832); ctx.fill();
      const bg = ctx.createLinearGradient(cx - 26 * u, 0, cx + 26 * u, 0);
      bg.addColorStop(0, '#131c30'); bg.addColorStop(0.5, '#3a4967'); bg.addColorStop(1, '#101627');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(cx - 24 * u, gy); ctx.lineTo(cx + 24 * u, gy); ctx.lineTo(cx + 12 * u, gy - 34 * u); ctx.lineTo(cx - 12 * u, gy - 34 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c0; ctx.globalAlpha = 0.9; ctx.fillRect(cx - 15 * u, gy - 39 * u, 30 * u, 6 * u);
      ctx.globalAlpha = 0.5; ctx.fillStyle = c1; ctx.fillRect(cx - 19 * u, gy - 14 * u, 38 * u, 5 * u);
    } else if (mode === 'Jugendfeuerwerk') {
      const x1 = this.w * 0.36, y1 = this.h * 0.93, x2 = this.w * 0.6, y2 = this.h * 0.4;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#b7986a'; ctx.lineWidth = 4.2 * u; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#ecd9b6'; ctx.lineWidth = 1.7 * u; ctx.beginPath(); ctx.moveTo(x1 + (x2 - x1) * 0.3, y1 + (y2 - y1) * 0.3); ctx.lineTo(x2, y2); ctx.stroke();
    } else if (mode === 'Single Shot') {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, gy + 4 * u, 32 * u, 5 * u, 0, 0, 6.2832); ctx.fill();
      const bg = ctx.createLinearGradient(cx - 16 * u, 0, cx + 16 * u, 0);
      bg.addColorStop(0, '#131c30'); bg.addColorStop(0.5, '#3a4967'); bg.addColorStop(1, '#101627');
      ctx.fillStyle = bg; ctx.fillRect(cx - 15 * u, gy - 46 * u, 30 * u, 46 * u);
      ctx.fillStyle = c0; ctx.globalAlpha = 0.85; ctx.fillRect(cx - 17 * u, gy - 28 * u, 34 * u, 5 * u);
      ctx.globalAlpha = 1; ctx.strokeStyle = c0; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.ellipse(cx, gy - 46 * u, 15 * u, 4.5 * u, 0, 0, 6.2832); ctx.stroke();
    } else if (mode === 'Römische Lichter') {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, gy + 4 * u, 30 * u, 5 * u, 0, 0, 6.2832); ctx.fill();
      ctx.save(); ctx.translate(cx, gy); ctx.rotate(-0.12);
      const bg = ctx.createLinearGradient(-15 * u, 0, 15 * u, 0);
      bg.addColorStop(0, '#131c30'); bg.addColorStop(0.5, '#3a4967'); bg.addColorStop(1, '#101627');
      ctx.fillStyle = bg; ctx.fillRect(-14 * u, -46 * u, 28 * u, 46 * u);
      ctx.fillStyle = c0; ctx.globalAlpha = 0.85; ctx.fillRect(-16 * u, -34 * u, 32 * u, 5 * u);
      ctx.globalAlpha = 1; ctx.strokeStyle = c0; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.ellipse(0, -46 * u, 14 * u, 4.2 * u, 0, 0, 6.2832); ctx.stroke();
      ctx.restore();
    } else if (mode === 'Batterie' || mode === 'Sortiment') {
      const bw = (mode === 'Sortiment' ? 66 : 58) * u;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, gy + 4 * u, bw * 0.68, 6 * u, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#121c32'; ctx.strokeStyle = rgba(hexToRgb(c0), 0.55); ctx.lineWidth = 1.2 * u;
      const bx = cx - bw / 2, by = gy - 24 * u;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, 24 * u, 5 * u) : ctx.rect(bx, by, bw, 24 * u); ctx.fill(); ctx.stroke();
      const tubes = mode === 'Sortiment' ? 6 : 5;
      for (let i = 0; i < tubes; i++) {
        const tx = bx + bw * (i + 0.5) / tubes;
        ctx.fillStyle = '#0a1120'; ctx.beginPath(); ctx.arc(tx, by + 7 * u, 3.6 * u, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = rgba(hexToRgb(i % 2 ? c1 : c0), 0.7); ctx.lineWidth = 1 * u; ctx.stroke();
      }
      ctx.fillStyle = rgba(hexToRgb(c0), 0.65); ctx.fillRect(bx, by + 16 * u, bw, 3.4 * u);
    } else if (mode === 'Bodenfeuerwerk') {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, gy + 4 * u, 36 * u, 5.5 * u, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#121c32'; ctx.strokeStyle = rgba(hexToRgb(c0), 0.55); ctx.lineWidth = 1.2 * u;
      ctx.beginPath(); ctx.rect(cx - 22 * u, gy - 18 * u, 44 * u, 18 * u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = rgba(hexToRgb(c0), 0.65); ctx.fillRect(cx - 22 * u, gy - 7 * u, 44 * u, 3.4 * u);
    } else if (mode === 'Böller') {
      ctx.strokeStyle = '#b7986a'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(cx + 34 * u, gy - 2 * u); ctx.lineTo(cx + 44 * u, gy - 22 * u); ctx.stroke();
      const bg = ctx.createLinearGradient(cx - 54 * u, 0, cx - 16 * u, 0);
      bg.addColorStop(0, '#8f1626'); bg.addColorStop(0.5, '#d13b47'); bg.addColorStop(1, '#8f1626');
      ctx.save(); ctx.translate(cx - 36 * u, gy - 12 * u); ctx.rotate(-0.32);
      ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-22 * u, -10 * u, 44 * u, 20 * u, 5 * u) : ctx.rect(-22 * u, -10 * u, 44 * u, 20 * u); ctx.fill();
      ctx.fillStyle = c0; ctx.fillRect(-23 * u, -10 * u, 6 * u, 20 * u); ctx.fillRect(17 * u, -10 * u, 6 * u, 20 * u);
      ctx.restore();
    }
    ctx.restore();
  }
  drawBaseGlow(ctx, gy, u, mode) {
    const c0 = this.cols[0], cx = this.w * 0.5;
    if (mode === 'Fontäne') {
      const x = cx, y = gy - 38 * u;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 46 * u);
      g.addColorStop(0, rgba(c0, 0.55)); g.addColorStop(0.4, rgba(c0, 0.2)); g.addColorStop(1, rgba(c0, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 46 * u, y - 46 * u, 92 * u, 92 * u);
    } else if (mode === 'Jugendfeuerwerk') {
      const x = this.w * 0.6, y = this.h * 0.4;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 42 * u);
      g.addColorStop(0, rgba(c0, 0.6)); g.addColorStop(0.35, rgba(c0, 0.22)); g.addColorStop(1, rgba(c0, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 42 * u, y - 42 * u, 84 * u, 84 * u);
      ctx.fillStyle = 'rgba(255,252,240,.95)'; ctx.beginPath(); ctx.arc(x, y, 4.2 * u, 0, 6.2832); ctx.fill();
    } else if (mode === 'Bodenfeuerwerk') {
      const x = cx, y = gy - 18 * u;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 34 * u);
      g.addColorStop(0, rgba(c0, 0.65)); g.addColorStop(0.4, rgba(c0, 0.22)); g.addColorStop(1, rgba(c0, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 34 * u, y - 34 * u, 68 * u, 68 * u);
      ctx.fillStyle = 'rgba(255,250,235,.95)'; ctx.beginPath(); ctx.arc(x, y, 3.6 * u, 0, 6.2832); ctx.fill();
    } else if (mode === 'Römische Lichter') {
      const x = cx, y = gy - 48 * u;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 24 * u);
      g.addColorStop(0, rgba(c0, 0.45)); g.addColorStop(1, rgba(c0, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 24 * u, y - 24 * u, 48 * u, 48 * u);
    } else if (mode === 'Single Shot') {
      const x = cx, y = gy - 47 * u;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 20 * u);
      g.addColorStop(0, rgba(c0, 0.5)); g.addColorStop(1, rgba(c0, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 20 * u, y - 20 * u, 40 * u, 40 * u);
    }
  }
  drawStatic() {
    if (!this.ctx) return;
    this.resize();
    this.reset();
    const w = this.w, h = this.h, u = this.u, mode = this.mode;
    const continuous = ['Fontäne', 'Jugendfeuerwerk', 'Bodenfeuerwerk', 'Römische Lichter'].includes(mode);
    if (continuous) {
      for (let i = 0; i < 72; i++) this.update(0.018);
      this.render();
      return;
    }
    if (mode === 'Böller') {
      const x = w * 0.5, y = h * 0.44, c0 = hexToRgb(this.cols[0]);
      this.emitBurst(x, y, 38, { kind: 'crackle', primary: this.pal[0] });
      for (let i = 0; i < 10; i++) this.updateParticles(0.016);
      this.flashes = [{ x, y, r: 92 * u, life: 0.3, max: 0.3, c: c0 }];
      this.rings = [{ x, y, r: 34 * u, vr: 0, life: 0.5, max: 0.5, c: [255, 250, 240], w: 2.2 * u }, { x, y, r: 62 * u, vr: 0, life: 0.55, max: 0.6, c: hexToRgb(this.pal[1]), w: 1.5 * u }];
      this.time = 0.4;
      this.render();
      return;
    }
    const spots = {
      'Batterie': [[0.32, 0.36, 'chrysanthemum', 74], [0.66, 0.3, 'ring', 64], [0.5, 0.18, 'peony', 52]],
      'Sortiment': [[0.24, 0.34, 'ring', 66], [0.52, 0.24, 'chrysanthemum', 76], [0.78, 0.4, 'peony', 60]],
      'Rakete': [[0.5, 0.26, 'willow', 108], [0.24, 0.42, 'peony', 40]],
      'Single Shot': [[0.5, 0.28, 'chrysanthemum', 122], [0.5, 0.28, 'ring', 40]],
    }[mode] || [[0.5, 0.3, 'chrysanthemum', 80]];
    spots.forEach((sp, i) => this.emitBurst(w * sp[0], h * sp[1], sp[3], { kind: sp[2], primary: this.pal[i % 3] }));
    for (let i = 0; i < 24; i++) this.updateParticles(0.016);
    this.flashes = [];
    this.time = 0.4;
    this.render();
  }
}
