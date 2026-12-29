'use strict';
/* ==========================================================================
   Zustand: Merkliste, Zählanimation, Federphysik, Tabs, Bottom Sheets
   ========================================================================== */
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let prefersReduced = motionQuery.matches;

const ICO = {
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17.2 6.5 21V4.5Z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17.2 6.5 21V4.5Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m0 0-5-5m5 5-5 5"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2m-8 0 1 13h8l1-13M10 11v6M14 11v6"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  chevronUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.2v.2"/></svg>',
};

/* ---------- Toast ---------- */
let toastTimer = 0;
function showToast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-visible'), 2300);
}

/* ---------- Merkliste (localStorage) ---------- */
const LIST_KEY = 'silvester2026_merkliste_v1';
let list = [];
let listLoaded = false;
let cardToggleOn = false;
const listHooks = [];
function onListChange(fn) { listHooks.push(fn); }

function loadList() {
  list = [];
  try {
    const raw = localStorage.getItem(LIST_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        const seen = new Set();
        for (const x of arr) {
          if (!x || !ITEM_BY_ID.has(x.id) || seen.has(x.id)) continue;
          seen.add(x.id);
          const q = parseInt(x.qty, 10);
          list.push({ id: x.id, qty: q >= 1 ? Math.min(99, q) : 1 });
        }
      }
    }
  } catch (e) { list = []; }
  listLoaded = true;
}
function saveList() { try { localStorage.setItem(LIST_KEY, JSON.stringify(list)); } catch (e) { /* Speicher nicht verfügbar */ } }
function listQty(id) { if (!listLoaded) loadList(); const e = list.find(x => x.id === id); return e ? e.qty : 0; }
function isInList(id) { return listQty(id) > 0; }
function listTotalQty() { if (!listLoaded) loadList(); let n = 0; for (const e of list) n += e.qty; return n; }

function setSaveButton(btn, on, name) {
  if (!btn) return;
  const label = on ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen';
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', label + (name ? ': ' + name : ''));
  btn.title = label;
  btn.innerHTML = on ? ICO.bookmarkFill : ICO.bookmark;
}
function syncBookmarkButtons() {
  if (!listLoaded) loadList();
  $$('[data-bookmark]').forEach(btn => {
    const it = ITEM_BY_ID.get(btn.dataset.bookmark);
    if (it) setSaveButton(btn, isInList(it.id), it.name);
  });
  const badge = $('#tabListBadge');
  if (badge) {
    const n = listTotalQty();
    badge.textContent = String(n);
    badge.hidden = n === 0;
  }
}
function updateListUI() {
  if (!listLoaded) loadList();
  syncBookmarkButtons();
  for (const fn of listHooks) { try { fn(); } catch (e) { /* Modul noch nicht bereit */ } }
}
function addToList(id) {
  if (!listLoaded) loadList();
  const it = ITEM_BY_ID.get(id);
  if (!it) return;
  if (!isInList(id)) {
    list.push({ id, qty: 1 });
    saveList(); updateListUI();
    showToast(`${it.name} gemerkt`);
  }
}
function removeFromList(id) {
  if (!listLoaded) loadList();
  const it = ITEM_BY_ID.get(id);
  const before = list.length;
  list = list.filter(x => x.id !== id);
  if (list.length !== before) {
    saveList(); updateListUI();
    if (it) showToast(`${it.name} entfernt`);
  }
}
function toggleListItem(id) { if (isInList(id)) removeFromList(id); else addToList(id); }
function changeQty(id, delta) {
  if (!listLoaded) loadList();
  const e = list.find(x => x.id === id);
  if (!e) return;
  const next = clamp(e.qty + delta, 1, 99);
  if (next === e.qty) return;
  e.qty = next;
  saveList(); updateListUI();
}

