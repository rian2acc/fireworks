'use strict';
/* ==========================================================================
   Artikeldetail mit Effekt-Vorschau, Preisvergleich und Quellen
   ========================================================================== */
let preview = null;
let currentDetailId = null;
let detailReturnFocus = null;
const detailEls = {
  overlay: $('#detailOverlay'), content: $('#detailContent'), close: $('#detailClose'), scroll: $('#detailScroll'),
};
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '#';
function detailTile(k, v, unknown) {
  return `<div class="spec-tile"><dt>${esc(k)}</dt><dd class="${unknown ? 'is-unknown' : ''}">${esc(v)}</dd></div>`;
}
function detailCompareHTML(it) {
  const g = GROUP_BY_ITEM.get(it.id);
  if (!g) {
    return `<div class="detail-compare"><h4>Preisvergleich <span>kein weiteres Angebot erfasst</span></h4><p class="detail-foot" style="margin:0">Für dieses Produkt wurde kein zweites Angebot mit gleichem Hersteller, Namen und gleicher Schusszahl gefunden. Regionale Doppelungen desselben Händlers werden zusammengefasst.</p></div>`;
  }
  const best = cheapestOfferOf(g);
  const same = g.saving <= 0.004;
  let rows = '';
  for (const o of g.offers) {
    const r = RETAILER_BY_ID.get(o.retailerId) || { color: '#f6c667' };
    const isCur = o.id === it.id;
    const isBest = best && o.price === best.price;
    const inner = `<span class="retailer-dot" style="--dot:${esc(r.color)}"></span>
      <span class="cr-name">${esc(o.retailer)}${isBest ? '<span class="cr-tag best">günstigst</span>' : ''}${isCur ? '<span class="cr-tag cur">dieses Angebot</span>' : ''}</span>
      ${o.regionShort ? `<span class="cr-region">${esc(o.regionShort)}</span>` : (o.scope ? '<span class="cr-region">Netto.de · NICO</span>' : '')}
      <span class="cr-price">${fmtEUR(o.price)}</span>
      ${o.cardPrice != null ? `<span class="cr-card">${esc(o.cardLabel || 'App/Card')}: ${fmtEUR(o.cardPrice)}</span>` : ''}`;
    if (isCur) rows += `<div class="cmp-row is-current" aria-current="true">${inner}</div>`;
    else rows += `<button class="cmp-row" type="button" data-switch-detail="${esc(o.id)}" aria-label="Angebot von ${esc(o.retailer)} für ${esc(o.name)} ansehen">${inner}</button>`;
  }
  return `<div class="detail-compare">
    <h4>Preisvergleich <span>${g.offers.length} ${plural(g.offers.length, 'Angebot', 'Angebote')} von ${g.retailerCount} ${plural(g.retailerCount, 'Händler', 'Händlern')} · ${same ? 'preisgleich' : 'bis ' + fmtEUR(g.saving) + ' Unterschied'}</span></h4>
    ${rows}
  </div>`;
}
function detailHTML(it) {
  const r = RETAILER_BY_ID.get(it.retailerId) || { color: '#f6c667', name: it.retailer };
  const flags = it.flags || [];
  const unknown = !effectKnown(it);
  const hint = compareHintFor(it);
  const pps = (it.price != null && it.shots > 0 && ['Batterie', 'Single Shot', 'Rakete', 'Sortiment'].includes(it.category)) ? it.price / it.shots : null;
  const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : 'unbekannt';
  const regionText = it.regionShort ? ' · ' + it.regionShort : (it.scope ? ' · Netto.de · NICO' : '');
  const inList = isInList(it.id);
  const bmText = inList ? 'In der Merkliste' : 'Zur Merkliste hinzufügen';
  const effectSrc = effectKnown(it) && it.effectSource && /^https?:\/\//i.test(it.effectSource) ? it.effectSource : null;
  const srcUrl = safeUrl(it.sourceUrl);
  const detailUrl = safeUrl(it.detailUrl);

  let cmpNotes = '';
  if (it.price != null) {
    cmpNotes += hint ? `<span class="${hint.cls}">${esc(hint.text)}</span>` : `<span>Kein Vergleichsangebot mit gleichem Namen erfasst.</span>`;
  }
  if (pps != null) cmpNotes += `<span>ca. ${fmtEUR(pps)} pro Schuss (bei ${fmtInt(it.shots)} Schuss)</span>`;

  const tiles = [
    ['Hersteller', maker, maker === 'unbekannt'],
    ['Händler', it.retailer + regionText, false],
    ['Kategorie', it.category + (it.subtype && it.subtype !== it.category ? ' · ' + it.subtype : ''), false],
    ['Klasse', it.fclass === 'F2' ? 'F2 · ab 18 Jahren' : (it.fclass === 'F1' ? 'F1 · ab 12 Jahren' : 'unbekannt'), !it.fclass || it.fclass === 'unbekannt'],
    ['Schusszahl', it.shots != null ? fmtInt(it.shots) : 'unbekannt', it.shots == null],
    ['NEM', it.nem != null ? fmtNem(it.nem) : 'unbekannt', it.nem == null],
    ['Kaliber', it.calibreMm != null ? it.calibreMm + ' mm' : 'unbekannt', it.calibreMm == null],
    ['Brenndauer', fmtDuration(it.durationSec), it.durationSec == null],
    ['Verkaufsstart', it.saleStart ? it.saleStart + (it.saleEnd ? ' – ' + it.saleEnd : '') : 'unbekannt', !it.saleStart],
    ['Verfügbarkeit', it.availability || 'unbekannt', !it.availability],
    ['Abrufdatum', META.retrieved, false],
  ];

  return `<div class="detail-left">
    <div class="preview-frame">
      <canvas id="effectCanvas" role="img" aria-label="Effekt-Vorschau für ${esc(it.name)}"></canvas>
      <div class="preview-top">
        <span class="badge ${it.fclass === 'F2' ? 'badge-f2' : 'badge-f1'}">${esc(it.fclass)} · ${it.fclass === 'F2' ? 'ab 18' : 'ab 12'}</span>
        <span class="badge">${esc(it.category)}</span>
        ${flags.includes('Neu') ? '<span class="badge badge-new">Neu</span>' : ''}
      </div>
      <div class="preview-bottom">
        <span class="preview-cap"><span class="live-dot" aria-hidden="true"></span><span id="previewCaption">Effekt-Vorschau · ${esc(it.category)}</span></span>
        <button class="preview-toggle" id="previewToggle" type="button" aria-pressed="false" aria-label="Effekt-Vorschau pausieren">${ICON.pause}<span id="previewToggleText">Pause</span></button>
      </div>
    </div>
    <div class="preview-thumbs">
      <div class="p-thumb"><span class="pt-k">Schusszahl</span><span class="pt-v">${it.shots != null ? fmtInt(it.shots) : 'unbekannt'}</span></div>
      <div class="p-thumb"><span class="pt-k">NEM</span><span class="pt-v">${it.nem != null ? fmtNem(it.nem) : 'unbekannt'}</span></div>
      <div class="p-thumb"><span class="pt-k">Brenndauer</span><span class="pt-v">${it.durationSec != null ? fmtDuration(it.durationSec) : 'unbekannt'}</span></div>
    </div>
    <div class="detail-compare" style="margin-top:12px">
      <h4>Quelle &amp; Produktdaten</h4>
      <p class="detail-foot" style="margin:0 0 8px">${esc(r.notes || '')}</p>
      ${r.promo ? `<p class="detail-foot" style="margin:0;color:var(--gold-2)">Aktion: ${esc(r.promo)}</p>` : ''}
    </div>
  </div>
  <div class="detail-right">
    <div class="detail-pills">
      <span class="detail-pill"><span class="retailer-dot" style="--dot:${esc(r.color)}"></span>${esc(it.retailer)}${esc(regionText)}</span>
      <span class="detail-pill ${it.fclass === 'F2' ? 'is-f2' : 'is-f1'}">${esc(it.fclass)} · ${it.fclass === 'F2' ? 'ab 18 Jahren' : 'ab 12 Jahren'}</span>
      ${flags.map(f => `<span class="detail-pill">${esc(f)}</span>`).join('')}
      ${it.articleNo ? `<span class="detail-pill">Art.-Nr. ${esc(it.articleNo)}</span>` : ''}
    </div>
    <p class="detail-maker">${esc(maker)}</p>
    <h2 class="detail-name" id="detailTitle">${esc(it.name)}</h2>
    <div class="effect-box">
      <span class="effect-label">Effektbeschreibung</span>
      <p class="effect-text${unknown ? ' is-unknown' : ''}">${esc(unknown ? 'unbekannt – in den erfassten Quellen ist keine Effektbeschreibung angegeben.' : it.effect)}</p>
      ${effectSrc ? `<p class="effect-src">Effekttext-Quelle: <a href="${esc(effectSrc)}" target="_blank" rel="noopener noreferrer">Originalangabe öffnen ↗</a></p>` : ''}
    </div>
    <div class="detail-price-box">
      <div class="dp-main"><span class="dp-price${it.price == null ? ' is-unknown' : ''}">${it.price != null ? fmtEUR(it.price) : 'Preis unbekannt'}</span></div>
      <div class="dp-notes">
        ${it.cardPrice != null ? `<span class="price-card">${esc(it.cardLabel || 'App/Card')}-Preis: ${fmtEUR(it.cardPrice)}${it.cardNote ? ' · ' + esc(it.cardNote) : ''}</span>` : ''}
        ${it.price == null ? '<span>Im erfassten Prospekt stand kein Preis. Bitte im Markt prüfen.</span>' : ''}
        ${cmpNotes}
      </div>
    </div>
    ${detailCompareHTML(it)}
    <dl class="spec-tiles">
      ${tiles.map(t => detailTile(t[0], t[1], t[2])).join('')}
    </dl>
    <div class="detail-actions">
      <button class="btn btn-primary" id="detailBookmarkBtn" type="button" data-detail-bookmark="${esc(it.id)}" aria-pressed="${inList}" aria-label="${bmText}: ${esc(it.name)}">${inList ? ICON.bookmarkFill : ICON.bookmark}<span>${bmText}</span></button>
      <a class="btn btn-quiet" href="${esc(srcUrl)}" target="_blank" rel="noopener noreferrer">Quelle öffnen ${ICON.ext}</a>
      ${detailUrl !== '#' ? `<a class="btn btn-quiet" href="${esc(detailUrl)}" target="_blank" rel="noopener noreferrer">Produktdaten ${ICON.ext}</a>` : ''}
    </div>
    <p class="detail-foot">Abgerufen am ${esc(META.retrieved)}. Preise ohne Gewähr, solange der Vorrat reicht. App-/Card-Preise gelten nur mit dem jeweiligen Programm.${it.articleNo ? ' Artikelnummer: ' + esc(it.articleNo) + '.' : ''}</p>
  </div>`;
}

