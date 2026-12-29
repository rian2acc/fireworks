'use strict';
/* ==========================================================================
   Katalog: Filter, Sortierung, Karten, Kennzahlen
   ========================================================================== */
const PAGE_SIZE = 24;
const state = { query: '', tokens: [], retailers: new Set(), categories: new Set(), fclass: '', priceMin: null, priceMax: null, sort: 'default', visible: PAGE_SIZE, filtered: [] };
const SORT_LABELS = {
  'default': 'Standard', 'price-asc': 'Preis aufsteigend', 'price-desc': 'Preis absteigend',
  'name-asc': 'Name A–Z', 'name-desc': 'Name Z–A', 'shots-desc': 'Schusszahl', 'saving-desc': 'Größte Ersparnis', 'per-shot-asc': 'Preis pro Schuss',
};
const el = {
  grid: $('#cardGrid'), resultCount: $('#resultCount'), emptyState: $('#emptyState'), loadMoreWrap: $('#loadMoreWrap'),
  loadMoreBtn: $('#loadMoreBtn'), loadMoreInfo: $('#loadMoreInfo'), resetBtn: $('#resetFilters'), search: $('#searchInput'),
  searchClear: $('#searchClear'), sort: $('#sortSelect'), priceMin: $('#priceMin'), priceMax: $('#priceMax'),
  retailerChips: $('#retailerChips'), categoryChips: $('#categoryChips'), classFilter: $('#classFilter'),
  metaLeft: $('#catalogMetaLeft'), metaRight: $('#catalogMetaRight'), listCountHeader: $('#listCountHeader'),
};
function debounce(fn, ms) { let t = 0; return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); }; }

/* ---------- Filter-Chips ---------- */
function buildFilterChips() {
  const rStats = RETAILER_STATS_BY_ID;
  let rHtml = `<button class="chip" type="button" data-retailer="" aria-pressed="true">Alle <span class="chip-count">${fmtInt(META.totalOffers)}</span></button>`;
  for (const r of META.retailers) {
    const s = rStats.get(r.id);
    rHtml += `<button class="chip" type="button" data-retailer="${esc(r.id)}" aria-pressed="false"><span class="retailer-dot" style="--dot:${esc(r.color)}"></span>${esc(r.name)} <span class="chip-count">${s ? s.count : 0}</span></button>`;
  }
  el.retailerChips.innerHTML = rHtml;
  let cHtml = `<button class="chip" type="button" data-category="" aria-pressed="true">Alle <span class="chip-count">${fmtInt(META.totalOffers)}</span></button>`;
  for (const cat of CATEGORY_ORDER) {
    const n = META.categoryCounts[cat] || 0;
    if (!n) continue;
    cHtml += `<button class="chip" type="button" data-category="${esc(cat)}" aria-pressed="false">${esc(cat)} <span class="chip-count">${n}</span></button>`;
  }
  el.categoryChips.innerHTML = cHtml;
}

function refreshFilterControls() {
  $$('.chip', el.retailerChips).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.retailer === '' ? state.retailers.size === 0 : state.retailers.has(b.dataset.retailer))));
  $$('.chip', el.categoryChips).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.category === '' ? state.categories.size === 0 : state.categories.has(b.dataset.category))));
  $$('button', el.classFilter).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.class || '') === state.fclass)));
  el.searchClear.hidden = !state.query;
  el.resetBtn.disabled = !hasActiveFilters();
}
function hasActiveFilters() {
  return !!(state.query.trim() || state.retailers.size || state.categories.size || state.fclass || state.priceMin != null || state.priceMax != null);
}

/* ---------- Filtern & Sortieren ---------- */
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
  const base = ITEMS.filter(matchesFilters);
  state.filtered = sortItems(base);
  refreshFilterControls();
  renderResults();
}

