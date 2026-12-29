'use strict';
/* ==========================================================================
   Merkliste (localStorage), Mengen, Summen, App-/Card-Preis-Umschalter
   ========================================================================== */
const LIST_KEY = 'silvester2026_merkliste_v1';
let list = [];
let listLoaded = false;
let cardToggleOn = false;
let toastTimer = 0;
const listEls = {
  overlay: $('#listOverlay'), body: $('#listBody'), foot: $('#listFoot'), sub: $('#listSub'), total: $('#listTotal'),
  totalSide: $('#listTotalSide'), cardToggle: $('#cardToggle'), close: $('#listClose'), openBtn: $('#openListBtn'), note: $('#listNote'),
};
let listReturnFocus = null;

function showOverlay(overlay) {
  overlay.hidden = false;
  document.body.classList.add('no-scroll');
  if (typeof syncStageActivity === 'function') syncStageActivity();
}
function hideOverlay(overlay) {
  overlay.hidden = true;
  if (!document.querySelector('.overlay:not([hidden])')) document.body.classList.remove('no-scroll');
  if (typeof syncStageActivity === 'function') syncStageActivity();
}
function showToast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-visible'), 2600);
}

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
function listQty(id) {
  if (!listLoaded) loadList();
  const e = list.find(x => x.id === id);
  return e ? e.qty : 0;
}
function isInList(id) { return listQty(id) > 0; }

function setBookmarkButton(btn, on, name) {
  const label = on ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen';
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', label + ': ' + name);
  btn.title = label;
  btn.innerHTML = on ? ICON.bookmarkFill : ICON.bookmark;
}
function syncBookmarkButtons() {
  $$('[data-bookmark]').forEach(btn => {
    const it = ITEM_BY_ID.get(btn.dataset.bookmark);
    if (it) setBookmarkButton(btn, isInList(it.id), it.name);
  });
  if (typeof syncDetailBookmark === 'function') syncDetailBookmark();
}

function addToList(id) {
  const it = ITEM_BY_ID.get(id);
  if (!it) return;
  if (!isInList(id)) {
    list.push({ id, qty: 1 });
    saveList(); updateListUI();
    showToast(`${it.name} zur Merkliste hinzugefügt`);
  }
}
function removeFromList(id) {
  const it = ITEM_BY_ID.get(id);
  const before = list.length;
  list = list.filter(x => x.id !== id);
  if (list.length !== before) {
    saveList(); updateListUI();
    if (it) showToast(`${it.name} von der Merkliste entfernt`);
  }
}
function toggleListItem(id) {
  if (isInList(id)) removeFromList(id); else addToList(id);
}
function changeQty(id, delta) {
  const e = list.find(x => x.id === id);
  if (!e) return;
  const next = clamp(e.qty + delta, 1, 99);
  if (next === e.qty) return;
  e.qty = next;
  saveList(); updateListUI();
}

function updateListUI() {
  let totalQty = 0;
  for (const e of list) totalQty += e.qty;
  const badge = document.getElementById('listCountHeader');
  if (badge) badge.textContent = String(totalQty);
  if (listEls.openBtn) listEls.openBtn.setAttribute('aria-label', `Merkliste öffnen (${totalQty} ${plural(totalQty, 'Artikel', 'Artikel')})`);
  syncBookmarkButtons();
  if (typeof syncStageBookmark === 'function') syncStageBookmark();
  renderListDrawer();
}

function listEntryHTML(entry) {
  const it = ITEM_BY_ID.get(entry.id);
  if (!it) return '';
  const r = RETAILER_BY_ID.get(it.retailerId) || { color: '#f6c667' };
  const region = it.regionShort ? ' · ' + it.regionShort : (it.scope ? ' · Netto.de' : '');
  let priceHtml = '', subHtml = '';
  if (it.price == null) {
    priceHtml = `<div class="li-price is-unknown">Preis unbekannt</div>`;
  } else if (cardToggleOn && it.cardPrice != null) {
    priceHtml = `<div class="li-price">${fmtEUR(it.cardPrice)}</div>`;
    subHtml = `<div class="li-old">${fmtEUR(it.price)}</div><div class="li-price-sub">${esc(it.cardLabel || 'App/Card')}</div>`;
  } else {
    priceHtml = `<div class="li-price">${fmtEUR(it.price)}</div>`;
    if (it.cardPrice != null) subHtml = `<div class="li-price-sub">${esc(it.cardLabel || 'App/Card')}: ${fmtEUR(it.cardPrice)}</div>`;
  }
  return `<div class="list-item" data-list-id="${esc(it.id)}">
    <div class="li-thumb">${illustrationSVG(it)}</div>
    <div class="li-main">
      <button class="li-name" type="button" data-open-detail="${esc(it.id)}" title="Details ansehen">${esc(it.name)}</button>
      <div class="li-sub"><span class="retailer-dot" style="--dot:${esc(r.color)}"></span><span>${esc(it.retailer)}${esc(region)} · ${esc(it.fclass)}</span></div>
      <div class="li-controls">
        <div class="qty" role="group" aria-label="Menge für ${esc(it.name)}">
          <button type="button" data-qty="-1" data-id="${esc(it.id)}" aria-label="Menge verringern"${entry.qty <= 1 ? ' disabled' : ''}>${ICON.minus}</button>
          <output aria-label="Menge">${entry.qty}</output>
          <button type="button" data-qty="1" data-id="${esc(it.id)}" aria-label="Menge erhöhen"${entry.qty >= 99 ? ' disabled' : ''}>${ICON.plus}</button>
        </div>
        <div class="li-right">${priceHtml}${subHtml}</div>
        <button class="li-remove" type="button" data-remove="${esc(it.id)}" aria-label="${esc(it.name)} von der Merkliste entfernen" title="Entfernen">${ICON.trash}</button>
      </div>
    </div>
  </div>`;
}

