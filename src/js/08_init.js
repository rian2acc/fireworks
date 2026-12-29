'use strict';
/* ==========================================================================
   Start, globale Ereignisse, Barrierefreiheit, reduzierte Bewegung
   ========================================================================== */
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let prefersReduced = motionQuery.matches;
let hero = null;

function visibleOverlay() { return document.querySelector('.overlay:not([hidden])'); }
function closeTopOverlay() {
  if (detailEls.overlay && !detailEls.overlay.hidden) { closeDetail(); return; }
  if (listEls.overlay && !listEls.overlay.hidden) { closeList(); return; }
  if (cmpEls.overlay && !cmpEls.overlay.hidden) { closeCompare(); }
}
function trapFocus(e) {
  const ov = visibleOverlay();
  if (!ov) return;
  const focusables = $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])', ov).filter(n => !n.hidden && n.getClientRects().length > 0);
  if (!focusables.length) { e.preventDefault(); return; }
  const first = focusables[0], last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (e.shiftKey) {
    if (active === first || !ov.contains(active)) { e.preventDefault(); last.focus(); }
  } else if (active === last || !ov.contains(active)) {
    e.preventDefault(); first.focus();
  }
}
function onMotionChange(e) {
  prefersReduced = !!e.matches;
  if (hero) hero.setReduced(prefersReduced);
  if (prefersReduced) $$('.reveal').forEach(n => n.classList.add('is-visible'));
  if (preview) preview.setReduced(prefersReduced);
  if (detailEls.overlay && !detailEls.overlay.hidden) updatePreviewUI();
}
function initScrollUI() {
  const bar = $('#scrollProgress'), top = $('#backTop');
  let raf = 0;
  const update = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const p = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
    if (top) top.classList.toggle('is-visible', window.scrollY > 620);
  };
  window.addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; update(); }); }, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  if (top) top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' }));
  update();
}
function initReveal() {
  const els = $$('.reveal');
  if (prefersReduced || !('IntersectionObserver' in window)) { els.forEach(n => n.classList.add('is-visible')); return; }
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); } });
  }, { threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
  els.forEach(n => io.observe(n));
}
function initGridEvents() {
  el.grid.addEventListener('click', e => {
    const bm = e.target.closest('[data-bookmark]');
    if (bm) { e.preventDefault(); toggleListItem(bm.dataset.bookmark); return; }
    const od = e.target.closest('[data-open-detail]');
    if (od) { openDetail(od.dataset.openDetail); return; }
    const card = e.target.closest('.card[data-card]');
    if (card) openDetail(card.dataset.card);
  });
  // Weicher Licht-Spot unter dem Zeiger (nur Maus/Stift mit Hover, nicht bei reduzierter Bewegung)
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let raf = 0, pending = null;
    el.grid.addEventListener('pointermove', e => {
      if (prefersReduced || e.pointerType === 'touch') return;
      const card = e.target.closest('.card');
      if (!card) return;
      pending = { card, x: e.clientX, y: e.clientY };
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!pending) return;
        const r = pending.card.getBoundingClientRect();
        pending.card.style.setProperty('--mx', Math.round(pending.x - r.left) + 'px');
        pending.card.style.setProperty('--my', Math.round(pending.y - r.top) + 'px');
        pending = null;
      });
    });
  }
}
function initApp() {
  initCatalog();
  initList();
  initDetail();
  initCompare();
  const heroCanvas = $('#heroCanvas');
  const heroSection = $('.hero');
  if (heroCanvas && heroSection) {
    hero = new HeroFireworks(heroCanvas, heroSection);
    hero.setReduced(prefersReduced);
  }
  initGridEvents();
  initScrollUI();
  initReveal();
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (visibleOverlay()) { e.preventDefault(); closeTopOverlay(); }
      return;
    }
    if (e.key === 'Tab') trapFocus(e);
  });
  if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
  else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  // :active auf iOS/Touch zuverlässig auslösen
  document.addEventListener('touchstart', () => {}, { passive: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
