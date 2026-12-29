'use strict';
/* ==========================================================================
   Detailansicht: Shared-Element-Transition, Wischen nach unten, volle Daten
   ========================================================================== */
const detailEls = {};
let detailOpen = false;
let currentDetailId = null;
let detailSourceEl = null;
let detailSourceId = null;
let detailReturnFocus = null;
let detailDrag = null;
let detailAnimCancel = null;
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
const regionLabel = it => it.regionShort ? it.regionShort : (it.scope ? 'Netto.de · NICO' : '');

function detailTagsHTML(it) {
  const tags = [`<span class="d-tag is-cat" data-vt="tag">${esc(it.category)}</span>`];
  if (it.fclass === 'F2') tags.push('<span class="d-tag is-f2">F2 · ab 18</span>');
  else if (it.fclass === 'F1') tags.push('<span class="d-tag is-f1">F1 · ab 12</span>');
  for (const f of (it.flags || [])) tags.push(`<span class="d-tag${f === 'Neu' ? ' is-new' : ''}">${esc(f)}</span>`);
  return tags.join('');
}
function detailCompareRows(it, g) {
  const best = cheapestOfferOf(g);
  const sorted = g.offers.slice().sort((a, b) => (a.price == null ? 1e9 : a.price) - (b.price == null ? 1e9 : b.price));
  let rows = '';
  for (const o of sorted) {
    const r = retailerOf(o);
    const isCur = o.id === it.id;
    const isBest = best && o.price === best.price;
    const inner = `<span class="retailer-dot" style="--dot:${esc(r.color)}"></span>
      <span class="d-cmp-name">${esc(o.retailer)}${isBest ? '<span class="d-cmp-tag">günstigst</span>' : ''}${isCur ? '<span class="d-cmp-tag">dieses Angebot</span>' : ''}${o.regionShort ? `<small>${esc(o.regionShort)}</small>` : (o.scope ? '<small>Netto.de</small>' : '')}${o.cardPrice != null ? `<small>${esc(o.cardLabel || 'App/Card')} ${fmtEUR(o.cardPrice)}</small>` : ''}</span>
      <span class="d-cmp-price">${o.price != null ? fmtEUR(o.price) : 'unbekannt'}</span>
      ${isCur ? '' : `<span class="d-cmp-arrow">${ICO.arrow}</span>`}`;
    if (isCur) rows += `<div class="d-cmp-offer is-current${isBest ? ' is-best' : ''}" aria-current="true">${inner}</div>`;
    else rows += `<button class="d-cmp-offer${isBest ? ' is-best' : ''}" type="button" data-switch-detail="${esc(o.id)}" aria-label="Angebot von ${esc(o.retailer)} ansehen">${inner}</button>`;
  }
  return rows;
}
function detailBodyHTML(it) {
  const r = retailerOf(it);
  const unknown = !effectKnown(it);
  const hint = compareHintFor(it);
  const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : 'unbekannt';
  const pps = (it.price != null && it.shots > 0 && ['Batterie', 'Single Shot', 'Rakete', 'Sortiment'].includes(it.category)) ? it.price / it.shots : null;
  const effectSrc = effectKnown(it) ? safeUrl(it.effectSource) : '';
  const srcUrl = safeUrl(it.sourceUrl);
  const detailUrl = safeUrl(it.detailUrl);
  const g = GROUP_BY_ITEM.get(it.id);

  const tiles = [
    ['Schusszahl', it.shots != null ? fmtInt(it.shots) : 'unbekannt', it.shots == null],
    ['Brenndauer', fmtDuration(it.durationSec), it.durationSec == null],
    ['Nettoexplosivmasse', it.nem != null ? fmtNem(it.nem) : 'unbekannt', it.nem == null],
    ['Kaliber', it.calibreMm != null ? it.calibreMm + ' mm' : 'unbekannt', it.calibreMm == null],
    ['Klasse', it.fclass === 'F2' ? 'F2 · ab 18' : (it.fclass === 'F1' ? 'F1 · ab 12' : 'unbekannt'), !it.fclass || it.fclass === 'unbekannt'],
    ['Preis pro Schuss', pps != null ? 'ca. ' + fmtEUR(pps) : 'unbekannt', pps == null],
  ];
  let cmp = '';
  if (!g) {
    cmp = `<section class="d-card">
      <p class="d-label">Preisvergleich</p>
      <p class="d-effect is-unknown">Kein weiteres Angebot mit gleichem Hersteller, Namen und gleicher Schusszahl erfasst.</p>
    </section>`;
  } else {
    const same = g.saving <= 0.004;
    cmp = `<section class="d-card">
      <p class="d-label">Preisvergleich · ${g.offers.length} ${plural(g.offers.length, 'Angebot', 'Angebote')} · ${g.retailerCount} ${plural(g.retailerCount, 'Händler', 'Händler')}</p>
      ${detailCompareRows(it, g)}
      <p class="micro-note" style="text-align:left;margin-top:10px">${same ? 'Preisgleich im erfassten Vergleich.' : 'Bis zu ' + fmtEUR(g.saving) + ' Preisunterschied im erfassten Vergleich.'}</p>
    </section>`;
  }
  const linkBtns = [];
  if (srcUrl) linkBtns.push(`<a class="d-link-btn" href="${esc(srcUrl)}" target="_blank" rel="noopener noreferrer">Quelle öffnen ${ICO.ext}</a>`);
  if (detailUrl) linkBtns.push(`<a class="d-link-btn" href="${esc(detailUrl)}" target="_blank" rel="noopener noreferrer">Produktdaten ${ICO.ext}</a>`);

  return `
    <div class="d-price-row">
      <div>
        <span class="d-price${it.price == null ? ' is-unknown' : ''}" data-vt="price" id="detailPrice">${it.price == null ? 'unbekannt' : fmtEUR(it.price)}</span>
        <span class="d-price-sub">${it.price == null ? 'Kein Preis erfasst' : 'bei ' + esc(retailerLabel(it)) + ' · inkl. MwSt.'}${it.cardPrice != null ? ` · <span class="card-deal">${esc(it.cardLabel || 'App/Card')} ${fmtEUR(it.cardPrice)}</span>` : ''}</span>
      </div>
    </div>
    ${hint ? `<div class="d-hint"><span>${esc(hint.text)}</span></div>` : ''}
    <section class="d-card">
      <p class="d-label">Effekt</p>
      <p class="d-effect${unknown ? ' is-unknown' : ''}">${esc(unknown ? 'Effektbeschreibung unbekannt.' : it.effect)}</p>
      ${effectSrc ? `<a class="d-inline-link" href="${esc(effectSrc)}" target="_blank" rel="noopener noreferrer">Effekttext-Quelle ${ICO.ext}</a>` : ''}
    </section>

    <dl class="d-grid">
      ${tiles.map(t => `<div class="d-tile"><dt>${esc(t[0])}</dt><dd class="${t[2] ? 'is-unknown' : ''}">${esc(t[1])}</dd></div>`).join('')}
    </dl>

    <div class="d-meta-list">
      <div class="d-meta-row"><span>Händler</span><span><i class="retailer-dot" style="--dot:${esc(r.color)}"></i>${esc(it.retailer)}${it.region ? ' · ' + esc(it.region) : (it.scope ? ' · Netto.de' : '')}</span></div>
      <div class="d-meta-row"><span>Hersteller</span><span>${esc(maker)}</span></div>
      <div class="d-meta-row"><span>Verfügbarkeit</span><span>${esc(it.availability || 'unbekannt')}</span></div>
      <div class="d-meta-row"><span>Verkauf</span><span>${it.saleStart ? esc(it.saleStart) + (it.saleEnd ? ' – ' + esc(it.saleEnd) : '') : 'unbekannt'}</span></div>
      <div class="d-meta-row"><span>Abrufdatum</span><span>${esc(META.retrieved)}</span></div>
    </div>

    ${cmp}

    ${linkBtns.length ? `<div class="d-links">${linkBtns.join('')}</div>` : ''}
    <p class="micro-note" style="text-align:left;margin-top:16px">Preisangabe vom ${esc(META.retrieved)}, ohne Gewähr, solange der Vorrat reicht. F2-Feuerwerk erst ab 18 Jahren. Alle Illustrationen sind eigene Grafiken.</p>`;
}

