'use strict';
/* ==========================================================================
   Katalog: Filter, Sortierung, Liste, Raster, Kennzahlen
   ========================================================================== */
const PAGE_SIZE = 24;
const state = {
  query: '', tokens: [], retailers: new Set(), categories: new Set(), fclass: '',
  priceMin: null, priceMax: null, onlyCompare: false, sort: 'default',
  visible: PAGE_SIZE, filtered: [], view: 'explorer',
};
const SORT_LABELS = {
  'default': 'Standard', 'price-asc': 'Preis aufsteigend', 'price-desc': 'Preis absteigend',
  'name-asc': 'Name A–Z', 'name-desc': 'Name Z–A', 'shots-desc': 'Schusszahl', 'saving-desc': 'Größte Ersparnis', 'per-shot-asc': 'Preis pro Schuss',
};
const el = {
  section: $('#katalog'), productList: $('#productList'), grid: $('#cardGrid'),
  resultCount: $('#resultCount'), emptyState: $('#emptyState'), loadMoreWrap: $('#loadMoreWrap'),
  loadMoreBtn: $('#loadMoreBtn'), loadMoreInfo: $('#loadMoreInfo'), resetBtn: $('#resetFilters'),
  search: $('#searchInput'), searchClear: $('#searchClear'), sort: $('#sortSelect'),
  priceMin: $('#priceMin'), priceMax: $('#priceMax'), retailerChips: $('#retailerChips'),
  categoryTabs: $('#categoryTabs'), classFilter: $('#classFilter'), metaRight: $('#catalogMetaRight'),
  activeFilters: $('#activeFilters'), filterToggle: $('#filterToggle'), filtersPanel: $('#filtersPanel'),
  filterCount: $('#filterCount'), quickPresets: $('#quickPresets'), viewToggle: $('#viewToggle'),
};
function debounce(fn, ms) { let t = 0; return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); }; }

/* ---------- Filter-Chips und Kategorie-Tabs ---------- */
function buildCategoryTabs() {
  let html = `<button class="cat-tab" type="button" data-category="" aria-pressed="true">Alle <b>${fmtInt(META.totalOffers)}</b></button>`;
  for (const cat of CATEGORY_ORDER) {
    const n = META.categoryCounts[cat] || 0;
    if (!n) continue;
    html += `<button class="cat-tab" type="button" data-category="${esc(cat)}" aria-pressed="false">${esc(cat)} <b>${fmtInt(n)}</b></button>`;
  }
  el.categoryTabs.innerHTML = html;
}
function buildRetailerChips() {
  let html = '';
  for (const r of META.retailers) {
    const s = RETAILER_STATS_BY_ID.get(r.id);
    html += `<button class="f-chip" type="button" data-retailer="${esc(r.id)}" aria-pressed="false"><span class="retailer-dot" style="--dot:${esc(r.color)}"></span>${esc(r.name)} <span class="f-count">${s ? s.count : 0}</span></button>`;
  }
  el.retailerChips.innerHTML = html;
}
function activePanelFilters() {
  let n = state.retailers.size;
  if (state.fclass) n += 1;
  if (state.priceMin != null || state.priceMax != null) n += 1;
  if (state.onlyCompare) n += 1;
  return n;
}
function hasActiveFilters() {
  return !!(state.query.trim() || state.retailers.size || state.categories.size || state.fclass || state.priceMin != null || state.priceMax != null || state.onlyCompare);
}
function refreshFilterControls() {
  $$('.cat-tab', el.categoryTabs).forEach(b => {
    const v = b.dataset.category;
    const on = v === '' ? state.categories.size === 0 : (state.categories.size === 1 && state.categories.has(v));
    b.setAttribute('aria-pressed', String(on));
  });
  $$('.f-chip', el.retailerChips).forEach(b => b.setAttribute('aria-pressed', String(state.retailers.has(b.dataset.retailer))));
  $$('button', el.classFilter).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.class || '') === state.fclass)));
  el.searchClear.hidden = !state.query;
  el.resetBtn.disabled = !hasActiveFilters();
  const fc = activePanelFilters();
  el.filterCount.hidden = fc === 0;
  el.filterCount.textContent = String(fc);
}

