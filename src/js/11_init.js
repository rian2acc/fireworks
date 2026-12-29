'use strict';
/* ==========================================================================
   Start, Tab-Wechsel, globale Ereignisse, reduzierte Bewegung
   ========================================================================== */
const HASH_TABS = { '#entdecken': 'discover', '#discover': 'discover', '#katalog': 'catalog', '#catalog': 'catalog', '#vergleich': 'compare', '#preisvergleich': 'compare', '#compare': 'compare', '#merkliste': 'list', '#list': 'list' };
function hashTab(hash) { return HASH_TABS[(hash || '').toLowerCase()] || 'discover'; }

function onTabChange(tab) {
  if (tab === 'discover') {
    syncDiscover();
    if (fx) {
      if (activeDiscoverItem) fx.showItem(activeDiscoverItem);
      if (!fx.active) fx.setActive(true);
    }
  } else if (tab === 'compare') {
    refreshCompare();
  } else if (tab === 'list') {
    renderMerkliste();
  } else if (tab === 'catalog') {
    if (catalogEls.count && catalogState.filtered) countUp(catalogEls.count, catalogState.filtered.length, { format: fmtInt });
  }
}
function switchToTab(tab) {
  if (detailOpen) return;
  closeAllSheets();
  const same = tab === currentTab;
  setTab(tab);
  try { history.replaceState(null, '', '#' + tab); } catch (e) { /* egal */ }
  if (same) {
    const sc = $('.screen[data-screen="' + tab + '"]');
    if (sc) sc.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  }
}
function initTabs() {
  const tabbar = $('#tabbar');
  if (tabbar) {
    tabbar.addEventListener('click', e => {
      const b = e.target.closest('.tab');
      if (!b) return;
      switchToTab(b.dataset.tab);
    });
  }
  try { history.replaceState(null, '', location.pathname + location.search + (location.hash || '#entdecken')); } catch (e) { /* egal */ }
  const startTab = hashTab(location.hash);
  if (startTab !== 'discover') {
    setTab(startTab, { force: true });
    try { history.replaceState(null, '', '#' + startTab); } catch (e) { /* egal */ }
  } else {
    setTab('discover', { force: false });
  }
  window.addEventListener('popstate', () => {
    if (detailOpen) { closeDetail({ fromPopstate: true }); return; }
    const open = anySheetOpen();
    if (open) { closeSheet(open); return; }
    const t = hashTab(location.hash);
    if (t !== currentTab) setTab(t);
  });
}
function initGlobalClicks() {
  document.addEventListener('click', e => {
    const bm = e.target.closest('[data-bookmark]');
    if (bm) { e.preventDefault(); toggleListItem(bm.dataset.bookmark); return; }
    const info = e.target.closest('[data-open-info]');
    if (info) { e.preventDefault(); openSheet($('#infoOverlay')); return; }
    const gt = e.target.closest('[data-goto-tab]');
    if (gt) { e.preventDefault(); switchToTab(gt.dataset.gotoTab); return; }
    const tl = e.target.closest('[data-tab-link]');
    if (tl) { e.preventDefault(); switchToTab(tl.dataset.tabLink); }
  });
}
function isTypingTarget(t) {
  if (!t || !t.tagName) return false;
  const tag = t.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
}
function initGlobalKeys() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const open = anySheetOpen();
      if (open) { e.preventDefault(); closeSheet(open); return; }
      if (detailOpen) { e.preventDefault(); closeDetail(); return; }
      const active = document.activeElement;
      if (active && active.id === 'searchInput' && active.value) {
        catalogEls.search.value = ''; catalogState.query = ''; catalogEls.searchClear.hidden = true; applyCatalog();
      } else if (active && active.id === 'compareSearch' && active.value) {
        compareEls.search.value = ''; compareState.query = ''; compareEls.searchClear.hidden = true; renderCompare();
      }
      return;
    }
    if (e.key === '/' && !detailOpen && !anySheetOpen() && !isTypingTarget(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (currentTab !== 'catalog') switchToTab('catalog');
      setTimeout(() => { if (catalogEls.search) { catalogEls.search.focus(); catalogEls.search.select(); } }, 60);
    }
  });
}
function onMotionPreferenceChange() {
  prefersReduced = motionQuery.matches;
  if (fx) {
    fx.setReduced(prefersReduced);
    if (!prefersReduced) { fx.last = performance.now(); if (fx.active) fx.startLoop(); }
  }
  if (prefersReduced) {
    const veil = $('#sceneVeil');
    if (veil) { veil.style.transition = 'none'; veil.style.opacity = '0'; }
    onDetailMotionChange();
    if (detailOpen && detailEls.sheet) { detailEls.sheet.style.transform = ''; detailEls.sheet.style.opacity = ''; }
  }
  syncDiscover();
}
function initApp() {
  initSheets();
  loadList();
  fx = new AppFX($('#bgCanvas'));
  fx.setReduced(prefersReduced);
  fx.setActive(true);
  initDiscover();
  initDetail();
  initCatalog();
  initCompare();
  initList();
  initInfo();
  initTabs();
  initGlobalClicks();
  initGlobalKeys();
  if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionPreferenceChange);
  else if (motionQuery.addListener) motionQuery.addListener(onMotionPreferenceChange);
  document.addEventListener('visibilitychange', () => {
    if (!fx) return;
    if (document.hidden) { fx.setActive(false); }
    else { fx.setReduced(prefersReduced); fx.setActive(true); }
  });
  window.addEventListener('load', () => { if (fx) { fx.resize(); if (fx.reduced) fx.drawStatic(); } syncDiscover(); }, { once: true });
  // Layout kann sich nach dem ersten Frame leicht ändern (Adressleiste, Fonts)
  requestAnimationFrame(() => { if (fx && activeDiscoverItem) fx.showItem(activeDiscoverItem); syncDiscover(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