/* ---------- Sanftes Hochzählen ---------- */
function countUp(el, to, opts = {}) {
  if (!el) return;
  const fmt = opts.format || fmtInt;
  if (to == null || !isFinite(to)) { el.textContent = opts.unknownText || 'unbekannt'; el._cuVal = null; return; }
  const prev = (typeof el._cuVal === 'number' && isFinite(el._cuVal)) ? el._cuVal : (opts.from != null ? opts.from : 0);
  const start = opts.restart ? (opts.from != null ? opts.from : 0) : prev;
  if (prefersReduced || opts.instant || Math.abs(to - start) < 0.004) {
    el._cuVal = to; el.textContent = fmt(to); return;
  }
  const dur = opts.duration || 780;
  const t0 = performance.now();
  if (el._cuRaf) cancelAnimationFrame(el._cuRaf);
  const tick = now => {
    const p = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    const cur = start + (to - start) * eased;
    el._cuVal = cur;
    el.textContent = fmt(cur);
    if (p < 1) el._cuRaf = requestAnimationFrame(tick);
    else { el._cuVal = to; el.textContent = fmt(to); el._cuRaf = 0; }
  };
  el._cuRaf = requestAnimationFrame(tick);
}
const fmtPrice2 = v => fmtEUR(Math.round(v * 100) / 100);