function renderListDrawer() {
  if (!listEls.body) return;
  const positions = list.length;
  let totalQty = 0;
  for (const e of list) totalQty += e.qty;
  listEls.sub.textContent = positions ? `${positions} ${plural(positions, 'Position', 'Positionen')} · ${totalQty} ${plural(totalQty, 'Artikel', 'Artikel')}` : 'Noch keine Artikel';
  if (positions === 0) {
    listEls.body.innerHTML = `<div class="drawer-empty">
      <div class="empty-icon" aria-hidden="true">${ICON.bookmark}</div>
      <h3>Noch ganz leer.</h3>
      <p>Tippe auf das Lesezeichen eines Artikels, um Feuerwerk für Silvester zu sammeln. Die Gesamtsumme wird automatisch berechnet.</p>
      <button class="btn btn-primary" type="button" data-goto-catalog>Zur Bühne</button>
    </div>`;
    listEls.foot.hidden = true;
    return;
  }
  listEls.foot.hidden = false;
  listEls.body.innerHTML = list.map(listEntryHTML).join('');
  listEls.cardToggle.checked = cardToggleOn;

  let total = 0, unknown = 0, savings = 0, regular = 0, cardApplied = 0;
  for (const entry of list) {
    const it = ITEM_BY_ID.get(entry.id);
    if (!it) continue;
    if (it.price == null) { unknown += 1; continue; }
    const eff = cardToggleOn && it.cardPrice != null ? it.cardPrice : it.price;
    total += eff * entry.qty;
    regular += it.price * entry.qty;
    if (cardToggleOn && it.cardPrice != null) { savings += (it.price - it.cardPrice) * entry.qty; cardApplied += 1; }
  }
  listEls.total.textContent = fmtEUR(Math.round(total * 100) / 100);
  let side = '';
  if (cardToggleOn && savings > 0.004) side += `<span class="save">Du sparst ${fmtEUR(Math.round(savings * 100) / 100)} mit App/Card</span>`;
  else if (cardToggleOn) side += `<span>Keine App-/Card-Preise in der Auswahl – reguläre Preise</span>`;
  else side += `<span>Reguläre Preise, ohne App-/Card-Rabatt</span>`;
  if (unknown > 0) side += `<span class="warn">${unknown} ${plural(unknown, 'Artikel', 'Artikel')} ohne Preis nicht eingerechnet</span>`;
  listEls.totalSide.innerHTML = side;
  listEls.note.textContent = cardToggleOn
    ? 'App-/Card-Preise gelten nur mit dem jeweiligen Programm; ohne Programm zahlst du den regulären Preis. Die Merkliste wird nur lokal in deinem Browser gespeichert und nicht übertragen. Preise ohne Gewähr.'
    : 'Die Merkliste wird nur lokal in deinem Browser gespeichert und nicht übertragen. Preise ohne Gewähr, solange der Vorrat reicht.';
}

function openList() {
  if (typeof closeDetail === 'function') closeDetail();
  if (typeof closeCompare === 'function') closeCompare();
  listReturnFocus = document.activeElement;
  showOverlay(listEls.overlay);
  renderListDrawer();
  setTimeout(() => listEls.close.focus(), 30);
}
function closeList() {
  if (listEls.overlay.hidden) return;
  hideOverlay(listEls.overlay);
  if (listReturnFocus && document.contains(listReturnFocus)) { try { listReturnFocus.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
  listReturnFocus = null;
}

function initList() {
  loadList();
  if (listEls.openBtn) listEls.openBtn.addEventListener('click', openList);
  listEls.close.addEventListener('click', closeList);
  listEls.overlay.addEventListener('click', e => { if (e.target === listEls.overlay) closeList(); });
  listEls.cardToggle.addEventListener('change', () => { cardToggleOn = listEls.cardToggle.checked; renderListDrawer(); });
  listEls.body.addEventListener('click', e => {
    const q = e.target.closest('[data-qty]');
    if (q) { changeQty(q.dataset.id, parseInt(q.dataset.qty, 10)); return; }
    const rm = e.target.closest('[data-remove]');
    if (rm) { removeFromList(rm.dataset.remove); return; }
    const go = e.target.closest('[data-goto-catalog]');
    if (go) {
      closeList();
      const k = document.getElementById('katalog');
      if (k) k.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
      const s = document.getElementById('searchInput');
      if (s) setTimeout(() => { try { s.focus({ preventScroll: true }); } catch (err) { /* egal */ } }, 350);
      return;
    }
    const od = e.target.closest('[data-open-detail]');
    if (od) { const id = od.dataset.openDetail; closeList(); if (typeof openDetail === 'function') openDetail(id); }
  });
  const showBtn = document.getElementById('listShowBtn');
  if (showBtn) showBtn.addEventListener('click', () => {
    const items = list.map(entry => ITEM_BY_ID.get(entry.id)).filter(Boolean);
    if (!items.length) return;
    const focusBack = listReturnFocus;
    closeList();
    if (typeof openCinema === 'function') openCinema(items);
    if (focusBack) cinemaReturnFocus = focusBack;
  });
  updateListUI();
}
