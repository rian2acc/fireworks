'use strict';
/* ==========================================================================
   Live-Bühne, Preisradar und Vollbild-Show
   ========================================================================== */
let stagePreview = null;
let stageItem = null;
let currentStageId = null;
const stageEls = {
  stage: null, canvas: null, label: null, prev: null, next: null, pause: null, meta: null, name: null,
  cls: null, effect: null, shots: null, nem: null, duration: null, price: null, priceSub: null,
  add: null, detail: null, show: null, pos: null,
};

/* ---------- Bühne ---------- */
function stageIsActive() {
  if (!stagePreview) return false;
  if (state.view === 'poster') return false;
  if (cinemaState.open) return false;
  if (document.querySelector('.overlay:not([hidden])')) return false;
  return !!(stageEls.stage && stageEls.stage.getClientRects().length);
}
function syncStageActivity() {
  if (!stagePreview) return;
  const active = stageIsActive();
  if (active) {
    if (stagePreview.reduced !== prefersReduced) stagePreview.setReduced(prefersReduced);
    stagePreview.setActive(true);
  } else {
    stagePreview.setActive(false);
  }
  updateStageControls();
}
function markStageRow() {
  $$('#productList .row').forEach(r => r.classList.toggle('is-active', r.dataset.rowId === currentStageId));
}
function updateStagePosition() {
  if (!stageEls.pos || typeof state === 'undefined') return;
  const total = state.filtered.length;
  const idx = state.filtered.findIndex(it => it.id === currentStageId);
  stageEls.pos.textContent = total === 0 ? 'Kein Treffer' : (idx >= 0 ? `${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}` : `– / ${total}`);
  if (stageEls.show) stageEls.show.disabled = total === 0;
}
function syncStageBookmark() {
  if (!stageEls.add || !stageItem) return;
  const on = isInList(stageItem.id);
  stageEls.add.setAttribute('aria-pressed', String(on));
  stageEls.add.setAttribute('aria-label', `${on ? 'Aus der Merkliste entfernen' : 'Zur Merkliste hinzufügen'}: ${stageItem.name}`);
  stageEls.add.innerHTML = (on ? ICON.bookmarkFill : ICON.bookmark) + `<span id="stageAddText">${on ? 'Gemerkt' : 'Merken'}</span>`;
}
function updateStageControls() {
  if (!stagePreview) return;
  const reduced = prefersReduced || stagePreview.reduced;
  const paused = !!stagePreview.paused;
  if (stageEls.pause) {
    stageEls.pause.hidden = reduced;
    stageEls.pause.setAttribute('aria-pressed', String(paused));
    const label = paused ? 'Vorschau abspielen' : 'Vorschau pausieren';
    stageEls.pause.setAttribute('aria-label', label);
    stageEls.pause.title = label;
    stageEls.pause.innerHTML = (paused ? ICON.play : ICON.pause) + `<span id="stagePauseText">${paused ? 'Weiter' : 'Pause'}</span>`;
  }
  if (stageEls.label) {
    stageEls.label.innerHTML = '<i class="live-dot" aria-hidden="true"></i>' + (reduced ? 'Bühne · Statische Vorschau' : (paused ? 'Bühne · Pausiert' : 'Bühne · Live-Vorschau'));
  }
  updateStagePosition();
  syncStageBookmark();
}
function renderStageInfo(it) {
  const r = RETAILER_BY_ID.get(it.retailerId) || { color: '#f4c95d' };
  const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : 'Hersteller unbekannt';
  const scope = scopeLabelOf(it);
  const unknown = !effectKnown(it);
  const region = it.regionShort ? ' · ' + it.regionShort : (it.scope ? ' · Netto.de' : '');
  stageEls.meta.textContent = [maker, it.category].join(' · ') + (scope ? ' · ' + scope : '');
  stageEls.name.textContent = it.name;
  stageEls.cls.textContent = it.fclass === 'F2' ? 'F2 · ab 18' : (it.fclass === 'F1' ? 'F1 · ab 12' : 'Klasse unbekannt');
  stageEls.cls.className = 'tag' + (it.fclass === 'F2' ? ' is-f2' : (it.fclass === 'F1' ? ' is-f1' : ''));
  stageEls.effect.textContent = unknown ? 'Effektbeschreibung unbekannt – in den erfassten Quellen nicht angegeben.' : it.effect;
  stageEls.effect.classList.toggle('is-unknown', unknown);
  stageEls.shots.textContent = it.shots != null ? fmtInt(it.shots) : '–';
  stageEls.nem.textContent = it.nem != null ? fmtNem(it.nem) : '–';
  stageEls.duration.textContent = it.durationSec != null ? fmtDuration(it.durationSec) : '–';
  stageEls.price.textContent = it.price != null ? fmtEUR(it.price) : 'Preis unbekannt';
  stageEls.price.classList.toggle('is-unknown', it.price == null);
  let sub = esc(it.retailer + region);
  if (it.price != null) {
    if (it.cardPrice != null) sub += ` · <span class="price-card">${esc(it.cardLabel || 'App/Card')}: ${fmtEUR(it.cardPrice)}</span>`;
    if (pricePerShotEligible(it)) sub += ` · ca. ${fmtEUR(it.price / it.shots)} pro Schuss`;
    const hint = compareHintFor(it);
    if (hint) sub += ` · <span class="${hint.cls}">${esc(hint.text)}</span>`;
  } else {
    sub += ' · Im Prospekt ohne Preisangabe';
  }
  stageEls.priceSub.innerHTML = sub;
  stageEls.priceSub.style.setProperty('--dot', r.color);
  stageEls.canvas.setAttribute('aria-label', `Effektvorschau für ${it.name} (${it.category})`);
}
function pickStageItem(id, force) {
  const it = ITEM_BY_ID.get(id);
  if (!it) return;
  if (!force && id === currentStageId) { markStageRow(); return; }
  currentStageId = id;
  stageItem = it;
  renderStageInfo(it);
  markStageRow();
  if (stagePreview) {
    stagePreview.setItem(it);
    if (stageIsActive()) stagePreview.setActive(true);
  }
  updateStageControls();
}
function stepStage(delta) {
  if (typeof state === 'undefined' || !state.filtered.length) return;
  let idx = state.filtered.findIndex(it => it.id === currentStageId);
  idx = idx < 0 ? 0 : (idx + delta + state.filtered.length) % state.filtered.length;
  pickStageItem(state.filtered[idx].id, true);
}
function toggleStagePause() {
  if (!stagePreview || stagePreview.reduced) return;
  stagePreview.setPaused(!stagePreview.paused);
  updateStageControls();
}
function syncStageWithFiltered() {
  if (!stagePreview) return;
  if (!state.filtered.length) { updateStagePosition(); updateStageControls(); return; }
  if (!currentStageId || !state.filtered.some(it => it.id === currentStageId)) {
    pickStageItem(state.filtered[0].id, true);
  } else {
    markStageRow();
    updateStagePosition();
    updateStageControls();
  }
}

