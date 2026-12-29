'use strict';
/* ==========================================================================
   Merkliste: Positionen, Mengen, App-/Card-Preise, Gesamtsumme
   ========================================================================== */
const listEls = {};

function listTotals() {
  if (!listLoaded) loadList();
  let total = 0, regular = 0, savings = 0, unknown = 0, cardApplied = 0, qty = 0;
  for (const entry of list) {
    const it = ITEM_BY_ID.get(entry.id);
    if (!it) continue;
    qty += entry.qty;
    if (it.price == null) { unknown += 1; continue; }
    const eff = cardToggleOn && it.cardPrice != null ? it.cardPrice : it.price;
    total += eff * entry.qty;
    regular += it.price * entry.qty;
    if (cardToggleOn && it.cardPrice != null) { savings += (it.price - it.cardPrice) * entry.qty; cardApplied += 1; }
  }
  return { total: Math.round(total * 100) / 100, regular: Math.round(regular * 100) / 100, savings: Math.round(savings * 100) / 100, unknown, cardApplied, qty, positions: list.length };
}
function listItemHTML(entry) {
  const it = ITEM_BY_ID.get(entry.id);
  if (!it) return '';
  const r = retailerOf(it);
  const hasCard = it.cardPrice != null && it.price != null;
  let priceHTML = '';
  if (it.price == null) {
    priceHTML = '<span class="li-price" style="font-size:.76rem;color:var(--muted)">Preis unbekannt</span>';
  } else if (cardToggleOn && hasCard) {
    priceHTML = `<span class="li-price" style="color:var(--accent)">${fmtEUR(it.cardPrice)}</span>
      <span class="li-reg">${fmtEUR(it.price)}</span>
      <span class="li-cardprice">${esc(it.cardLabel || 'App/Card')}</span>`;
  } else {
    priceHTML = `<span class="li-price">${fmtEUR(it.price)}</span>${hasCard ? `<span class="li-cardprice" style="color:var(--muted);font-weight:500">${esc(it.cardLabel || 'App/Card')} ${fmtEUR(it.cardPrice)}</span>` : ''}`;
  }
  const metaBits = [retailerLabel(it), it.category];
  if (it.fclass) metaBits.push(it.fclass);
  return `<article class="li-card" data-id="${esc(it.id)}" tabindex="0" role="button" aria-label="Details zu ${esc(it.name)} öffnen">
    <div class="li-thumb" aria-hidden="true">${illustrationSVG(it)}</div>
    <div class="li-info">
      <h3 class="li-name">${esc(it.name)}</h3>
      <p class="li-meta"><i class="retailer-dot" style="--dot:${esc(r.color)}"></i> ${esc(metaBits.join(' · '))}</p>
      <div class="li-controls">
        <div class="qty" role="group" aria-label="Menge für ${esc(it.name)}">
          <button type="button" data-qty="-1" data-id="${esc(it.id)}" aria-label="Menge verringern"${entry.qty <= 1 ? ' disabled' : ''}>${ICO.minus}</button>
          <output aria-label="Menge">${entry.qty}</output>
          <button type="button" data-qty="1" data-id="${esc(it.id)}" aria-label="Menge erhöhen"${entry.qty >= 99 ? ' disabled' : ''}>${ICO.plus}</button>
        </div>
      </div>
    </div>
    <div class="li-side">
      ${priceHTML}
      <button class="li-remove" type="button" data-remove="${esc(it.id)}" aria-label="${esc(it.name)} von der Merkliste entfernen" title="Entfernen">${ICO.trash}</button>
    </div>
  </article>`;
}
function renderMerkliste() {
  if (!listEls.items) return;
  if (!listLoaded) loadList();
  const t = listTotals();
  listEls.sub.textContent = t.positions ? `${t.positions} ${plural(t.positions, 'Position', 'Positionen')} · ${t.qty} ${plural(t.qty, 'Artikel', 'Artikel')}` : 'Noch keine Artikel.';
  countUp(listEls.count, t.positions, { format: fmtInt });
  listEls.summary.hidden = t.positions === 0;
  listEls.empty.hidden = t.positions > 0;
  listEls.items.innerHTML = list.map(listItemHTML).join('');
  if (t.positions) {
    listEls.cardToggle.checked = cardToggleOn;
    countUp(listEls.total, t.total, { format: fmtPrice2 });
    let side = '';
    if (cardToggleOn && t.savings > 0.004) side += `<span class="save">Du sparst ${fmtEUR(t.savings)} mit App/Card</span>`;
    else if (cardToggleOn) side += '<span>Keine App-/Card-Preise in der Auswahl – reguläre Preise</span>';
    else side += '<span>Reguläre Preise, ohne App-/Card-Rabatt</span>';
    if (t.unknown > 0) side += `<br><span class="warn">${t.unknown} ${plural(t.unknown, 'Artikel', 'Artikel')} ohne Preis nicht eingerechnet</span>`;
    listEls.totalSide.innerHTML = side;
  } else {
    listEls.total._cuVal = 0;
  }
  listEls.note.textContent = cardToggleOn
    ? 'App-/Card-Preise gelten nur mit dem jeweiligen Programm; sonst zahlst du den regulären Preis. Die Merkliste bleibt lokal in deinem Browser. Preise ohne Gewähr.'
    : 'Die Merkliste bleibt lokal in deinem Browser. Preise ohne Gewähr, solange der Vorrat reicht.';
}
function initList() {
  loadList();
  listEls.screen = $('#screen-list');
  listEls.count = $('#listCountBig');
  listEls.sub = $('#listSub');
  listEls.summary = $('#listSummary');
  listEls.total = $('#listTotal');
  listEls.totalSide = $('#listTotalSide');
  listEls.note = $('#listNote');
  listEls.cardToggle = $('#cardToggle');
  listEls.items = $('#listItems');
  listEls.empty = $('#listEmpty');
  if (!listEls.screen) return;
  onListChange(renderMerkliste);
  listEls.cardToggle.addEventListener('change', () => { cardToggleOn = listEls.cardToggle.checked; renderMerkliste(); });
  listEls.items.addEventListener('click', e => {
    const q = e.target.closest('[data-qty]');
    if (q) { changeQty(q.dataset.id, parseInt(q.dataset.qty, 10)); return; }
    const rm = e.target.closest('[data-remove]');
    if (rm) { removeFromList(rm.dataset.remove); return; }
    const card = e.target.closest('.li-card');
    if (card) openDetail(card.dataset.id, card);
  });
  listEls.items.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.li-card') && !e.target.closest('button')) {
      e.preventDefault();
      openDetail(e.target.closest('.li-card').dataset.id, e.target.closest('.li-card'));
    }
  });
  renderMerkliste();
  syncBookmarkButtons();
}