/* ---------- Filtern und Sortieren ---------- */
function updateTokens() {
  state.tokens = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean).map(t => ({ a: foldSimple(t), b: foldTrans(t) }));
}
function matchesFilters(it) {
  if (state.retailers.size && !state.retailers.has(it.retailerId)) return false;
  if (state.categories.size && !state.categories.has(it.category)) return false;
  if (state.fclass && it.fclass !== state.fclass) return false;
  if (state.priceMin != null || state.priceMax != null) {
    if (it.price == null) return false;
    if (state.priceMin != null && it.price < state.priceMin - 1e-9) return false;
    if (state.priceMax != null && it.price > state.priceMax + 1e-9) return false;
  }
  if (state.onlyCompare) {
    const g = GROUP_BY_ITEM.get(it.id);
    if (!g || g.saving <= 0.004) return false;
  }
  if (state.tokens.length) {
    for (const t of state.tokens) {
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
function sortItems(arr) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true }) || a._idx - b._idx;
  const priceAsc = (a, b) => nullsLast(a.price, b.price, 1) || a._idx - b._idx;
  const list = arr.slice();
  switch (state.sort) {
    case 'price-asc': list.sort(priceAsc); break;
    case 'price-desc': list.sort((a, b) => nullsLast(a.price, b.price, -1) || a._idx - b._idx); break;
    case 'name-asc': list.sort(byName); break;
    case 'name-desc': list.sort((a, b) => byName(b, a)); break;
    case 'shots-desc': list.sort((a, b) => nullsLast(a.shots, b.shots, -1) || priceAsc(a, b)); break;
    case 'saving-desc': list.sort((a, b) => {
      const ga = GROUP_BY_ITEM.get(a.id), gb = GROUP_BY_ITEM.get(b.id);
      const sa = ga ? ga.saving : -1, sb = gb ? gb.saving : -1;
      return nullsLast(sb, sa, 1) || nullsLast(a.price, b.price, 1) || a._idx - b._idx;
    }); break;
    case 'per-shot-asc': list.sort((a, b) => {
      const va = (a.price != null && a.shots > 0) ? a.price / a.shots : null;
      const vb = (b.price != null && b.shots > 0) ? b.price / b.shots : null;
      return nullsLast(va, vb, 1) || priceAsc(a, b);
    }); break;
    default: list.sort((a, b) => a._idx - b._idx);
  }
  return list;
}
function applyFilters(resetPage = true) {
  if (resetPage) state.visible = PAGE_SIZE;
  updateTokens();
  state.filtered = sortItems(ITEMS.filter(matchesFilters));
  refreshFilterControls();
  renderResults();
  if (typeof syncStageWithFiltered === 'function') syncStageWithFiltered();
}

