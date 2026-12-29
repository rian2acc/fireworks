'use strict';
/* ==========================================================================
   Start, globale Ereignisse, Barrierefreiheit, reduzierte Bewegung
   ========================================================================== */
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let prefersReduced = motionQuery.matches;

function visibleOverlay() { return document.querySelector('.overlay:not([hidden])'); }
function closeTopOverlay() {
  if (detailEls.overlay && !detailEls.overlay.hidden) { closeDetail(); return; }
  if (listEls.overlay && !listEls.overlay.hidden) { closeList(); return; }
  if (cmpEls.overlay && !cmpEls.overlay.hidden) { closeCompare(); return; }
  if (typeof cinemaState !== 'undefined' && cinemaState.open) { closeCinema(); }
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
  if (prefersReduced) $$('.reveal').forEach(n => n.classList.add('is-visible'));
  if (typeof syncStageActivity === 'function') syncStageActivity();
  if (typeof onCinemaMotionChange === 'function') onCinemaMotionChange();
  if (preview) {
    preview.setReduced(prefersReduced);
    if (detailEls.overlay && !detailEls.overlay.hidden) updatePreviewUI();
  }
}
function initScrollUI() {
  const bar = $('#scrollProgress'), top = $('#backTop'), header = $('.site-header');
  let raf = 0;
  const update = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const p = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
    if (top) top.classList.toggle('is-visible', window.scrollY > 700);
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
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
  }, { threshold: 0.04, rootMargin: '0px 0px -4% 0px' });
  els.forEach(n => io.observe(n));
}
function isTypingTarget(t) {
  if (!t || !t.tagName) return false;
  const tag = t.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
}
function initShortcuts() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (visibleOverlay()) { e.preventDefault(); closeTopOverlay(); return; }
      const q = $('#searchInput');
      if (q && document.activeElement === q && q.value) {
        q.value = '';
        state.query = '';
        applyFilters();
      }
      return;
    }
    if (e.key === 'Tab') { trapFocus(e); return; }
    if (e.key === '/' && !visibleOverlay() && !isTypingTarget(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      const q = $('#searchInput');
      if (q) { q.focus(); q.select(); }
    }
  });
}
function initApp() {
  initCatalog();
  initShowcase();
  initCinema();
  initList();
  initDetail();
  initCompare();
  initScrollUI();
  initReveal();
  initShortcuts();
  if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
  else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  // :active auf iOS/Touch zuverlässig auslösen
  document.addEventListener('touchstart', () => {}, { passive: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