/* ---------- Preisradar ---------- */
function renderRadar() {
  const wrap = $('#priceRadar');
  if (!wrap) return;
  const top = GROUPS.slice().sort((a, b) => b.saving - a.saving || b.retailerCount - a.retailerCount || a.name.localeCompare(b.name, 'de')).slice(0, 3);
  wrap.innerHTML = top.map((g, gi) => {
    const offers = g.offers.slice().sort((a, b) => (a.price == null ? 1e9 : a.price) - (b.price == null ? 1e9 : b.price));
    const prices = offers.map(o => o.price).filter(p => p != null);
    const hi = Math.max.apply(null, prices.concat([1]));
    const lo = Math.min.apply(null, prices.concat([hi]));
    let rows = '';
    for (const o of offers) {
      const r = RETAILER_BY_ID.get(o.retailerId) || { color: '#b98a22' };
      const pct = o.price != null ? Math.max(18, Math.round(o.price / hi * 100)) : 0;
      const region = o.regionShort ? `<small>${esc(o.regionShort)}</small>` : (o.scope ? '<small>Netto.de</small>' : '');
      const shortName = o.retailer.replace(' Marken-Discount', '').replace(' Baumarkt', '');
      const cheapest = o.price != null && Math.abs(o.price - lo) < 0.004;
      rows += `<button class="radar-offer${cheapest ? ' is-cheapest' : ''}" type="button" data-radar-detail="${esc(o.id)}" aria-label="${esc(o.name)} bei ${esc(o.retailer)} – Details öffnen">
        <span class="radar-retailer"><i class="retailer-dot" style="--dot:${esc(r.color)}"></i>${esc(shortName)}${region}</span>
        <span class="radar-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
        <span class="radar-price">${o.price != null ? fmtEUR(o.price) : 'unbekannt'}</span>
      </button>`;
    }
    const rep = offers[0] || {};
    const category = g.category || rep.category || '';
    const maker = g.maker && g.maker !== 'unbekannt' ? g.maker : 'Hersteller unbekannt';
    const cls = g.fclass || rep.fclass || '';
    return `<article class="radar-card">
      <div class="radar-top"><span>${String(gi + 1).padStart(2, '0')} · ${esc(category)}</span><span>${g.retailerCount} ${plural(g.retailerCount, 'Händler', 'Händler')}</span></div>
      <h3>${esc(g.name)}</h3>
      <p class="radar-maker">${esc(maker)}${g.shots != null ? ' · ' + fmtInt(g.shots) + ' Schuss' : ''}${cls ? ' · ' + esc(cls) : ''}</p>
      <div class="radar-offers">${rows}</div>
      <div class="radar-bottom">
        <div class="radar-save"><span>Ersparnis</span><strong>${g.saving > 0.004 ? fmtEuroSave(g.saving) : 'preisgleich'}</strong></div>
        <button class="radar-link" type="button" data-radar-compare>Vergleich öffnen ${ICON.arrow}</button>
      </div>
    </article>`;
  }).join('');
}
function fmtEuroSave(v) { return 'bis ' + fmtEUR(v); }
function bindRadarEvents() {
  const wrap = $('#priceRadar');
  if (!wrap) return;
  wrap.addEventListener('click', e => {
    const od = e.target.closest('[data-radar-detail]');
    if (od) { openDetail(od.dataset.radarDetail); return; }
    if (e.target.closest('[data-radar-compare]')) openCompare();
  });
}

