'use strict';
/* ==========================================================================
   Katalog: Suche, Chips, Filter-Bottom-Sheet, Sortierung, Nachladen
   ========================================================================== */
const PAGE_SIZE = 20;
const catalogState = {
  query: '', tokens: [], retailers: new Set(), categories: new Set(), fclass: '',
  priceMin: null, priceMax: null, onlyCompare: false, sort: 'default', visible: PAGE_SIZE, filtered: [],
};
const SORTS = [
  ['default', 'Standard'], ['price-asc', 'Preis aufsteigend'], ['price-desc', 'Preis absteigend'],
  ['name-asc', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['shots-desc', 'Schusszahl'],
  ['saving-desc', 'Größte Ersparnis'], ['per-shot-asc', 'Preis pro Schuss'],
];
const catalogEls = {};
let catalogSearchTimer = 0, catalogPriceTimer = 0;

function catalogDebounce(fn, ms) { let t = 0; return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); }; }

function catalogHasActive() {
  return !!(catalogState.query.trim() || catalogState.retailers.size || catalogState.categories.size || catalogState.fclass || catalogState.priceMin != null || catalogState.priceMax != null || catalogState.onlyCompare);
}
function catalogPanelCount() {
  let n = catalogState.retailers.size;
  if (catalogState.fclass) n += 1;
  if (catalogState.priceMin != null || catalogState.priceMax != null) n += 1;
  if (catalogState.onlyCompare) n += 1;
  return n;
}
function updateCatalogTokens() {
  catalogState.tokens = catalogState.query.trim().toLowerCase().split(/\s+/).filter(Boolean).map(t => ({ a: foldSimple(t), b: foldTrans(t) }));
}
function catalogMatches(it) {
  if (catalogState.retailers.size && !catalogState.retailers.has(it.retailerId)) return false;
  if (catalogState.categories.size && !catalogState.categories.has(it.category)) return false;
  if (catalogState.fclass && it.fclass !== catalogState.fclass) return false;
  if (catalogState.priceMin != null || catalogState.priceMax != null) {
    if (it.price == null) return false;
    if (catalogState.priceMin != null && it.price < catalogState.priceMin - 1e-9) return false;
    if (catalogState.priceMax != null && it.price > catalogState.priceMax + 1e-9) return false;
  }
  if (catalogState.onlyCompare) {
    const g = GROUP_BY_ITEM.get(it.id);
    if (!g || g.saving <= 0.004) return false;
  }
  if (catalogState.tokens.length) {
    for (const t of catalogState.tokens) {
      if (!it._s1.includes(t.a) && !it._s2.includes(t.b)) return false;
    }
  }
  return true;
}
function nullsLast(a, b, dir) {
  const an = a == null || !isFinite(a), bn = b == null || !isFinite(b);
  if (an && bn) return 0;
  if (an) return 1;
  if (bn) return -1;
  return dir * (a - b);
}
function catalogSort(arr) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true }) || (a._idx || 0) - (b._idx || 0);
  const priceAsc = (a, b) => nullsLast(a.price, b.price, 1) || (a._idx || 0) - (b._idx || 0);
  const list = arr.slice();
  switch (catalogState.sort) {
    case 'price-asc': list.sort(priceAsc); break;
    case 'price-desc': list.sort((a, b) => nullsLast(a.price, b.price, -1) || (a._idx || 0) - (b._idx || 0)); break;
    case 'name-asc': list.sort(byName); break;
    case 'name-desc': list.sort((a, b) => byName(b, a)); break;
    case 'shots-desc': list.sort((a, b) => nullsLast(a.shots, b.shots, -1) || priceAsc(a, b)); break;
    case 'saving-desc': list.sort((a, b) => {
      const ga = GROUP_BY_ITEM.get(a.id), gb = GROUP_BY_ITEM.get(b.id);
      const sa = ga ? ga.saving : -1, sb = gb ? gb.saving : -1;
      return nullsLast(sb, sa, 1) || nullsLast(a.price, b.price, 1) || (a._idx || 0) - (b._idx || 0);
    }); break;
    case 'per-shot-asc': list.sort((a, b) => {
      const va = (a.price != null && a.shots > 0) ? a.price / a.shots : null;
      const vb = (b.price != null && b.shots > 0) ? b.price / b.shots : null;
      return nullsLast(va, vb, 1) || priceAsc(a, b);
    }); break;
  }
  return list;
}