function updatePreviewUI() {
  const cap = $('#previewCaption'), btn = $('#previewToggle'), txt = $('#previewToggleText');
  if (!cap || !btn) return;
  if (!preview || !preview.ctx) { btn.hidden = true; cap.textContent = 'Vorschau nicht verfügbar'; return; }
  if (preview.reduced) {
    cap.textContent = 'Statische Vorschau · Bewegung reduziert';
    btn.hidden = true;
    return;
  }
  btn.hidden = false;
  const paused = preview.paused;
  btn.setAttribute('aria-pressed', String(paused));
  btn.setAttribute('aria-label', paused ? 'Effekt-Vorschau abspielen' : 'Effekt-Vorschau pausieren');
  btn.innerHTML = (paused ? ICON.play : ICON.pause) + `<span id="previewToggleText">${paused ? 'Abspielen' : 'Pause'}</span>`;
  cap.textContent = paused ? 'Vorschau pausiert' : 'Effekt-Vorschau · ' + (currentDetailId && ITEM_BY_ID.get(currentDetailId) ? ITEM_BY_ID.get(currentDetailId).category : '');
}
function syncDetailBookmark() {
  const btn = $('#detailBookmarkBtn');
  if (!btn || !currentDetailId) return;
  const it = ITEM_BY_ID.get(currentDetailId);
  if (!it) return;
  const on = isInList(it.id);
  btn.setAttribute('aria-pressed', String(on));
  const label = on ? 'In der Merkliste' : 'Zur Merkliste hinzufügen';
  btn.setAttribute('aria-label', `${on ? 'Aus der Merkliste entfernen' : 'Zur Merkliste hinzufügen'}: ${it.name}`);
  btn.innerHTML = (on ? ICON.bookmarkFill : ICON.bookmark) + `<span>${label}</span>`;
}