/* ---------- Zeilen und Rasterkarten ---------- */
function pricePerShotEligible(it) {
  return it.price != null && it.shots >= 4 && ['Batterie', 'Single Shot', 'Rakete', 'Sortiment'].includes(it.category);
}
function scopeLabelOf(it) {
  if (it.regionShort) return it.regionShort;
  if (it.scope) return 'Netto.de · NICO';
  if ((it.flags || []).includes('Nur regional')) return 'Nur regional';
  return '';
}
function rowHTML(it, index) {
  const r = RETAILER_BY_ID.get(it.retailerId) || { color: '#f4c95d' };
  const active = it.id === currentStageId;
  const inList = isInList(it.id);
  const unknownPrice = it.price == null;
  const scope = scopeLabelOf(it);
  const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : 'Hersteller unbekannt';
  const name = esc(it.name);
  const bmLabel = inList ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen';
  const parts = [maker, it.category];
  if (it.fclass === 'F1' || it.fclass === 'F2') parts.push(it.fclass);
  if (scope) parts.push(scope);
  return `<article class="row${active ? ' is-active' : ''}" data-row-id="${esc(it.id)}">
    <button class="row-pick" type="button" data-pick="${esc(it.id)}" aria-label="${name} auf der Bühne ansehen">
      <span class="row-idx" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
      <span class="row-thumb" aria-hidden="true">${illustrationSVG(it)}</span>
      <span class="row-copy">
        <span class="row-title">${name}</span>
        <span class="row-sub">${esc(parts.join(' · '))}</span>
      </span>
      <span class="row-price">
        <strong class="${unknownPrice ? 'is-unknown' : ''}">${unknownPrice ? 'ohne Preis' : fmtEUR(it.price)}</strong>
        <span><i class="retailer-dot" style="--dot:${esc(r.color)}"></i>${esc(it.retailer)}</span>
      </span>
    </button>
    <div class="row-actions">
      <button class="row-icon" type="button" data-open-detail="${esc(it.id)}" aria-label="Details zu ${name} öffnen" title="Details">${ICON.arrow}</button>
      <button class="row-icon row-save" type="button" data-bookmark="${esc(it.id)}" aria-pressed="${inList}" aria-label="${bmLabel}: ${name}" title="${bmLabel}">${inList ? ICON.bookmarkFill : ICON.bookmark}</button>
    </div>
  </article>`;
}
function posterHTML(it) {
  const r = RETAILER_BY_ID.get(it.retailerId) || { color: '#f4c95d' };
  const inList = isInList(it.id);
  const unknown = !effectKnown(it);
  const unknownPrice = it.price == null;
  const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : 'Hersteller unbekannt';
  const name = esc(it.name);
  const bmLabel = inList ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen';
  return `<article class="poster" data-card="${esc(it.id)}">
    <div class="poster-art">
      ${illustrationSVG(it)}
      <span class="poster-class ${it.fclass === 'F2' ? 'is-f2' : 'is-f1'}">${esc(it.fclass)} · ${it.fclass === 'F2' ? 'ab 18' : 'ab 12'}</span>
      <button class="poster-save" type="button" data-bookmark="${esc(it.id)}" aria-pressed="${inList}" aria-label="${bmLabel}: ${name}" title="${bmLabel}">${inList ? ICON.bookmarkFill : ICON.bookmark}</button>
    </div>
    <div class="poster-body">
      <p class="poster-maker">${esc(maker)} · ${esc(it.category)}</p>
      <h3 class="poster-title">${name}</h3>
      <p class="poster-effect${unknown ? ' is-unknown' : ''}">${esc(unknown ? 'Effektbeschreibung unbekannt.' : it.effect)}</p>
      <div class="poster-foot">
        <div>
          <strong class="${unknownPrice ? 'is-unknown' : ''}">${unknownPrice ? 'Preis unbekannt' : fmtEUR(it.price)}</strong>
          <span><i class="retailer-dot" style="--dot:${esc(r.color)}"></i>${esc(it.retailer)}</span>
        </div>
        <button class="poster-open" type="button" data-open-detail="${esc(it.id)}" aria-label="Details zu ${name} öffnen">Details ${ICON.arrow}</button>
      </div>
    </div>
  </article>`;
}
function activeFiltersHTML() {
  const chips = [];
  if (state.query.trim()) chips.push({ key: 'query', label: `Suche: „${state.query.trim()}“` });
  for (const rId of state.retailers) {
    const r = RETAILER_BY_ID.get(rId);
    chips.push({ key: 'retailer:' + rId, label: r ? r.name : rId });
  }
  for (const cat of state.categories) chips.push({ key: 'category:' + cat, label: cat });
  if (state.fclass) chips.push({ key: 'class', label: state.fclass === 'F2' ? 'F2 · ab 18' : 'F1 · ab 12' });
  if (state.priceMin != null || state.priceMax != null) {
    const lo = state.priceMin != null ? fmtEUR(state.priceMin) : '0 €';
    const hi = state.priceMax != null ? fmtEUR(state.priceMax) : 'offen';
    chips.push({ key: 'price', label: `Preis ${lo} – ${hi}` });
  }
  if (state.onlyCompare) chips.push({ key: 'compare', label: 'Nur mit Preisvorteil' });
  if (!chips.length) { el.activeFilters.innerHTML = ''; return; }
  el.activeFilters.innerHTML = chips.map(c => `<button class="active-chip" type="button" data-remove-filter="${esc(c.key)}" aria-label="Filter ${esc(c.label)} entfernen">${esc(c.label)} <span aria-hidden="true">×</span></button>`).join('')
    + `<button class="active-clear" type="button" data-clear-all>Alle löschen</button>`;
}
function removeFilter(key) {
  if (key === 'query') { state.query = ''; el.search.value = ''; }
  else if (key.indexOf('retailer:') === 0) state.retailers.delete(key.slice(9));
  else if (key.indexOf('category:') === 0) state.categories.delete(key.slice(9));
  else if (key === 'class') state.fclass = '';
  else if (key === 'price') { state.priceMin = null; state.priceMax = null; el.priceMin.value = ''; el.priceMax.value = ''; }
  else if (key === 'compare') state.onlyCompare = false;
  applyFilters();
}
function resetAll() {
  state.query = ''; state.retailers.clear(); state.categories.clear(); state.fclass = '';
  state.priceMin = null; state.priceMax = null; state.onlyCompare = false; state.sort = 'default';
  el.search.value = ''; el.priceMin.value = ''; el.priceMax.value = ''; el.sort.value = 'default';
  applyFilters();
}
function renderResults() {
  const total = state.filtered.length;
  const shown = state.filtered.slice(0, state.visible);
  if (state.view === 'poster') {
    el.productList.hidden = true;
    el.grid.hidden = total === 0;
    el.grid.innerHTML = shown.map(posterHTML).join('');
  } else {
    el.grid.hidden = true;
    el.productList.hidden = total === 0;
    el.productList.innerHTML = shown.map((it, i) => rowHTML(it, i)).join('');
  }
  el.resultCount.textContent = `${fmtInt(total)} ${plural(total, 'Angebot', 'Angebote')}`;
  el.metaRight.textContent = 'Sortierung: ' + (SORT_LABELS[state.sort] || 'Standard');
  el.emptyState.hidden = total !== 0;
  el.loadMoreWrap.hidden = total === 0 || total <= shown.length;
  if (total > shown.length) {
    el.loadMoreBtn.textContent = `Weitere ${fmtInt(Math.min(PAGE_SIZE, total - shown.length))} anzeigen`;
    el.loadMoreInfo.textContent = `${fmtInt(shown.length)} von ${fmtInt(total)} geladen`;
  } else {
    el.loadMoreInfo.textContent = '';
  }
  el.resetBtn.disabled = !hasActiveFilters();
  activeFiltersHTML();
}
function setView(view) {
  if (view !== 'explorer' && view !== 'poster') return;
  state.view = view;
  $$('button', el.viewToggle).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  el.section.classList.toggle('view-poster', view === 'poster');
  renderResults();
  if (typeof syncStageActivity === 'function') syncStageActivity();
}