function renderDetailInto(it) {
  currentDetailId = it.id;
  detailEls.tags.innerHTML = detailTagsHTML(it);
  detailEls.title.textContent = it.name;
  detailEls.title.classList.toggle('is-long', it.name.length > 22);
  detailEls.maker.textContent = `${it.maker && it.maker !== 'unbekannt' ? it.maker : 'Hersteller unbekannt'} · ${retailerLabel(it)}`;
  detailEls.body.innerHTML = detailBodyHTML(it);
  detailEls.save.dataset.bookmark = it.id;
  syncBookmarkButtons();
  detailEls.scroll.scrollTop = 0;
  if (fx) fx.showItem(it);
}
function pushDetailState(id) {
  try {
    if (history.state && history.state.detail) history.replaceState({ detail: id }, '');
    else history.pushState({ detail: id }, '');
  } catch (e) { /* egal */ }
}
function applyDetailDrag(y) {
  const H = window.innerHeight || 800;
  const yy = Math.max(0, y);
  detailEls.sheet.style.transform = `translate3d(0,${yy.toFixed(1)}px,0) scale(${(1 - Math.min(0.045, yy / H * 0.05)).toFixed(4)})`;
  detailEls.sheet.style.opacity = String(Math.max(0.5, 1 - yy / H * 0.55).toFixed(3));
}
function cancelDetailAnim() { if (detailAnimCancel) { detailAnimCancel(); detailAnimCancel = null; } }
function hideDetailNow(opts = {}) {
  cancelDetailAnim();
  if (detailEls.overlay) detailEls.overlay.hidden = true;
  if (detailEls.sheet) {
    detailEls.sheet.style.transform = '';
    detailEls.sheet.style.opacity = '';
    detailEls.sheet.style.transition = '';
    setVtNames(detailEls.sheet, false);
  }
  const app = $('#app');
  if (app) app.removeAttribute('inert');
  document.body.classList.remove('detail-open');
  detailOpen = false;
  currentDetailId = null;
  detailSourceEl = null;
  detailSourceId = null;
  detailDrag = null;
  const rf = detailReturnFocus;
  detailReturnFocus = null;
  if (rf && rf.isConnected && !opts.noFocus) { try { rf.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
  if (fx && currentTab === 'discover' && typeof activeDiscoverItem !== 'undefined') {
    if (activeDiscoverItem) fx.showItem(activeDiscoverItem);
  }
}
function closeDetailViaAnimation(startY, startV, noHistoryBack) {
  const H = window.innerHeight || 800;
  if (prefersReduced) {
    hideDetailNow();
    if (!noHistoryBack && history.state && history.state.detail) { try { history.back(); } catch (e) { /* egal */ } }
    return;
  }
  cancelDetailAnim();
  detailAnimCancel = springPhysics(startY || 0, H, {
    stiffness: 300, damping: 34, v0: startV || 0,
    onUpdate: y => { applyDetailDrag(Math.max(0, y)); },
    onDone: () => {
      detailAnimCancel = null;
      hideDetailNow();
      if (!noHistoryBack && history.state && history.state.detail) { try { history.back(); } catch (e) { /* egal */ } }
    },
  });
}
function closeDetail(opts = {}) {
  if (!detailOpen) return;
  if (opts.fromPopstate) {
    if (vtSupported && !prefersReduced && detailSourceEl && detailSourceEl.isConnected && detailSourceId === currentDetailId) {
      const src = detailSourceEl, srcId = currentDetailId;
      try {
        const vt = document.startViewTransition(() => {
          if (currentDetailId !== srcId) return;
          hideDetailNow();
          setVtNames(src, true);
        });
        if (vt.finished) vt.finished.catch(() => {}).finally(() => { if (!src.closest('.scene')) setVtNames(src, false); });
        return;
      } catch (e) { /* Fallback */ }
    }
    hideDetailNow();
    return;
  }
  if (history.state && history.state.detail) { try { history.back(); return; } catch (e) { /* Fallback */ } }
  closeDetailViaAnimation(detailDrag ? detailDrag.y : 0, 0, true);
}
function openDetail(id, sourceEl) {
  const it = ITEM_BY_ID.get(id);
  if (!it) return;
  if (detailOpen) { switchDetail(id); return; }
  closeAllSheets();
  detailSourceEl = sourceEl || null;
  if (sourceEl) {
    const sc = sourceEl.closest('.scene');
    detailSourceId = sc ? sc.dataset.id : (sourceEl.dataset && sourceEl.dataset.id) || null;
  } else { detailSourceId = null; }
  detailReturnFocus = (sourceEl && sourceEl.querySelector && sourceEl.querySelector('[data-open-detail]')) || document.activeElement;
  if (!detailReturnFocus || !detailReturnFocus.isConnected) detailReturnFocus = document.activeElement;
  detailOpen = true;
  const app = $('#app');
  if (app) app.setAttribute('inert', '');
  if (fx) fx.showItem(it);
  const useVT = !!(vtSupported && !prefersReduced && sourceEl);
  const showNow = () => {
    document.body.classList.add('detail-open');
    detailEls.overlay.hidden = false;
    renderDetailInto(it);
    detailEls.sheet.style.transform = '';
    detailEls.sheet.style.opacity = '';
    if (useVT) setVtNames(detailEls.sheet, true);
    else if (sourceEl) setVtNames(sourceEl, false);
    try { detailEls.close.focus({ preventScroll: true }); } catch (e) { /* egal */ }
  };
  pushDetailState(id);
  if (useVT) {
    try {
      setVtNames(sourceEl, true);
      const vt = document.startViewTransition(() => {
        setVtNames(sourceEl, false);
        showNow();
      });
      if (vt.ready) vt.ready.catch(() => {});
      if (vt.finished) vt.finished.catch(() => {});
      return;
    } catch (e) { /* Fallback unten */ }
  }
  showNow();
  if (!prefersReduced) {
    detailEls.sheet.style.transform = 'translate3d(0,26px,0) scale(.986)';
    detailEls.sheet.style.opacity = '0';
    cancelDetailAnim();
    detailAnimCancel = springPhysics(26, 0, {
      stiffness: 380, damping: 34,
      onUpdate: y => {
        detailEls.sheet.style.transform = `translate3d(0,${y.toFixed(2)}px,0) scale(${(1 - Math.min(0.014, Math.max(0, y) * 0.0005)).toFixed(4)})`;
        detailEls.sheet.style.opacity = String(1 - Math.min(0.35, Math.max(0, y) / 120));
      },
      onDone: () => { detailAnimCancel = null; detailEls.sheet.style.transform = ''; detailEls.sheet.style.opacity = ''; },
    });
  }
}
function switchDetail(id) {
  const it = ITEM_BY_ID.get(id);
  if (!it || !detailOpen) return;
  detailSourceEl = null; detailSourceId = null;
  renderDetailInto(it);
  pushDetailState(id);
  detailEls.body.style.opacity = '0.25';
  requestAnimationFrame(() => {
    detailEls.body.style.transition = prefersReduced ? 'none' : 'opacity .32s ease';
    detailEls.body.style.opacity = '1';
    setTimeout(() => { detailEls.body.style.transition = ''; detailEls.body.style.opacity = ''; }, 360);
  });
}
function onDetailMotionChange() {
  if (prefersReduced && detailAnimCancel) { cancelDetailAnim(); if (detailOpen) { detailEls.sheet.style.transform = ''; detailEls.sheet.style.opacity = ''; } }
}
function initDetail() {
  detailEls.overlay = $('#detailOverlay');
  detailEls.sheet = $('#detailSheet');
  detailEls.top = $('#detailTop');
  detailEls.scroll = $('#detailScroll');
  detailEls.hero = $('#detailHero');
  detailEls.tags = $('#detailTags');
  detailEls.title = $('#detailTitle');
  detailEls.maker = $('#detailMaker');
  detailEls.body = $('#detailBody');
  detailEls.close = $('#detailClose');
  detailEls.save = $('#detailSave');
  if (!detailEls.overlay) return;
  detailEls.save.classList.add('detail-save');
  detailEls.close.addEventListener('click', () => closeDetail());
  detailEls.overlay.addEventListener('click', e => {
    if (e.target === detailEls.overlay) closeDetail();
  });
  detailEls.body.addEventListener('click', e => {
    const sw = e.target.closest('[data-switch-detail]');
    if (sw) { e.preventDefault(); switchDetail(sw.dataset.switchDetail); }
  });

  /* Wischen nach unten: Griff oben + Inhalt ganz oben */
  const dragState = { active: false, startY: 0, lastY: 0, lastT: 0, y: 0, v: 0, startT: 0, pid: null, touch: false };
  const startDrag = (y, touch) => {
    cancelDetailAnim();
    dragState.active = true; dragState.startY = y; dragState.lastY = y; dragState.lastT = performance.now(); dragState.startT = dragState.lastT; dragState.y = 0; dragState.v = 0; dragState.touch = !!touch;
    detailEls.sheet.style.transition = 'none';
  };
  const moveDrag = y => {
    if (!dragState.active) return;
    const now = performance.now();
    const raw = Math.max(0, y - dragState.startY);
    const damp = raw > 240 ? 240 + (raw - 240) * 0.42 : raw;
    const dt = Math.max(1, now - dragState.lastT);
    dragState.v = (y - dragState.lastY) / dt;
    dragState.lastY = y; dragState.lastT = now; dragState.y = damp;
    applyDetailDrag(damp);
  };
  const endDrag = () => {
    if (!dragState.active) return;
    dragState.active = false;
    const H = window.innerHeight || 800;
    const shouldClose = dragState.y > Math.min(140, H * 0.15) || dragState.v > 0.55;
    if (shouldClose) {
      closeDetailViaAnimation(dragState.y, dragState.v * 1000, false);
    } else {
      const from = dragState.y;
      cancelDetailAnim();
      detailAnimCancel = springPhysics(from, 0, {
        stiffness: 420, damping: 34,
        onUpdate: y => applyDetailDrag(y),
        onDone: () => { detailAnimCancel = null; detailEls.sheet.style.transform = ''; detailEls.sheet.style.opacity = ''; },
      });
    }
    detailDrag = null;
  };
  detailEls.top.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    if (e.button != null && e.button !== 0) return;
    startDrag(e.clientY, false);
    detailDrag = dragState;
    try { detailEls.top.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
    dragState.pid = e.pointerId;
  });
  detailEls.top.addEventListener('pointermove', e => {
    if (!dragState.active || dragState.touch) return;
    moveDrag(e.clientY);
    if (e.cancelable) e.preventDefault();
  });
  const topEnd = () => { if (dragState.active && !dragState.touch) endDrag(); };
  detailEls.top.addEventListener('pointerup', topEnd);
  detailEls.top.addEventListener('pointercancel', topEnd);

  /* Touch-Wischen auf dem Inhalt, wenn ganz nach oben gescrollt */
  let tStartX = 0, tStartY = 0, tTracking = false, tDecided = false;
  detailEls.scroll.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { tTracking = false; return; }
    if (e.target.closest('button, a, input')) { tTracking = false; return; }
    tStartX = e.touches[0].clientX; tStartY = e.touches[0].clientY;
    tTracking = true; tDecided = false; detailDrag = dragState;
  }, { passive: true });
  detailEls.scroll.addEventListener('touchmove', e => {
    if (!tTracking || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dy = t.clientY - tStartY, dx = t.clientX - tStartX;
    if (!tDecided) {
      if (Math.abs(dy) < 7 && Math.abs(dx) < 7) return;
      tDecided = true;
      if (dy > 0 && dy > Math.abs(dx) * 1.1 && detailEls.scroll.scrollTop <= 0) {
        startDrag(tStartY, true);
      } else { tTracking = false; return; }
    }
    if (dragState.active && dragState.touch) {
      if (e.cancelable) e.preventDefault();
      moveDrag(t.clientY);
    }
  }, { passive: false });
  const touchEnd = () => {
    tTracking = false; tDecided = false;
    if (dragState.active && dragState.touch) endDrag();
  };
  detailEls.scroll.addEventListener('touchend', touchEnd);
  detailEls.scroll.addEventListener('touchcancel', touchEnd);
}