function buildCategoryChips() {
  let html = `<button class="chip" type="button" data-cat="" aria-pressed="true">Alle <b>${fmtInt(META.totalOffers)}</b></button>`;
  for (const cat of CATEGORY_ORDER) {
    const n = META.categoryCounts[cat] || 0;
    if (!n) continue;
    html += `<button class="chip" type="button" data-cat="${esc(cat)}" aria-pressed="false">${esc(cat)} <b>${fmtInt(n)}</b></button>`;
  }
  catalogEls.categoryChips.innerHTML = html;
}
function cardHTML(it) {
  const r = retailerOf(it);
  const inList = isInList(it.id);
  const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : (it.brand && it.brand !== 'unbekannt' ? it.brand : 'Hersteller unbekannt');
  const subBits = [];
  if (it.shots != null) subBits.push(fmtInt(it.shots) + ' Schuss');
  if (it.durationSec != null) subBits.push(fmtDuration(it.durationSec));
  if (it.flags && it.flags.includes('Neu')) subBits.push('Neu');
  return `<article class="p-card" data-id="${esc(it.id)}" tabindex="0" role="button" aria-label="Details zu ${esc(it.name)} öffnen">
    <div class="p-thumb" aria-hidden="true">${illustrationSVG(it)}</div>
    <div class="p-info">
      <p class="p-top"><span class="p-cat" data-vt="tag">${esc(it.category)}</span>${it.fclass ? `<span class="p-fclass">· ${esc(it.fclass)}</span>` : ''}</p>
      <h3 class="p-name" data-vt="title">${esc(it.name)}</h3>
      <p class="p-sub">${esc(maker)}${subBits.length ? ' · ' + esc(subBits.join(' · ')) : ''}</p>
      <div class="p-bottom">
        <span class="p-price${it.price == null ? ' is-unknown' : ''}" data-vt="price">${it.price == null ? 'Preis unbekannt' : fmtEUR(it.price)}</span>
        <span class="p-retailer"><i class="retailer-dot" style="--dot:${esc(r.color)}"></i>${esc(retailerLabel(it))}</span>
      </div>
    </div>
    <button class="p-save" type="button" data-bookmark="${esc(it.id)}" aria-pressed="${inList}" aria-label="${inList ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen'}: ${esc(it.name)}" title="Merken">${inList ? ICO.bookmarkFill : ICO.bookmark}</button>
  </article>`;
}
function renderCatalogCards() {
  const items = catalogState.filtered;
  const total = items.length;
  const slice = items.slice(0, catalogState.visible);
  if (!slice.length) {
    catalogEls.cards.innerHTML = '';
    catalogEls.empty.hidden = false;
  } else {
    catalogEls.empty.hidden = true;
    catalogEls.cards.innerHTML = slice.map(cardHTML).join('');
  }
  catalogEls.loadMoreWrap.hidden = total <= catalogState.visible;
  catalogEls.loadMoreInfo.textContent = total ? `Zeigt ${Math.min(slice.length, total)} von ${fmtInt(total)}` : '';
  catalogEls.resultLine.textContent = `${fmtInt(total)} ${plural(total, 'Angebot', 'Angebote')} · ${SORTS.find(s => s[0] === catalogState.sort)[1]}`;
  countUp(catalogEls.count, total, { format: fmtInt });
  syncBookmarkButtons();
}
function activeFilterChipsHTML() {
  const out = [];
  if (catalogState.query.trim()) out.push(`<button class="chip-remove" type="button" data-clear="query">„${esc(catalogState.query.trim())}“ ${ICO.x}</button>`);
  if (catalogState.fclass) out.push(`<button class="chip-remove" type="button" data-clear="class">Klasse ${esc(catalogState.fclass)} ${ICO.x}</button>`);
  if (catalogState.priceMin != null || catalogState.priceMax != null) {
    let lbl = 'Preis ';
    if (catalogState.priceMin != null && catalogState.priceMax != null) lbl += fmtInt(catalogState.priceMin) + '–' + fmtInt(catalogState.priceMax) + ' €';
    else if (catalogState.priceMax != null) lbl += 'bis ' + fmtInt(catalogState.priceMax) + ' €';
    else lbl += 'ab ' + fmtInt(catalogState.priceMin) + ' €';
    out.push(`<button class="chip-remove" type="button" data-clear="price">${esc(lbl)} ${ICO.x}</button>`);
  }
  for (const rid of catalogState.retailers) {
    const r = RETAILER_BY_ID.get(rid);
    out.push(`<button class="chip-remove" type="button" data-clear-retailer="${esc(rid)}">${esc(r ? r.name : rid)} ${ICO.x}</button>`);
  }
  if (catalogState.onlyCompare) out.push(`<button class="chip-remove" type="button" data-clear="compare">Mit Preisvorteil ${ICO.x}</button>`);
  if (out.length && catalogHasActive()) out.push('<button class="chip-clear" type="button" data-clear="all">Alle löschen</button>');
  return out.join('');
}
function syncCatalogControls() {
  if (!catalogEls.categoryChips) return;
  $$('.chip', catalogEls.categoryChips).forEach(b => {
    const v = b.dataset.cat;
    const on = v === '' ? catalogState.categories.size === 0 : (catalogState.categories.size === 1 && catalogState.categories.has(v));
    b.setAttribute('aria-pressed', String(on));
  });
  catalogEls.searchClear.hidden = !catalogState.query;
  catalogEls.activeFilters.innerHTML = activeFilterChipsHTML();
  catalogEls.emptyReset.disabled = false;
  const n = catalogPanelCount();
  catalogEls.filterBadge.hidden = n === 0;
  catalogEls.filterBadge.textContent = String(n);
  syncFilterSheetUI();
}
function applyCatalog(opts = {}) {
  if (opts.resetVisible !== false) catalogState.visible = PAGE_SIZE;
  updateCatalogTokens();
  catalogState.filtered = catalogSort(ITEMS.filter(catalogMatches));
  renderCatalogCards();
  syncCatalogControls();
  if (typeof catalogEls.applyBtn !== 'undefined' && catalogEls.applyBtn) {
    const n = catalogState.filtered.length;
    catalogEls.applyBtn.textContent = `${fmtInt(n)} ${plural(n, 'Angebot', 'Angebote')} anzeigen`;
  }
}
function resetCatalog() {
  catalogState.query = ''; catalogState.retailers = new Set(); catalogState.categories = new Set();
  catalogState.fclass = ''; catalogState.priceMin = null; catalogState.priceMax = null;
  catalogState.onlyCompare = false; catalogState.sort = 'default';
  if (catalogEls.search) catalogEls.search.value = '';
  if (catalogEls.priceMin) catalogEls.priceMin.value = '';
  if (catalogEls.priceMax) catalogEls.priceMax.value = '';
  if (catalogEls.onlyCompare) catalogEls.onlyCompare.checked = false;
  applyCatalog();
}

