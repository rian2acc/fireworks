'use strict';
/* ==========================================================================
   AppFX – Vollbild-Canvas für die ganze App
   Erweitert PreviewStage: größere Skalierung, Leistungsanpassung, Farbpuls
   für Hintergrund und Karten, ruhige statische Ansicht bei reduzierter Bewegung.
   ========================================================================== */
class AppFX extends PreviewStage {
  constructor(canvas) {
    super(canvas);
    this.energy = 1;
    this.quality = 1;
    this.baseMax = 340;
    this._ema = 16.7;
    this._monitor = 0;
    this.tintA = 0;
    this._lastTintA = -1;
    this._tintRgbStr = '226,255,74';
    this.root = document.documentElement;
    if (this.ctx) this.resize();
  }
  resize() {
    if (!this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.w = w; this.h = h;
    const cap = w < 600 ? 2 : 1.6;
    this.dpr = Math.min(window.devicePixelRatio || 1, cap);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.u = Math.max(.8, Math.min(w, h) / 310);
    const cores = navigator.hardwareConcurrency || 4;
    this.baseMax = w < 600 ? (cores <= 4 ? 300 : 360) : 520;
    this.maxParticles = Math.max(110, Math.round(this.baseMax * this.quality * (0.55 + 0.45 * this.energy)));
  }
  showItem(item) {
    if (!item) return;
    if (this.item && this.item.id === item.id && this.active && this.w > 1 && this.ctx) return;
    this.setItem(item);
  }
  setEnergy(e) {
    this.energy = clamp(e == null ? 1 : e, 0.5, 1);
    if (this.baseMax) this.maxParticles = Math.max(100, Math.round(this.baseMax * this.quality * (0.55 + 0.45 * this.energy)));
  }
  setReduced(v) {
    super.setReduced(v);
    if (this.reduced) this.clearTint();
  }
  clearTint() {
    this.tintA = 0;
    if (this.root) {
      this.root.style.setProperty('--tint-a', '0');
      this.root.style.setProperty('--tint-card-a', '0');
    }
    this._lastTintA = 0;
  }
  frame(now) {
    if (!this.active || this.paused || this.reduced) { this.raf = 0; return; }
    try {
      if (this.canvas && this.canvas.clientWidth > 1 && Math.abs(this.canvas.clientWidth - this.w) > 1) this.resize();
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (!isFinite(dt) || dt <= 0) dt = 0.016;
      dt = Math.min(dt, 0.045);
      // Partikelzahl an die tatsächliche Leistung anpassen
      this._ema = this._ema * 0.9 + (dt * 1000) * 0.1;
      if (now - this._monitor > 850) {
        this._monitor = now;
        let q = this.quality;
        if (this._ema > 24) q = Math.max(0.5, q - 0.15);
        else if (this._ema < 15.5 && q < 1) q = Math.min(1, q + 0.05);
        if (q !== this.quality) {
          this.quality = q;
          this.maxParticles = Math.max(100, Math.round(this.baseMax * this.quality * (0.55 + 0.45 * this.energy)));
        }
      }
      this.update(dt);
      this.render();
      this.afterFrame(dt);
    } catch (err) {
      /* Ein einzelner Frame-Fehler darf die Animation nie beenden. */
    }
    this.raf = requestAnimationFrame(this.frame);
  }
  afterFrame(dt) {
    if (this.reduced) { if (this.tintA) this.clearTint(); return; }
    let best = 0, rgb = null;
    const fl = this.flashes;
    if (fl && fl.length) {
      for (let i = 0; i < fl.length; i++) {
        const k = clamp(fl[i].life / fl[i].max, 0, 1);
        if (k > best) { best = k; rgb = fl[i].c; }
      }
    }
    // Ruhiger Farbpuls: kurz aufleuchten, langsam abklingen, nie grell
    const target = Math.min(0.14, best * 0.125);
    if (target > this.tintA) this.tintA = target;
    else this.tintA += (target - this.tintA) * Math.min(1, dt * 3.4);
    if (this.tintA < 0.0025) this.tintA = 0;
    if (rgb) this._tintRgbStr = rgb[0] + ',' + rgb[1] + ',' + rgb[2];
    if (Math.abs(this.tintA - this._lastTintA) > 0.0015 || (this.tintA === 0 && this._lastTintA !== 0)) {
      this._lastTintA = this.tintA;
      this.root.style.setProperty('--tint-a', this.tintA.toFixed(3));
      this.root.style.setProperty('--tint-card-a', (this.tintA * 0.9).toFixed(3));
      this.root.style.setProperty('--tint-rgb', this._tintRgbStr);
    }
  }
}
let fx = null;