/* ---------- Karten ---------- */
function specsHTML(it) {
  let out = '';
  if (it.shots != null) out += `<span class="spec"><b>${fmtInt(it.shots)}</b> Schuss</span>`;
  if (it.nem != null) out += `<span class="spec">NEM <b>${fmtNem(it.nem)}</b></span>`;
  if (it.durationSec != null) out += `<span class="spec"><b>${fmtDuration(it.durationSec)}</b></span>`;
  if (it.calibreMm != null) out += `<span class="spec"><b>${it.calibreMm}</b> mm</span>`;
  return out;
}
function pricePerShotEligible(it) {
  return it.price != null && it.shots >= 4 && ['Batterie', 'Single Shot', 'Rakete', 'Sortiment'].includes(it.category);
}
function scopeLabelOf(it) {
  if (it.regionShort) return it.regionShort;
  if (it.scope) return 'Netto.de · NICO';
  if ((it.flags || []).includes('Nur regional')) return 'Nur regional';
  return '';
}
function cardHTML(it, i) {
  const r = RETAILER_BY_ID.get(it.retailerId) || { color: '#f6c667', name: it.retailer };
  const inList = listQty(it.id) > 0;
  const hint = compareHintFor(it);
  const unknown = !effectKnown(it);
  const flags = it.flags || [];
  const scope = scopeLabelOf(it);
  const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : 'Hersteller unbekannt';
  let sub = '';
  if (it.price != null) {
    if (it.cardPrice != null) sub += `<span class="price-card">${esc(it.cardLabel || 'App/Card')}: ${fmtEUR(it.cardPrice)}</span>`;
    if (pricePerShotEligible(it)) sub += `<span>ca. ${fmtEUR(it.price / it.shots)} pro Schuss</span>`;
    if (hint) sub += `<span class="${hint.cls}">${esc(hint.text)}</span>`;
  } else {
    sub += `<span>Im Prospekt ohne Preisangabe</span>`;
  }
  const priceHtml = it.price != null
    ? `<div class="price-main">${fmtEUR(it.price)}</div>`
    : `<div class="price-main is-unknown">Preis unbekannt</div>`;
  const bmLabel = inList ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen';
  return `<article class="card" data-card="${esc(it.id)}" style="--i:${i % 14}">
    <div class="card-media">
      ${illustrationSVG(it)}
      <div class="card-badges">
        <span class="badge ${it.fclass === 'F2' ? 'badge-f2' : 'badge-f1'}">${esc(it.fclass)} · ${it.fclass === 'F2' ? 'ab 18' : 'ab 12'}</span>
        ${flags.includes('Neu') ? '<span class="badge badge-new">Neu</span>' : ''}
      </div>
      <button class="bookmark-btn" type="button" data-bookmark="${esc(it.id)}" aria-pressed="${inList}" aria-label="${bmLabel}: ${esc(it.name)}" title="${bmLabel}">${inList ? ICON.bookmarkFill : ICON.bookmark}</button>
      <span class="retailer-tag" style="max-width:${scope ? 'calc(100% - 112px)' : 'calc(100% - 22px)'}"><span class="retailer-dot" style="--dot:${esc(r.color)}"></span>${esc(it.retailer)}</span>
      ${scope ? `<span class="scope-tag" title="${esc(scope)}">${esc(scope)}</span>` : ''}
    </div>
    <div class="card-body">
      <p class="card-kicker"><span class="maker">${esc(maker)}</span><span class="sep">·</span><span>${esc(it.category)}</span></p>
      <h3 class="card-title">${esc(it.name)}</h3>
      <p class="card-effect${unknown ? ' is-unknown' : ''}">${esc(unknown ? 'Effektbeschreibung unbekannt – in den erfassten Quellen nicht angegeben.' : it.effect)}</p>
      <div class="spec-row">${specsHTML(it)}</div>
      <div class="card-foot">
        <div class="price-block">${priceHtml}<div class="price-sub">${sub}</div></div>
        <button class="card-open" type="button" data-open-detail="${esc(it.id)}" aria-label="Details zu ${esc(it.name)} öffnen">Details ${ICON.arrow}</button>
      </div>
    </div>
  </article>`;
}