function openDetail(id) {
  const it = ITEM_BY_ID.get(id);
  if (!it) return;
  if (typeof closeCompare === 'function') closeCompare();
  if (typeof closeList === 'function') closeList();
  if (detailEls.overlay.hidden) detailReturnFocus = document.activeElement;
  currentDetailId = id;
  detailEls.content.innerHTML = detailHTML(it);
  showOverlay(detailEls.overlay);
  detailEls.scroll.scrollTop = 0;

  const canvas = $('#effectCanvas');
  if (canvas) {
    if (!preview) {
      preview = new PreviewStage(canvas);
    } else {
      preview.stopLoop();
      preview.canvas = canvas;
      preview.ctx = canvas.getContext('2d', { alpha: false });
      preview.raf = 0;
      if (preview.bindResizeObserver) preview.bindResizeObserver();
    }
    preview.reduced = prefersReduced;
    preview.paused = false;
    preview.setItem(it);
    preview.setActive(true);
  }
  updatePreviewUI();
  syncDetailBookmark();
  setTimeout(() => { if (!detailEls.overlay.hidden) detailEls.close.focus(); }, 30);
}
function closeDetail() {
  if (!detailEls.overlay || detailEls.overlay.hidden) return;
  if (preview) preview.setActive(false);
  hideOverlay(detailEls.overlay);
  currentDetailId = null;
  if (detailReturnFocus && document.contains(detailReturnFocus)) { try { detailReturnFocus.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
  detailReturnFocus = null;
}
function togglePreview() {
  if (!preview || preview.reduced || !preview.ctx) return;
  preview.setPaused(!preview.paused);
  updatePreviewUI();
}

function initDetail() {
  detailEls.close.addEventListener('click', closeDetail);
  detailEls.overlay.addEventListener('click', e => { if (e.target === detailEls.overlay) closeDetail(); });
  detailEls.content.addEventListener('click', e => {
    const bm = e.target.closest('[data-detail-bookmark]');
    if (bm) { toggleListItem(bm.dataset.detailBookmark); return; }
    const tg = e.target.closest('#previewToggle');
    if (tg) { togglePreview(); return; }
    const sw = e.target.closest('[data-switch-detail]');
    if (sw) { openDetail(sw.dataset.switchDetail); return; }
  });
}