/* ---------- Vollbild-Show ---------- */
const CINEMA_MS = 6500;
const CINEMA_MAX = 12;
const cinemaState = { open: false, items: [], idx: 0, paused: false, elapsed: 0, lastTs: 0, raf: 0 };
let cinemaPreview = null;
let cinemaReturnFocus = null;
const cinemaEls = {
  overlay: $('#cinema'), canvas: $('#cinemaCanvas'), close: $('#cinemaClose'), prev: $('#cinemaPrev'), next: $('#cinemaNext'),
  pause: $('#cinemaPause'), name: $('#cinemaName'), meta: $('#cinemaMeta'), hint: $('#cinemaHint'), counter: $('#cinemaCounter'), bar: $('#cinemaBar'),
};
function cinemaTicker(now) {
  if (!cinemaState.open || prefersReduced) { cinemaState.raf = 0; return; }
  if (!cinemaState.paused) {
    if (!cinemaState.lastTs) cinemaState.lastTs = now;
    const dt = Math.min(100, Math.max(0, now - cinemaState.lastTs));
    cinemaState.lastTs = now;
    cinemaState.elapsed += dt;
    const p = clamp(cinemaState.elapsed / CINEMA_MS, 0, 1);
    if (cinemaEls.bar) cinemaEls.bar.style.width = (p * 100).toFixed(1) + '%';
    if (p >= 1) cinemaLoad(cinemaState.idx + 1 >= cinemaState.items.length ? 0 : cinemaState.idx + 1);
  } else {
    cinemaState.lastTs = now;
  }
  cinemaState.raf = requestAnimationFrame(cinemaTicker);
}
function startCinemaTicker() {
  if (!cinemaState.open || prefersReduced || cinemaState.raf) return;
  cinemaState.lastTs = 0;
  cinemaState.raf = requestAnimationFrame(cinemaTicker);
}
function stopCinemaTicker() {
  if (cinemaState.raf) cancelAnimationFrame(cinemaState.raf);
  cinemaState.raf = 0;
}
function updateCinemaUI() {
  const reduced = prefersReduced;
  if (!cinemaEls.overlay) return;
  cinemaEls.overlay.classList.toggle('is-reduced', reduced);
  cinemaEls.overlay.classList.toggle('is-paused', cinemaState.paused && !reduced);
  if (cinemaEls.pause) {
    cinemaEls.pause.textContent = cinemaState.paused ? 'Weiter' : 'Pause';
    cinemaEls.pause.setAttribute('aria-pressed', String(cinemaState.paused));
    cinemaEls.pause.setAttribute('aria-label', cinemaState.paused ? 'Show fortsetzen' : 'Show pausieren');
  }
  if (cinemaEls.hint) cinemaEls.hint.textContent = reduced ? 'Bewegung reduziert: statische Vorschau, weiter mit den Pfeilen.' : '';
  if (reduced && cinemaEls.bar) cinemaEls.bar.style.width = '0%';
}
function cinemaLoad(index) {
  const arr = cinemaState.items;
  if (!arr.length) return;
  cinemaState.idx = ((index % arr.length) + arr.length) % arr.length;
  const it = arr[cinemaState.idx];
  if (cinemaEls.name) cinemaEls.name.textContent = it.name;
  if (cinemaEls.meta) {
    const maker = it.maker && it.maker !== 'unbekannt' ? it.maker : 'Hersteller unbekannt';
    const parts = [maker, it.category];
    if (it.shots != null) parts.push(fmtInt(it.shots) + ' Schuss');
    parts.push(it.price != null ? fmtEUR(it.price) + ' · ' + it.retailer : 'Preis unbekannt · ' + it.retailer);
    cinemaEls.meta.textContent = parts.join(' · ');
  }
  if (cinemaEls.counter) cinemaEls.counter.textContent = `${String(cinemaState.idx + 1).padStart(2, '0')} / ${String(arr.length).padStart(2, '0')}`;
  if (cinemaPreview) {
    cinemaPreview.setItem(it);
    if (!prefersReduced) cinemaPreview.setPaused(cinemaState.paused);
  }
  cinemaState.elapsed = 0;
  cinemaState.lastTs = 0;
  if (cinemaEls.bar && !prefersReduced) cinemaEls.bar.style.width = '0%';
  updateCinemaUI();
}
function openCinema(itemsOverride) {
  const source = Array.isArray(itemsOverride) && itemsOverride.length ? itemsOverride : state.filtered;
  if (!source.length) { showToast('Keine Artikel für eine Show vorhanden'); return; }
  if (typeof closeDetail === 'function') closeDetail();
  if (typeof closeList === 'function') closeList();
  if (typeof closeCompare === 'function') closeCompare();
  cinemaReturnFocus = document.activeElement;
  cinemaState.items = source.slice(0, CINEMA_MAX);
  cinemaState.idx = 0;
  cinemaState.paused = false;
  cinemaState.elapsed = 0;
  cinemaState.lastTs = 0;
  cinemaState.open = true;
  showOverlay(cinemaEls.overlay);
  if (!cinemaPreview) {
    const canvas = $('#cinemaCanvas');
    if (canvas) cinemaPreview = new PreviewStage(canvas);
  }
  if (cinemaPreview) {
    cinemaPreview.setReduced(prefersReduced);
    cinemaPreview.paused = false;
    cinemaLoad(0);
    cinemaPreview.setActive(true);
  }
  syncStageActivity();
  startCinemaTicker();
  updateCinemaUI();
  setTimeout(() => { if (cinemaState.open && cinemaEls.close) cinemaEls.close.focus(); }, 40);
}
function closeCinema() {
  if (!cinemaState.open) return;
  cinemaState.open = false;
  stopCinemaTicker();
  if (cinemaPreview) cinemaPreview.setActive(false);
  hideOverlay(cinemaEls.overlay);
  syncStageActivity();
  const back = cinemaReturnFocus;
  cinemaReturnFocus = null;
  if (back && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
}
function stepCinema(delta) {
  if (!cinemaState.items.length) return;
  cinemaState.paused = false;
  if (cinemaPreview && !prefersReduced) cinemaPreview.setPaused(false);
  cinemaLoad(cinemaState.idx + delta);
  cinemaState.lastTs = 0;
  startCinemaTicker();
  updateCinemaUI();
}
function toggleCinemaPause() {
  if (prefersReduced) return;
  cinemaState.paused = !cinemaState.paused;
  if (cinemaPreview) cinemaPreview.setPaused(cinemaState.paused);
  cinemaState.lastTs = 0;
  updateCinemaUI();
}
function onCinemaMotionChange() {
  if (!cinemaState.open) return;
  const reduced = prefersReduced;
  if (cinemaPreview) cinemaPreview.setReduced(reduced);
  if (reduced) {
    stopCinemaTicker();
    if (cinemaPreview) cinemaPreview.setPaused(true);
  } else {
    if (cinemaPreview) cinemaPreview.setPaused(cinemaState.paused);
    startCinemaTicker();
  }
  updateCinemaUI();
}

/* ---------- Initialisierung ---------- */
function initShowcase() {
  stageEls.stage = $('#stage');
  stageEls.canvas = $('#stageCanvas');
  stageEls.label = $('#stageLabel');
  stageEls.prev = $('#stagePrev');
  stageEls.next = $('#stageNext');
  stageEls.pause = $('#stagePause');
  stageEls.meta = $('#stageMeta');
  stageEls.name = $('#stageName');
  stageEls.cls = $('#stageClass');
  stageEls.effect = $('#stageEffect');
  stageEls.shots = $('#stageShots');
  stageEls.nem = $('#stageNem');
  stageEls.duration = $('#stageDuration');
  stageEls.price = $('#stagePrice');
  stageEls.priceSub = $('#stagePriceSub');
  stageEls.add = $('#stageAdd');
  stageEls.detail = $('#stageDetail');
  stageEls.show = $('#stageShow');
  stageEls.pos = $('#stagePosition');
  if (!stageEls.stage || !stageEls.canvas) return;
  stagePreview = new PreviewStage(stageEls.canvas);
  stagePreview.setReduced(prefersReduced);
  stageEls.prev.addEventListener('click', () => stepStage(-1));
  stageEls.next.addEventListener('click', () => stepStage(1));
  stageEls.pause.addEventListener('click', toggleStagePause);
  stageEls.add.addEventListener('click', () => { if (stageItem) toggleListItem(stageItem.id); });
  stageEls.detail.addEventListener('click', () => { if (stageItem) openDetail(stageItem.id); });
  stageEls.show.addEventListener('click', () => openCinema());
  renderRadar();
  bindRadarEvents();
  syncStageWithFiltered();
  syncStageActivity();
  updateStageControls();
}
function initCinema() {
  if (!cinemaEls.overlay) return;
  cinemaEls.close.addEventListener('click', closeCinema);
  cinemaEls.overlay.addEventListener('click', e => { if (e.target === cinemaEls.overlay) closeCinema(); });
  cinemaEls.prev.addEventListener('click', () => stepCinema(-1));
  cinemaEls.next.addEventListener('click', () => stepCinema(1));
  cinemaEls.pause.addEventListener('click', toggleCinemaPause);
}