/* ---------- Kennzahlen, Tabelle, Lücken, Quellen ---------- */
function renderMetaSections() {
  const setText = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
  setText('statItems', fmtInt(META.totalOffers));
  setText('statPriced', fmtInt(META.withPrice));
  setText('statEffects', fmtInt(META.withEffect));
  setText('statResults', `${META.verification.samplesMatched} / ${META.verification.samplesTotal}`);

  const maxSave = GROUPS.reduce((m, g) => Math.max(m, g.saving), 0);
  setText('compareBannerText', `${GROUPS.length} Produkte gibt es bei mehreren Händlern – mit bis zu ${fmtEUR(maxSave)} Preisunterschied. Gleicher Hersteller, gleicher Name, gleiche Schusszahl; regionale Doppelungen sind zusammengefasst.`);

  const tbody = $('#retailerTableBody');
  if (tbody) {
    let rows = '';
    for (const s of META.retailerStats) {
      const r = RETAILER_BY_ID.get(s.id) || { color: '#f4c95d' };
      const pct = s.count ? Math.round(s.effectKnown / s.count * 100) : 0;
      rows += `<tr>
        <td><span class="rt-name"><span class="retailer-dot" style="--dot:${esc(r.color)}"></span>${esc(s.name)}</span></td>
        <td><span class="rt-count">${fmtInt(s.count)}</span></td>
        <td>${fmtInt(s.f1)} / ${fmtInt(s.f2)}</td>
        <td>${s.min != null ? fmtEUR(s.min) + ' – ' + fmtEUR(s.max) : 'unbekannt'}</td>
        <td>${fmtInt(s.effectKnown)} <span class="rt-muted">(${pct} %)</span></td>
      </tr>`;
    }
    tbody.innerHTML = rows;
    const table = tbody.closest('table');
    let tfoot = table.querySelector('tfoot');
    if (!tfoot) { tfoot = document.createElement('tfoot'); table.appendChild(tfoot); }
    const totalKnown = META.retailerStats.reduce((a, s) => a + s.effectKnown, 0);
    tfoot.innerHTML = `<tr>
      <td><span class="rt-name">Gesamt</span></td>
      <td><span class="rt-count">${fmtInt(META.totalOffers)}</span></td>
      <td>${fmtInt(META.classCounts.F1 || 0)} / ${fmtInt(META.classCounts.F2 || 0)}</td>
      <td>${fmtEUR(META.priceRange[0])} – ${fmtEUR(META.priceRange[1])}</td>
      <td>${fmtInt(totalKnown)} <span class="rt-muted">(${Math.round(totalKnown / META.totalOffers * 100)} %)</span></td>
    </tr>`;
  }

  const gaps = $('#gapsList');
  if (gaps) gaps.innerHTML = META.gaps.map(g => `<li>${esc(g)}</li>`).join('');

  const src = $('#sourcesList');
  if (src) {
    src.innerHTML = META.retailers.map(r => {
      const url = /^https?:\/\//i.test(r.sourceUrl) ? r.sourceUrl : '#';
      const label = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
      return `<a class="source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(r.name + ' – ' + url)}"><span class="src-name">${esc(r.name)}</span><span class="src-url">${esc(label)}</span>${ICON.ext}</a>`;
    }).join('');
  }
}