function buildFilterSheet() {
  const presets = [
    ['budget', 'Unter 25 €'], ['batterie', 'Batterien'], ['rakete', 'Raketen'],
    ['f1', 'F1 ab 12'], ['compare', 'Mit Preisvorteil'],
  ];
  const sortChips = SORTS.map(s => `<button class="chip" type="button" data-sort="${esc(s[0])}" aria-pressed="${catalogState.sort === s[0]}">${esc(s[1])}</button>`).join('');
  const retailerChips = META.retailers.map(r => {
    const st = RETAILER_STATS_BY_ID.get(r.id);
    return `<button class="chip" type="button" data-retailer="${esc(r.id)}" aria-pressed="false"><span class="retailer-dot" style="--dot:${esc(r.color)}"></span>${esc(r.name)} <b>${st ? st.count : 0}</b></button>`;
  }).join('');
  catalogEls.filterBody.innerHTML = `
    <div class="f-section">
      <p class="f-title">Schnell</p>
      <div class="f-chips">${presets.map(p => `<button class="chip" type="button" data-preset="${p[0]}" aria-pressed="false">${esc(p[1])}</button>`).join('')}</div>
    </div>
    <div class="f-section">
      <p class="f-title">Sortierung</p>
      <div class="f-chips" id="filterSortChips">${sortChips}</div>
    </div>
    <div class="f-section">
      <p class="f-title">Klasse</p>
      <div class="f-chips" id="filterClassChips">
        <button class="chip" type="button" data-class="" aria-pressed="true">Alle</button>
        <button class="chip" type="button" data-class="F1" aria-pressed="false">F1 · ab 12</button>
        <button class="chip" type="button" data-class="F2" aria-pressed="false">F2 · ab 18</button>
      </div>
    </div>
    <div class="f-section">
      <p class="f-title">Preis in Euro</p>
      <div class="price-fields">
        <label class="price-field">von <input id="priceMin" type="number" min="0" max="300" step="1" inputmode="numeric" placeholder="0" aria-label="Mindestpreis in Euro"><span>€</span></label>
        <label class="price-field">bis <input id="priceMax" type="number" min="0" max="300" step="1" inputmode="numeric" placeholder="249" aria-label="Höchstpreis in Euro"><span>€</span></label>
      </div>
    </div>
    <div class="f-section">
      <p class="f-title">Händler</p>
      <div class="f-chips" id="filterRetailerChips">${retailerChips}</div>
    </div>
    <div class="f-section">
      <label class="switch-row f-switch" for="onlyCompareToggle">
        <span class="switch-copy">Nur mit Preisvorteil<small>Nur Produkte mit günstigerem Vergleichsangebot.</small></span>
        <input type="checkbox" id="onlyCompareToggle">
        <span class="switch-ui" aria-hidden="true"></span>
      </label>
    </div>`;
  catalogEls.priceMin = $('#priceMin');
  catalogEls.priceMax = $('#priceMax');
  catalogEls.onlyCompare = $('#onlyCompareToggle');

  const setPriceFromInputs = () => {
    const mn = catalogEls.priceMin.value.trim();
    const mx = catalogEls.priceMax.value.trim();
    const a = mn === '' ? null : Math.max(0, parseFloat(mn.replace(',', '.')));
    const b = mx === '' ? null : Math.max(0, parseFloat(mx.replace(',', '.')));
    catalogState.priceMin = (a != null && isFinite(a)) ? a : null;
    catalogState.priceMax = (b != null && isFinite(b)) ? b : null;
    applyCatalog();
  };
  const debouncedPrice = catalogDebounce(setPriceFromInputs, 280);
  catalogEls.priceMin.addEventListener('input', debouncedPrice);
  catalogEls.priceMax.addEventListener('input', debouncedPrice);
  catalogEls.onlyCompare.addEventListener('change', () => { catalogState.onlyCompare = catalogEls.onlyCompare.checked; applyCatalog(); });

  catalogEls.filterBody.addEventListener('click', e => {
    const preset = e.target.closest('[data-preset]');
    if (preset) {
      const p = preset.dataset.preset;
      if (p === 'budget') {
        if (catalogState.priceMax === 25 && catalogState.priceMin == null) { catalogState.priceMax = null; }
        else { catalogState.priceMin = null; catalogState.priceMax = 25; }
      } else if (p === 'batterie' || p === 'rakete') {
        const cat = p === 'batterie' ? 'Batterie' : 'Rakete';
        if (catalogState.categories.size === 1 && catalogState.categories.has(cat)) catalogState.categories = new Set();
        else catalogState.categories = new Set([cat]);
      } else if (p === 'f1') {
        catalogState.fclass = catalogState.fclass === 'F1' ? '' : 'F1';
      } else if (p === 'compare') {
        catalogState.onlyCompare = !catalogState.onlyCompare;
      }
      applyCatalog();
      return;
    }
    const sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) { catalogState.sort = sortBtn.dataset.sort; applyCatalog(); return; }
    const classBtn = e.target.closest('[data-class]');
    if (classBtn) { catalogState.fclass = classBtn.dataset.class || ''; applyCatalog(); return; }
    const retailBtn = e.target.closest('[data-retailer]');
    if (retailBtn) {
      const id = retailBtn.dataset.retailer;
      if (catalogState.retailers.has(id)) catalogState.retailers.delete(id); else catalogState.retailers.add(id);
      applyCatalog();
    }
  });
}
function syncFilterSheetUI() {
  if (!catalogEls.filterBody || !catalogEls.filterBody.innerHTML) return;
  $$('[data-sort]', catalogEls.filterBody).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === catalogState.sort)));
  $$('[data-class]', catalogEls.filterBody).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.class || '') === catalogState.fclass)));
  $$('[data-retailer]', catalogEls.filterBody).forEach(b => b.setAttribute('aria-pressed', String(catalogState.retailers.has(b.dataset.retailer))));
  $$('[data-preset]', catalogEls.filterBody).forEach(b => {
    const p = b.dataset.preset;
    let on = false;
    if (p === 'budget') on = catalogState.priceMax === 25 && catalogState.priceMin == null;
    else if (p === 'batterie') on = catalogState.categories.size === 1 && catalogState.categories.has('Batterie');
    else if (p === 'rakete') on = catalogState.categories.size === 1 && catalogState.categories.has('Rakete');
    else if (p === 'f1') on = catalogState.fclass === 'F1';
    else if (p === 'compare') on = catalogState.onlyCompare;
    b.setAttribute('aria-pressed', String(on));
  });
  if (catalogEls.onlyCompare) catalogEls.onlyCompare.checked = catalogState.onlyCompare;
  if (catalogEls.priceMin && document.activeElement !== catalogEls.priceMin) {
    catalogEls.priceMin.value = catalogState.priceMin != null ? String(catalogState.priceMin) : '';
  }
  if (catalogEls.priceMax && document.activeElement !== catalogEls.priceMax) {
    catalogEls.priceMax.value = catalogState.priceMax != null ? String(catalogState.priceMax) : '';
  }
  if (catalogEls.applyBtn) {
    const n = catalogState.filtered.length;
    catalogEls.applyBtn.textContent = `${fmtInt(n)} ${plural(n, 'Angebot', 'Angebote')} anzeigen`;
  }
}
function onCatalogSearchInput() {
  catalogState.query = catalogEls.search.value;
  applyCatalog();
}

