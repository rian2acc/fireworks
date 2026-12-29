'use strict';
/* ==========================================================================
   Vergleich: 51 Gruppen mit Preisbalken, Suche, Sortierung, Nachladen
   ========================================================================== */
const compareState = { query: '', sort: 'saving-desc', visible: 10 };
const compareEls = {};
const CMP_PAGE = 10;
const CMP_SORTS = [
  ['saving-desc', 'Größte Ersparnis'],
  ['retailers-desc', 'Meiste Händler'],
  ['price-asc', 'Günstigster Preis'],
  ['name-asc', 'Name A–Z'],
];
function compareDebounce(fn, ms) { let t = 0; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
function compareGroupsFiltered() {
  const q = foldSimple(compareState.query.trim());
  let arr = GROUPS.filter(g => {
    if (!q) return true;
    return foldSimple(g.name).includes(q) || foldSimple(g.maker || g.brand || '').includes(q) || foldSimple(g.category || '').includes(q);
  });
  arr = arr.slice();
  switch (compareState.sort) {
    case 'retailers-desc': arr.sort((a, b) => b.retailerCount - a.retailerCount || b.saving - a.saving); break;
    case 'price-asc': arr.sort((a, b) => (a.minPrice == null ? 1e9 : a.minPrice) - (b.minPrice == null ? 1e9 : b.minPrice)); break;
    case 'name-asc': arr.sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true })); break;
    default: arr.sort((a, b) => b.saving - a.saving || b.retailerCount - a.retailerCount);
  }
  return arr;
}
function compareCardHTML(g) {
  const offers = g.offers.slice().sort((a, b) => (a.price == null ? 1e9 : a.price) - (b.price == null ? 1e9 : b.price));
  const maxP = Math.max(...offers.map(o => o.price == null ? 0 : o.price), 0.01);
  const best = offers.length ? offers[0] : null;
  const maker = g.maker && g.maker !== 'unbekannt' ? g.maker : (g.brand || 'Hersteller unbekannt');
  const metaBits = [];
  if (g.shots != null) metaBits.push(fmtInt(g.shots) + ' Schuss');
  if (g.fclass) metaBits.push(g.fclass);
  metaBits.push(`${g.retailerCount} ${plural(g.retailerCount, 'Händler', 'Händler')}`);
  const rows = offers.map(o => {
    const r = retailerOf(o);
    const isBest = best && o.id === best.id;
    const ratio = o.price == null ? 0.08 : Math.max(0.14, o.price / maxP);
    const reg = o.regionShort ? `<small>${esc(o.regionShort)}</small>` : (o.scope ? '<small>Netto.de</small>' : '');
    return `<button class="cmp-offer${isBest ? ' is-best' : ''}" type="button" data-open-offer="${esc(o.id)}" aria-label="${esc(g.name)} bei ${esc(o.retailer)} – Details öffnen">
      <span class="cmp-retailer">
        <span class="cmp-rname"><i class="retailer-dot" style="--dot:${esc(r.color)}"></i>${esc(o.retailer)}${isBest ? '<small>günstigst</small>' : ''}${reg}</span>
        <span class="cmp-bar" aria-hidden="true"><i style="--r:${ratio.toFixed(3)}"></i></span>
      </span>
      <span class="cmp-price">${o.price != null ? fmtEUR(o.price) : 'unbekannt'}</span>
      <span class="cmp-arrow" aria-hidden="true">${ICO.arrow}</span>
    </button>`;
  }).join('');
  return `<article class="cmp-card" data-group="${esc(g.key)}">
    <div class="cmp-head">
      <span class="cmp-cat">${esc(maker)} · ${esc(g.category || 'Feuerwerk')}</span>
      <span class="cmp-badge">${g.saving > 0.004 ? 'bis ' + fmtEUR(g.saving) + ' sparen' : 'preisgleich'}</span>
    </div>
    <h3 class="cmp-name">${esc(g.name)}</h3>
    <p class="cmp-meta">${esc(metaBits.join(' · '))}</p>
    <div class="cmp-offers">${rows}</div>
  </article>`;
}
function renderCompare() {
  const arr = compareGroupsFiltered();
  const slice = arr.slice(0, compareState.visible);
  if (compareEls.list) compareEls.list.innerHTML = slice.map(compareCardHTML).join('');
  if (compareEls.empty) compareEls.empty.hidden = arr.length > 0;
  if (compareEls.moreWrap) compareEls.moreWrap.hidden = arr.length <= compareState.visible;
  if (compareEls.moreInfo) compareEls.moreInfo.textContent = arr.length ? `Zeigt ${Math.min(slice.length, arr.length)} von ${fmtInt(arr.length)}` : '';
  countUp(compareEls.count, arr.length, { format: fmtInt });
  if (compareEls.sub) {
    const maxSaving = Math.max(...GROUPS.map(g => g.saving || 0), 0);
    compareEls.sub.textContent = `${fmtInt(META.comparisonGroups)} Produkte, ${fmtInt(META.comparisonOffers)} Angebote. ${maxSaving > 0.004 ? 'Bis zu ' + fmtEUR(maxSaving) + ' Preisunterschied.' : ''}`;
  }
  if (compareEls.searchClear) compareEls.searchClear.hidden = !compareState.query;
  $$('[data-cmp-sort]', compareEls.sortChips).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cmpSort === compareState.sort)));
}
function initCompare() {
  compareEls.screen = $('#screen-compare');
  if (!compareEls.screen) return;
  compareEls.count = $('#compareCountBig');
  compareEls.sub = $('#compareSub');
  compareEls.search = $('#compareSearch');
  compareEls.searchClear = $('#compareSearchClear');
  compareEls.sortChips = $('#compareSortChips');
  compareEls.list = $('#compareList');
  compareEls.empty = $('#compareEmpty');
  compareEls.moreWrap = $('#compareMoreWrap');
  compareEls.moreBtn = $('#compareMoreBtn');
  compareEls.moreInfo = $('#compareMoreInfo');
  compareEls.sortChips.innerHTML = CMP_SORTS.map(s => `<button class="chip" type="button" data-cmp-sort="${esc(s[0])}" aria-pressed="${compareState.sort === s[0]}">${esc(s[1])}</button>`).join('');
  const doSearch = () => { compareState.query = compareEls.search.value; compareState.visible = CMP_PAGE; renderCompare(); };
  const deb = compareDebounce(doSearch, 160);
  compareEls.search.addEventListener('input', () => { compareEls.searchClear.hidden = !compareEls.search.value; deb(); });
  compareEls.searchClear.addEventListener('click', () => {
    compareEls.search.value = ''; compareState.query = ''; compareEls.searchClear.hidden = true; compareState.visible = CMP_PAGE; renderCompare(); compareEls.search.focus();
  });
  compareEls.sortChips.addEventListener('click', e => {
    const b = e.target.closest('[data-cmp-sort]');
    if (!b) return;
    compareState.sort = b.dataset.cmpSort;
    compareState.visible = CMP_PAGE;
    renderCompare();
  });
  compareEls.list.addEventListener('click', e => {
    const b = e.target.closest('[data-open-offer]');
    if (b) openDetail(b.dataset.openOffer, null);
  });
  compareEls.moreBtn.addEventListener('click', () => {
    compareState.visible += CMP_PAGE;
    renderCompare();
    compareEls.moreBtn.focus({ preventScroll: true });
  });
  renderCompare();
}
function refreshCompare() {
  if (!compareEls.screen) return;
  countUp(compareEls.count, compareGroupsFiltered().length, { format: fmtInt });
}