/* ---------- Federphysik (nur transform/opacity) ---------- */
function springPhysics(from, to, opts = {}) {
  let x = from, v = opts.v0 || 0, cancelled = false, raf = 0;
  const k = opts.stiffness || 360, c = opts.damping || 34, m = opts.mass || 1;
  let last = performance.now();
  const step = now => {
    if (cancelled) return;
    let dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    if (dt <= 0) dt = 0.016;
    const a = (-k * (x - to) - c * v) / m;
    v += a * dt; x += v * dt;
    if (Math.abs(x - to) < 0.35 && Math.abs(v) < 4) {
      if (opts.onUpdate) opts.onUpdate(to, 0);
      if (opts.onDone) opts.onDone();
      return;
    }
    if (opts.onUpdate) opts.onUpdate(x, v);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => { cancelled = true; cancelAnimationFrame(raf); };
}

/* ---------- Shared-Element-Namen ---------- */
const vtSupported = typeof document.startViewTransition === 'function';
function setVtNames(scope, on) {
  if (!scope) return;
  $$('[data-vt]', scope).forEach(el => {
    if (on) el.style.viewTransitionName = 'vt-' + el.dataset.vt;
    else el.style.viewTransitionName = '';
  });
}

/* ---------- Tabs ---------- */
const TAB_ORDER = ['discover', 'catalog', 'compare', 'list'];
let currentTab = 'discover';
function setTab(tab, opts = {}) {
  if (!TAB_ORDER.includes(tab)) tab = 'discover';
  const changed = tab !== currentTab;
  currentTab = tab;
  document.body.dataset.tab = tab;
  $$('.screen').forEach(s => { s.hidden = s.dataset.screen !== tab; });
  $$('.tab', $('#tabbar')).forEach(b => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('is-active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const ind = $('#tabIndicator');
  if (ind) ind.style.transform = `translate3d(${TAB_ORDER.indexOf(tab) * 100}%,0,0)`;
  if ((changed || opts.force) && typeof onTabChange === 'function') onTabChange(tab, changed);
}

/* ---------- Bottom Sheets ---------- */
function openSheet(overlay, onOpen) {
  if (!overlay) return;
  clearTimeout(overlay._closeTimer);
  overlay._returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  overlay.hidden = false;
  overlay.classList.remove('is-dragging', 'is-open');
  const sheet = overlay.querySelector('.sheet');
  if (sheet) sheet.style.transform = '';
  const bd = overlay.querySelector('.sheet-backdrop');
  if (bd) bd.style.opacity = '';
  requestAnimationFrame(() => requestAnimationFrame(() => { overlay.classList.add('is-open'); }));
  if (onOpen) onOpen();
  if (window.matchMedia('(hover:hover) and (pointer:fine)').matches) {
    setTimeout(() => {
      if (overlay.hidden) return;
      const f = overlay.querySelector('button:not([disabled])');
      if (f) { try { f.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
    }, 430);
  }
}
function closeSheet(overlay) {
  if (!overlay || overlay.hidden) return;
  overlay.classList.remove('is-open', 'is-dragging');
  const sheet = overlay.querySelector('.sheet');
  if (sheet) sheet.style.transform = '';
  const bd = overlay.querySelector('.sheet-backdrop');
  if (bd) bd.style.opacity = '';
  clearTimeout(overlay._closeTimer);
  overlay._closeTimer = setTimeout(() => {
    overlay.hidden = true;
    overlay.classList.remove('is-dragging');
    const rf = overlay._returnFocus;
    overlay._returnFocus = null;
    if (rf && rf.isConnected) { try { rf.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
  }, 540);
}
function bindSheetDrag(overlay) {
  const sheet = overlay.querySelector('.sheet');
  const handle = overlay.querySelector('[data-sheet-drag]');
  const bd = overlay.querySelector('.sheet-backdrop');
  if (!sheet || !handle) return;
  let active = false, startY = 0, lastY = 0, lastT = 0, y = 0, startT = 0, pid = null;
  const setY = val => {
    y = Math.max(0, val);
    sheet.style.transform = `translate3d(0,${y}px,0)`;
    if (bd) bd.style.opacity = String(Math.max(0, 1 - y / 420));
  };
  const finish = () => {
    if (!active) return;
    active = false;
    try { if (pid != null) handle.releasePointerCapture(pid); } catch (e) { /* egal */ }
    overlay.classList.remove('is-dragging');
    const dt = Math.max(1, performance.now() - startT);
    const vel = y / dt;
    const dist = Math.min(window.innerHeight * 0.9, sheet.offsetHeight || 500);
    if (y > 96 || vel > 0.5) {
      sheet.style.transition = 'none';
      sheet.style.transform = `translate3d(0,${dist}px,0)`;
      if (bd) bd.style.opacity = '0';
      requestAnimationFrame(() => { sheet.style.transition = ''; });
      clearTimeout(overlay._closeTimer);
      overlay.classList.remove('is-open');
      overlay._closeTimer = setTimeout(() => {
        overlay.hidden = true;
        sheet.style.transition = ''; sheet.style.transform = '';
        if (bd) bd.style.opacity = '';
        overlay._returnFocus = null;
      }, 280);
    } else {
      sheet.style.transition = 'transform .46s cubic-bezier(.22,1,.36,1)';
      sheet.style.transform = '';
      if (bd) { bd.style.transition = 'opacity .3s ease'; bd.style.opacity = ''; }
      setTimeout(() => { sheet.style.transition = ''; if (bd) bd.style.transition = ''; }, 470);
    }
  };
  handle.addEventListener('pointerdown', e => {
    if (e.button != null && e.button !== 0) return;
    active = true; pid = e.pointerId; startY = e.clientY; lastY = startY; y = 0; startT = performance.now(); lastT = startT;
    overlay.classList.add('is-dragging');
    sheet.style.transition = 'none';
    if (bd) bd.style.transition = 'none';
    try { handle.setPointerCapture(pid); } catch (err) { /* egal */ }
  });
  handle.addEventListener('pointermove', e => {
    if (!active) return;
    const dy = e.clientY - startY;
    lastY = e.clientY; lastT = performance.now();
    if (dy > 0) setY(dy);
  });
  const end = () => finish();
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
function initSheets() {
  $$('.sheet-overlay').forEach(ov => {
    bindSheetDrag(ov);
    ov.addEventListener('click', e => {
      if (e.target.closest('[data-sheet-close]') || e.target.classList.contains('sheet-backdrop')) closeSheet(ov);
    });
  });
}
function anySheetOpen() {
  const open = $$('.sheet-overlay').filter(ov => !ov.hidden && ov.classList.contains('is-open'));
  return open.length ? open[open.length - 1] : null;
}
function closeAllSheets() { $$('.sheet-overlay').forEach(ov => closeSheet(ov)); }