function initCatalog() {
  prepareSearch();
  catalogEls.screen = $('#screen-catalog');
  catalogEls.categoryChips = $('#categoryChips');
  catalogEls.activeFilters = $('#activeFilters');
  catalogEls.cards = $('#productCards');
  catalogEls.empty = $('#catalogEmpty');
  catalogEls.emptyReset = $('#emptyReset');
  catalogEls.loadMoreWrap = $('#loadMoreWrap');
  catalogEls.loadMoreBtn = $('#loadMoreBtn');
  catalogEls.loadMoreInfo = $('#loadMoreInfo');
  catalogEls.resultLine = $('#resultLine');
  catalogEls.count = $('#catalogCount');
  catalogEls.search = $('#searchInput');
  catalogEls.searchClear = $('#searchClear');
  catalogEls.filterBadge = $('#filterBadge');
  catalogEls.openFilterBtn = $('#openFilterBtn');
  catalogEls.filterOverlay = $('#filterOverlay');
  catalogEls.filterBody = $('#filterBody');
  catalogEls.filterReset = $('#filterReset');
  catalogEls.applyBtn = $('#filterApply');
  if (!catalogEls.screen) return;

  buildCategoryChips();
  buildFilterSheet();

  const debouncedSearch = catalogDebounce(onCatalogSearchInput, 170);
  catalogEls.search.addEventListener('input', () => { catalogEls.searchClear.hidden = !catalogEls.search.value; debouncedSearch(); });
  catalogEls.searchClear.addEventListener('click', () => {
    catalogEls.search.value = ''; catalogState.query = ''; catalogEls.searchClear.hidden = true; applyCatalog(); catalogEls.search.focus();
  });
  catalogEls.categoryChips.addEventListener('click', e => {
    const chip = e.target.closest('[data-cat]');
    if (!chip) return;
    const v = chip.dataset.cat;
    if (v === '') catalogState.categories = new Set();
    else if (catalogState.categories.size === 1 && catalogState.categories.has(v)) catalogState.categories = new Set();
    else catalogState.categories = new Set([v]);
    applyCatalog();
  });
  catalogEls.activeFilters.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.clear === 'all') { resetCatalog(); return; }
    if (b.dataset.clear === 'query') { catalogState.query = ''; catalogEls.search.value = ''; }
    else if (b.dataset.clear === 'class') catalogState.fclass = '';
    else if (b.dataset.clear === 'price') { catalogState.priceMin = null; catalogState.priceMax = null; }
    else if (b.dataset.clear === 'compare') catalogState.onlyCompare = false;
    else if (b.dataset.clearRetailer) catalogState.retailers.delete(b.dataset.clearRetailer);
    applyCatalog();
  });
  catalogEls.cards.addEventListener('click', e => {
    if (e.target.closest('[data-bookmark]')) return;
    const card = e.target.closest('.p-card');
    if (card) openDetail(card.dataset.id, card);
  });
  catalogEls.cards.addEventListener('keydown', e => {
    if (e.target.closest('[data-bookmark]')) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.p-card')) {
      e.preventDefault();
      const card = e.target.closest('.p-card');
      openDetail(card.dataset.id, card);
    }
  });
  catalogEls.loadMoreBtn.addEventListener('click', () => {
    catalogState.visible += PAGE_SIZE;
    renderCatalogCards();
    catalogEls.loadMoreBtn.focus({ preventScroll: true });
  });
  catalogEls.emptyReset.addEventListener('click', resetCatalog);
  catalogEls.openFilterBtn.addEventListener('click', () => { syncFilterSheetUI(); openSheet(catalogEls.filterOverlay); });
  catalogEls.filterReset.addEventListener('click', () => {
    const keepOpen = true;
    resetCatalog();
    if (keepOpen) syncFilterSheetUI();
  });
  catalogEls.applyBtn.addEventListener('click', () => closeSheet(catalogEls.filterOverlay));
  onListChange(() => { /* Lesezeichen werden über syncBookmarkButtons aktualisiert */ });
  applyCatalog();
}