/* ---------- Ereignisse ---------- */
function applyPreset(name) {
  resetAll();
  if (name === 'budget') state.priceMax = 25;
  else if (name === 'batterie') state.categories = new Set(['Batterie']);
  else if (name === 'rakete') state.categories = new Set(['Rakete']);
  else if (name === 'f1') state.fclass = 'F1';
  else if (name === 'compare') state.onlyCompare = true;
  applyFilters();
}
function initCatalog() {
  ITEMS.forEach((it, i) => { it._idx = i; });
  prepareSearch();
  buildCategoryTabs();
  buildRetailerChips();
  renderMetaSections();

  el.categoryTabs.addEventListener('click', e => {
    const b = e.target.closest('[data-category]');
    if (!b) return;
    const v = b.dataset.category;
    if (!v) state.categories.clear();
    else if (state.categories.size === 1 && state.categories.has(v)) state.categories.clear();
    else state.categories = new Set([v]);
    applyFilters();
  });
  el.retailerChips.addEventListener('click', e => {
    const b = e.target.closest('[data-retailer]');
    if (!b) return;
    const v = b.dataset.retailer;
    if (state.retailers.has(v)) state.retailers.delete(v); else state.retailers.add(v);
    applyFilters();
  });
  el.classFilter.addEventListener('click', e => {
    const b = e.target.closest('button[data-class]');
    if (!b) return;
    state.fclass = b.dataset.class || '';
    applyFilters();
  });
  const onSearch = debounce(() => { state.query = el.search.value; applyFilters(); }, 110);
  el.search.addEventListener('input', onSearch);
  el.search.addEventListener('keydown', e => {
    if (e.key === 'Escape' && el.search.value) {
      e.preventDefault();
      el.search.value = ''; state.query = ''; applyFilters();
    }
  });
  el.searchClear.addEventListener('click', () => { el.search.value = ''; state.query = ''; applyFilters(); el.search.focus(); });
  el.sort.addEventListener('change', () => { state.sort = el.sort.value; applyFilters(); });
  const onPrice = debounce(() => {
    const parse = v => { const t = String(v).trim(); if (t === '') return null; const n = Number(t.replace(',', '.')); return isFinite(n) && n >= 0 ? n : null; };
    state.priceMin = parse(el.priceMin.value);
    state.priceMax = parse(el.priceMax.value);
    applyFilters();
  }, 160);
  el.priceMin.addEventListener('input', onPrice);
  el.priceMax.addEventListener('input', onPrice);
  el.loadMoreBtn.addEventListener('click', () => { state.visible += PAGE_SIZE; renderResults(); });
  el.resetBtn.addEventListener('click', resetAll);
  $('#emptyReset').addEventListener('click', resetAll);
  el.filterToggle.addEventListener('click', () => {
    const open = el.filtersPanel.hidden;
    el.filtersPanel.hidden = !open;
    el.filterToggle.setAttribute('aria-expanded', String(open));
  });
  el.quickPresets.addEventListener('click', e => {
    const b = e.target.closest('[data-preset]');
    if (b) applyPreset(b.dataset.preset);
  });
  el.activeFilters.addEventListener('click', e => {
    if (e.target.closest('[data-clear-all]')) { resetAll(); return; }
    const b = e.target.closest('[data-remove-filter]');
    if (b) removeFilter(b.dataset.removeFilter);
  });
  el.viewToggle.addEventListener('click', e => {
    const b = e.target.closest('button[data-view]');
    if (b) setView(b.dataset.view);
  });

  el.productList.addEventListener('click', e => {
    const bm = e.target.closest('[data-bookmark]');
    if (bm) { e.preventDefault(); toggleListItem(bm.dataset.bookmark); return; }
    const od = e.target.closest('[data-open-detail]');
    if (od) { e.preventDefault(); openDetail(od.dataset.openDetail); return; }
    const pk = e.target.closest('[data-pick]');
    if (!pk) return;
    const id = pk.dataset.pick;
    if (typeof pickStageItem === 'function') pickStageItem(id);
    if (window.matchMedia('(max-width: 759px)').matches) openDetail(id);
  });
  // Vorschau beim Überfahren (nur Maus/Stift, nicht bei reduzierter Bewegung)
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let hoverId = null, timer = 0;
    el.productList.addEventListener('pointerover', e => {
      if (prefersReduced) return;
      const row = e.target.closest('.row[data-row-id]');
      if (!row) return;
      const id = row.dataset.rowId;
      if (id === hoverId) return;
      hoverId = id;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (typeof pickStageItem === 'function' && id !== currentStageId) pickStageItem(id);
      }, 65);
    });
    el.productList.addEventListener('pointerleave', () => { clearTimeout(timer); hoverId = null; });
  }
  el.productList.addEventListener('focusin', e => {
    const row = e.target.closest('.row[data-row-id]');
    if (row && typeof pickStageItem === 'function') pickStageItem(row.dataset.rowId);
  });

  el.grid.addEventListener('click', e => {
    const bm = e.target.closest('[data-bookmark]');
    if (bm) { e.preventDefault(); toggleListItem(bm.dataset.bookmark); return; }
    const od = e.target.closest('[data-open-detail]');
    if (od) { e.preventDefault(); openDetail(od.dataset.openDetail); return; }
    const card = e.target.closest('.poster[data-card]');
    if (card) openDetail(card.dataset.card);
  });

  applyFilters();
}
