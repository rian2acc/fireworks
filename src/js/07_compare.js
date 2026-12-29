'use strict';
/* ==========================================================================
   Preisvergleichs-Dialog: dieselben Produkte bei mehreren Händlern
   ========================================================================== */
const CMP_PAGE = 12;
const cmpState = { query: '', tokens: [], sort: 'saving-desc', visible: CMP_PAGE };
const cmpEls = {
  overlay: $('#compareOverlay'), close: $('#compareClose'), list: $('#compareList'), moreWrap: $('#compareMoreWrap'), more: $('#compareMore'),
  search: $('#compareSearch'), sort: $('#compareSort'), count: $('#compareCount'), scroll: $('#compareScroll'),
};
let cmpReturnFocus = null;

function cmpMatches(g) {
  if (!cmpState.tokens.length) return true;
  const base = [g.name, g.maker, g.brand, g.category, g.subtype, g.fclass, g.shots == null ? '' : String(g.shots), g.offers.map(o => o.retailer + ' ' + (o.regionShort || '')).join(' ')].join(' ');
  const s1 = foldSimple(base), s2 = foldTrans(base);
  for (const t of cmpState.tokens) if (!s1.includes(t.a) && !s2.includes(t.b)) return false;
  return true;
}
function cmpSorted() {
  const arr = GROUPS.filter(cmpMatches);
  const list = arr.slice();
  const byName = (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true }) || a.maker.localeCompare(b.maker, 'de');
  switch (cmpState.sort) {
    case 'retailers-desc': list.sort((a, b) => b.retailerCount - a.retailerCount || b.saving - a.saving || byName(a, b)); break;
    case 'price-asc': list.sort((a, b) => a.minPrice - b.minPrice || byName(a, b)); break;
    case 'name-asc': list.sort(byName); break;
    default: list.sort((a, b) => b.saving - a.saving || byName(a, b));
  }
  return list;
}
function cmpCardHTML(g) {
  const rep = cheapestOfferOf(g) || g.offers[0];
  if (!rep) return '';
  const unequal = g.saving > 0.004;
  let rows = '';
  for (const o of g.offers) {
    const r = RETAILER_BY_ID.get(o.retailerId) || { color: '#f6c667' };
    const isBest = unequal && o.price === g.minPrice;
    const region = o.regionShort || (o.scope ? 'Netto.de · NICO' : '');
    rows += `<div class="cmp-offer${isBest ? ' is-best' : ''}">
      <span class="retailer-dot" style="--dot:${esc(r.color)}"></span>
      <span class="cmp-offer-name"><b>${esc(o.retailer)}</b>${isBest ? '<span class="cmp-best-tag">günstigst</span>' : ''}${region ? `<small>${esc(region)}</small>` : ''}</span>
      <span class="cmp-offer-price">${fmtEUR(o.price)}${o.cardPrice != null ? `<small>${esc(o.cardLabel || 'App/Card')}: ${fmtEUR(o.cardPrice)}</small>` : ''}</span>
      <button class="cmp-detail-btn" type="button" data-cmp-detail="${esc(o.id)}" aria-label="Details zu ${esc(o.name)} bei ${esc(o.retailer)} ansehen">Details ${ICON.arrow}</button>
    </div>`;
  }
  return `<article class="cmp-card">
    <div class="cmp-card-left">
      <div class="cmp-thumb">${illustrationSVG(rep)}</div>
      <div class="cmp-info">
        <p class="cmp-kicker">${esc(g.maker)} · ${esc(g.category)}</p>
        <h3 class="cmp-title">${esc(g.name)}</h3>
        <p class="cmp-meta">${g.shots != null ? fmtInt(g.shots) + ' Schuss · ' : ''}${esc(g.fclass)} · ${g.offers.length} ${plural(g.offers.length, 'Angebot', 'Angebote')} von ${g.retailerCount} ${plural(g.retailerCount, 'Händler', 'Händlern')}</p>
        <span class="cmp-saving${unequal ? '' : ' is-equal'}">${unequal ? 'bis zu ' + fmtEUR(g.saving) + ' sparen' : 'Preisgleich'}</span>
      </div>
    </div>
    <div class="cmp-offers">${rows}</div>
  </article>`;
}
function renderCompare(resetPage) {
  if (resetPage) cmpState.visible = CMP_PAGE;
  cmpState.tokens = cmpState.query.trim().toLowerCase().split(/\s+/).filter(Boolean).map(t => ({ a: foldSimple(t), b: foldTrans(t) }));
  const arr = cmpSorted();
  const total = arr.length;
  const shown = arr.slice(0, cmpState.visible);
  if (total === 0) {
    cmpEls.list.innerHTML = `<div class="compare-empty">Kein Vergleich passt zu „${esc(cmpState.query)}“. Versuche einen anderen Produkt- oder Händlernamen.</div>`;
  } else {
    cmpEls.list.innerHTML = shown.map(cmpCardHTML).join('');
  }
  const offerCount = arr.reduce((a, g) => a + g.offers.length, 0);
  cmpEls.count.textContent = `${fmtInt(total)} ${plural(total, 'Vergleich', 'Vergleiche')} · ${fmtInt(offerCount)} Angebote`;
  const remaining = total - shown.length;
  cmpEls.moreWrap.hidden = remaining <= 0;
  if (remaining > 0) cmpEls.more.textContent = `Weitere Vergleiche anzeigen (${fmtInt(Math.min(CMP_PAGE, remaining))})`;
}

function openCompare() {
  if (typeof closeDetail === 'function') closeDetail();
  if (typeof closeList === 'function') closeList();
  if (cmpEls.overlay.hidden) cmpReturnFocus = document.activeElement;
  cmpState.query = ''; cmpState.sort = 'saving-desc'; cmpState.visible = CMP_PAGE;
  cmpEls.search.value = ''; cmpEls.sort.value = 'saving-desc';
  showOverlay(cmpEls.overlay);
  renderCompare(false);
  cmpEls.scroll.scrollTop = 0;
  setTimeout(() => { if (!cmpEls.overlay.hidden) cmpEls.search.focus(); }, 30);
}
function closeCompare() {
  if (!cmpEls.overlay || cmpEls.overlay.hidden) return;
  hideOverlay(cmpEls.overlay);
  if (cmpReturnFocus && document.contains(cmpReturnFocus)) { try { cmpReturnFocus.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
  cmpReturnFocus = null;
}

function initCompare() {
  $$('[data-open-compare]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openCompare(); }));
  cmpEls.close.addEventListener('click', closeCompare);
  cmpEls.overlay.addEventListener('click', e => { if (e.target === cmpEls.overlay) closeCompare(); });
  const onSearch = debounce(() => { cmpState.query = cmpEls.search.value; renderCompare(true); cmpEls.scroll.scrollTop = 0; }, 120);
  cmpEls.search.addEventListener('input', onSearch);
  cmpEls.sort.addEventListener('change', () => { cmpState.sort = cmpEls.sort.value; renderCompare(true); });
  cmpEls.more.addEventListener('click', () => { cmpState.visible += CMP_PAGE; renderCompare(false); });
  cmpEls.list.addEventListener('click', e => {
    const b = e.target.closest('[data-cmp-detail]');
    if (!b) return;
    const id = b.dataset.cmpDetail;
    closeCompare();
    if (typeof openDetail === 'function') openDetail(id);
  });
}