function renderResults() {
  const total = state.filtered.length;
  const shown = state.filtered.slice(0, state.visible);
  el.grid.innerHTML = shown.map((it, i) => cardHTML(it, i)).join('');
  el.resultCount.textContent = `${fmtInt(total)} ${plural(total, 'Angebot', 'Angebote')}`;
  el.metaRight.textContent = 'Sortiert nach: ' + (SORT_LABELS[state.sort] || 'Standard');
  el.emptyState.hidden = total !== 0;
  el.grid.hidden = total === 0;
  el.loadMoreWrap.hidden = total === 0 || total <= shown.length;
  if (total > shown.length) {
    const rest = Math.min(PAGE_SIZE, total - shown.length);
    el.loadMoreBtn.textContent = `Mehr laden (${fmtInt(rest)} weitere)`;
    el.loadMoreInfo.textContent = `${fmtInt(shown.length)} von ${fmtInt(total)} Angeboten geladen`;
  } else {
    el.loadMoreInfo.textContent = '';
  }
  el.resetBtn.disabled = !hasActiveFilters();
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

  // Händlertabelle
  const tbody = $('#retailerTableBody');
  if (tbody) {
    let rows = '';
    for (const s of META.retailerStats) {
      const r = RETAILER_BY_ID.get(s.id) || { color: '#f6c667' };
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

  // Lücken
  const gaps = $('#gapsList');
  if (gaps) gaps.innerHTML = META.gaps.map(g => `<li>${esc(g)}</li>`).join('');

  // Quellen
  const src = $('#sourcesList');
  if (src) {
    src.innerHTML = META.retailers.map(r => {
      const url = /^https?:\/\//i.test(r.sourceUrl) ? r.sourceUrl : '#';
      const label = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
      return `<a class="source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(r.name + ' – ' + url)}"><span class="src-name">${esc(r.name)}</span><span class="src-url">${esc(label)}</span>${ICON.ext}</a>`;
    }).join('');
  }
}

/* ---------- Initialisierung Katalog ---------- */
function initCatalog() {
  ITEMS.forEach((it, i) => { it._idx = i; });
  prepareSearch();
  buildFilterChips();
  renderMetaSections();

  el.retailerChips.addEventListener('click', e => {
    const b = e.target.closest('[data-retailer]');
    if (!b) return;
    const v = b.dataset.retailer;
    if (!v) state.retailers.clear();
    else if (state.retailers.has(v)) state.retailers.delete(v); else state.retailers.add(v);
    applyFilters();
  });
  el.categoryChips.addEventListener('click', e => {
    const b = e.target.closest('[data-category]');
    if (!b) return;
    const v = b.dataset.category;
    if (!v) state.categories.clear();
    else if (state.categories.has(v)) state.categories.delete(v); else state.categories.add(v);
    applyFilters();
  });
  el.classFilter.addEventListener('click', e => {
    const b = e.target.closest('button[data-class]');
    if (!b) return;
    state.fclass = b.dataset.class || '';
    applyFilters();
  });
  const onSearch = debounce(() => { state.query = el.search.value; applyFilters(); }, 130);
  el.search.addEventListener('input', onSearch);
  el.search.addEventListener('keydown', e => { if (e.key === 'Escape' && el.search.value) { el.search.value = ''; state.query = ''; applyFilters(); } });
  el.searchClear.addEventListener('click', () => { el.search.value = ''; state.query = ''; applyFilters(); el.search.focus(); });
  el.sort.addEventListener('change', () => { state.sort = el.sort.value; applyFilters(); });
  const onPrice = debounce(() => {
    const parse = v => { const t = String(v).trim(); if (t === '') return null; const n = Number(t.replace(',', '.')); return isFinite(n) && n >= 0 ? n : null; };
    state.priceMin = parse(el.priceMin.value);
    state.priceMax = parse(el.priceMax.value);
    applyFilters();
  }, 170);
  el.priceMin.addEventListener('input', onPrice);
  el.priceMax.addEventListener('input', onPrice);
  el.loadMoreBtn.addEventListener('click', () => { state.visible += PAGE_SIZE; renderResults(); });
  const resetAll = () => {
    state.query = ''; state.retailers.clear(); state.categories.clear(); state.fclass = '';
    state.priceMin = null; state.priceMax = null;
    el.search.value = ''; el.priceMin.value = ''; el.priceMax.value = '';
    applyFilters();
  };
  el.resetBtn.addEventListener('click', resetAll);
  $('#emptyReset').addEventListener('click', resetAll);

  applyFilters();
}
