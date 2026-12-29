'use strict';
/* ==========================================================================
   Hero-Feuerwerk auf Canvas (60 fps, pausiert außerhalb des Sichtbereichs)
   ========================================================================== */
class HeroFireworks {
  constructor(canvas, hero) {
    this.canvas = canvas;
    this.hero = hero;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.w = 1; this.h = 1; this.dpr = 1;
    this.stars = []; this.particles = []; this.rockets = []; this.flashes = []; this.delayed = [];
    this.running = false; this.onScreen = true; this.pageVisible = !document.hidden; this.started = false;
    this.reduced = false; this.timer = 0; this.time = 0; this.last = 0; this.rafId = 0;
    this.palettes = [PALETTES.gold, PALETTES.ice, PALETTES.rose, PALETTES.amethyst, PALETTES.emerald, PALETTES.amber, PALETTES.magenta];
    this.frame = this.frame.bind(this);
    if (!this.ctx) return;
    this.resize();
    this.bind();
  }
  bind() {
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { this.resize(); if (this.reduced) this.drawStatic(); }, 140); }, { passive: true });
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(entries => { this.onScreen = entries[0].isIntersecting; this.updateRun(); }, { threshold: 0.01 });
      this.io.observe(this.hero);
    }
    document.addEventListener('visibilitychange', () => { this.pageVisible = !document.hidden; this.updateRun(); });
  }
  resize() {
    if (!this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    this.w = w; this.h = h; this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.makeStars();
  }
  makeStars() {
    const rnd = mulberry32(1337 + Math.round(this.w));
    const count = Math.round(clamp((this.w * this.h) / 8200, 55, 170));
    this.stars = [];
    for (let i = 0; i < count; i++) {
      this.stars.push({ x: rnd() * this.w, y: rnd() * this.h * 0.84, r: 0.35 + rnd() * 1.25, a: 0.22 + rnd() * 0.62, sp: 0.6 + rnd() * 1.9, ph: rnd() * 6.28, c: rnd() < 0.16 ? '#7dd3fc' : (rnd() < 0.24 ? '#ffe3a3' : '#ffffff') });
    }
  }
  setReduced(v) {
    this.reduced = !!v;
    if (this.reduced) { this.stop(); this.drawStatic(); }
    else { this.particles = []; this.rockets = []; this.flashes = []; this.delayed = []; this.started = false; this.updateRun(); }
  }
  updateRun() {
    if (!this.ctx || this.reduced) { this.stop(); return; }
    if (this.onScreen && this.pageVisible) this.start(); else this.stop();
  }
  start() {
    if (this.running || this.reduced || !this.ctx) return;
    this.running = true;
    this.last = performance.now();
    if (!this.started) { this.started = true; this.timer = 1.2; this.seedOpening(); }
    this.rafId = requestAnimationFrame(this.frame);
  }
  stop() { this.running = false; if (this.rafId) cancelAnimationFrame(this.rafId); this.rafId = 0; }
  frame(now) {
    if (!this.running) return;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(dt, 0.04);
    this.time += dt;
    this.update(dt);
    this.draw(1 - Math.pow(0.80, clamp(dt * 60, 0.4, 2.2)));
    this.rafId = requestAnimationFrame(this.frame);
  }
  seedOpening() {
    this.delayed.push({ t: 0.06, fn: () => this.emitBurst(this.pickX(), this.pickY(), this.randomPalette(), 'chrysanthemum') });
    this.delayed.push({ t: 0.34, fn: () => this.emitBurst(this.pickX(), this.pickY(), this.randomPalette(), 'peony') });
    this.delayed.push({ t: 0.52, fn: () => this.launchRocket() });
    this.delayed.push({ t: 0.86, fn: () => this.launchRocket() });
  }
  randomPalette() { return this.palettes[Math.floor(Math.random() * this.palettes.length)]; }
  pickX() { return this.w > 860 ? this.w * (0.47 + Math.random() * 0.48) : this.w * (0.1 + Math.random() * 0.8); }
  pickY() { return this.h * (0.13 + Math.random() * 0.35); }
  maxParticles() { return this.w < 700 ? 500 : 880; }
  scale() { return clamp(Math.min(this.w, this.h) / 640, 0.72, 1.45); }

  addParticle(x, y, vx, vy, life, size, rgb, gravity, drag, opts) {
    const p = { x, y, px: x, py: y, vx, vy, life, maxLife: life, size, c: rgb, gravity, drag, tw: false, twF: 15, twP: 0 };
    if (opts) { p.tw = !!opts.tw; if (opts.twF) p.twF = opts.twF; if (opts.twP) p.twP = opts.twP; }
    this.particles.push(p);
    return p;
  }
  emitBurst(x, y, palette, type) {
    if (!this.ctx) return;
    const pal = type === 'willow' ? PALETTES.gold : palette;
    const cols = pal.map(hexToRgb);
    const s = this.scale(), mobile = this.w < 700;
    let n = mobile ? 58 : 86;
    if (type === 'ring') n = Math.round(n * 0.9);
    if (type === 'willow') n = Math.round(n * 1.12);
    const room = this.maxParticles() - this.particles.length;
    if (room < 16) return;
    n = Math.min(n, room);
    let gravity = 36, drag = 0.975, lifeMin = 1.0, lifeVar = 0.9, speedMin = 90, speedVar = 180;
    if (type === 'ring') { gravity = 30; drag = 0.976; lifeMin = 1.05; lifeVar = 0.65; speedMin = 195; speedVar = 26; }
    else if (type === 'willow') { gravity = 82; drag = 0.986; lifeMin = 1.7; lifeVar = 1.0; speedMin = 55; speedVar = 160; }
    else if (type === 'chrysanthemum') { gravity = 46; drag = 0.968; lifeMin = 1.25; lifeVar = 0.85; speedMin = 105; speedVar = 150; }
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      let angle, speed;
      if (type === 'ring' && i < n * 0.82) {
        angle = baseAngle + (i / (n * 0.82)) * Math.PI * 2 + (Math.random() - 0.5) * 0.05;
        speed = (speedMin + Math.random() * speedVar) * s;
      } else {
        angle = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random());
        speed = (speedMin + r * speedVar + Math.random() * 18) * s;
      }
      const rgb = cols[Math.random() < 0.1 ? 3 : Math.floor(Math.random() * 3)] || cols[0];
      const life = lifeMin + Math.random() * lifeVar;
      const size = (type === 'willow' ? 1.5 : 1.1) + Math.random() * (mobile ? 1.0 : 1.2);
      this.addParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, life, size * s * 0.9, rgb, gravity * s, drag, { tw: Math.random() < 0.3, twF: 16 + Math.random() * 16, twP: Math.random() * 6.28 });
    }
    // Kleine Funken im Zentrum
    const inner = Math.min(10, Math.max(0, this.maxParticles() - this.particles.length));
    for (let i = 0; i < inner; i++) {
      const a = Math.random() * Math.PI * 2, sp = (25 + Math.random() * 75) * s;
      this.addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + Math.random() * 0.7, 1.1 * s, cols[3] || [255, 255, 255], 24, 0.97, { tw: true, twF: 24 + Math.random() * 12, twP: Math.random() * 6.28 });
    }
    this.flashes.push({ x, y, r: (74 + Math.random() * 26) * s, life: 0.32, max: 0.32, c: cols[0] });
  }
  launchRocket() {
    if (!this.ctx || this.particles.length > this.maxParticles() - 60) return;
    const palette = this.randomPalette();
    const tx = this.pickX(), ty = this.pickY() + this.h * 0.04;
    const flight = 0.82 + Math.random() * 0.26;
    const x0 = tx - (Math.random() - 0.5) * this.w * 0.1;
    const y0 = this.h + 12;
    const rnd = Math.random();
    const type = rnd < 0.34 ? 'peony' : (rnd < 0.62 ? 'chrysanthemum' : (rnd < 0.82 ? 'ring' : 'willow'));
    this.rockets.push({
      x: x0, y: y0, px: x0, py: y0, vx: (tx - x0) / flight, vy: (ty - y0) / flight, ty,
      palette, type, age: 0, trail: 0, rgb: hexToRgb(palette[1]), tail: hexToRgb(palette[0]),
    });
  }
  update(dt) {
    // Verzögerte Starteffekte
    if (this.delayed.length) {
      for (const d of this.delayed) d.t -= dt;
      const due = this.delayed.filter(d => d.t <= 0);
      this.delayed = this.delayed.filter(d => d.t > 0);
      due.forEach(d => d.fn());
    }
    // Raketen
    for (const r of this.rockets) {
      r.age += dt; r.px = r.x; r.py = r.y;
      r.x += r.vx * dt + Math.sin(r.age * 12) * 6 * dt; r.y += r.vy * dt;
      r.trail -= dt;
      if (r.trail <= 0) {
        r.trail = 0.014;
        const room = this.maxParticles() - this.particles.length;
        if (room > 8) {
          const a = Math.random() * 6.28, sp = 6 + Math.random() * 26;
          this.addParticle(r.x + (Math.random() - 0.5) * 4, r.y + 4, Math.cos(a) * sp, 22 + Math.random() * 34, 0.3 + Math.random() * 0.32, 0.9 + Math.random() * 0.9, r.rgb, 14, 0.975, { tw: Math.random() < 0.4, twF: 22, twP: Math.random() * 6.28 });
        }
      }
      if (r.y <= r.ty || r.age > 1.7) {
        this.emitBurst(r.x, Math.max(r.ty, r.y), r.palette, r.type);
        r.dead = true;
      }
    }
    if (this.rockets.length) this.rockets = this.rockets.filter(r => !r.dead);
    this.updateParticles(dt);
    // Neue Starts
    this.timer -= dt;
    const active = this.particles.length + this.rockets.length * 70;
    if (this.timer <= 0 && active < this.maxParticles() * 0.72) {
      this.launchRocket();
      if (this.w > 760 && Math.random() < 0.32) this.delayed.push({ t: 0.14 + Math.random() * 0.1, fn: () => this.launchRocket() });
      this.timer = this.w < 700 ? 0.72 + Math.random() * 0.55 : 0.46 + Math.random() * 0.55;
    } else if (this.timer <= 0) {
      this.timer = 0.35;
    }
  }
  updateParticles(dt) {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.px = p.x; p.py = p.y;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      const drag = Math.pow(p.drag, dt * 60);
      p.vx *= drag; p.vy *= drag;
    }
    if (ps.length > 0 && ps.some(p => p.life <= 0)) this.particles = ps.filter(p => p.life > 0);
    if (this.flashes.length) {
      for (const f of this.flashes) f.life -= dt;
      this.flashes = this.flashes.filter(f => f.life > 0);
    }
  }
  draw(fade) {
    if (!this.ctx) return;
    const ctx = this.ctx, w = this.w, h = this.h;
    ctx.save();
    if (fade > 0) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = `rgba(0,0,0,${fade.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Sterne
    for (const s of this.stars) {
      const tw = this.reduced ? 1 : 0.72 + 0.28 * Math.sin(this.time * s.sp + s.ph);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.c;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Aufblitzen
    for (const f of this.flashes) {
      const k = clamp(f.life / f.max, 0, 1);
      const r = f.r * (1.7 - k * 0.7);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, rgba(f.c, 0.34 * k));
      g.addColorStop(0.35, rgba(f.c, 0.12 * k));
      g.addColorStop(1, rgba(f.c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
    }
    // Partikel mit Schweif
    ctx.lineCap = 'round';
    for (const p of this.particles) {
      let a = clamp(p.life / p.maxLife, 0, 1);
      if (p.tw) a *= 0.62 + 0.38 * Math.sin((p.maxLife - p.life) * p.twF + p.twP);
      if (a <= 0.01) continue;
      ctx.strokeStyle = rgba(p.c, a * 0.7);
      ctx.lineWidth = p.size;
      ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.fillStyle = rgba(p.c, Math.min(1, a * 1.12));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.85, 0, 6.2832); ctx.fill();
    }
    // Raketen
    for (const r of this.rockets) {
      const tx = r.x - r.vx * 0.055, ty = r.y - r.vy * 0.055;
      const g = ctx.createLinearGradient(tx, ty, r.x, r.y);
      g.addColorStop(0, rgba(r.tail, 0)); g.addColorStop(1, rgba(r.rgb, 0.95));
      ctx.strokeStyle = g; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(r.x, r.y); ctx.stroke();
      ctx.fillStyle = rgba(r.rgb, 0.25); ctx.beginPath(); ctx.arc(r.x, r.y, 7, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r.x, r.y, 2.3, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  drawStatic() {
    if (!this.ctx) return;
    this.particles = []; this.rockets = []; this.flashes = []; this.delayed = [];
    this.time = 0.4;
    const spots = [
      [0.70, 0.24, PALETTES.gold, 'chrysanthemum'],
      [0.84, 0.35, PALETTES.ice, 'ring'],
      [0.59, 0.18, PALETTES.rose, 'willow'],
    ];
    for (const [fx, fy, pal, type] of spots) this.emitBurst(this.w * fx, this.h * fy, pal, type);
    for (let i = 0; i < 26; i++) this.updateParticles(0.018);
    this.flashes = [];
    this.draw(0);
  }
}
