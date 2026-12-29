'use strict';
/* ==========================================================================
   Entdecken: Vollbild-Szenen mit Scroll-Snap, Scroll-Parallaxe und Effekt
   ========================================================================== */
let DISCOVER_ITEMS = [];
let discoverScenes = [];
let discoverActiveIndex = -1;
let activeDiscoverItem = null;
let discoverRaf = 0;
const discoverEls = {};

function buildDiscoverItems() {
  const pool = ITEMS.filter(it => effectKnown(it) && it.price != null);
  const picked = [], seenId = new Set(), seenKey = new Set();
  const keyOf = it => [it.maker || it.brand || '', it.name, it.category, it.shots == null ? '' : it.shots].join('|').toLowerCase();
  const value = it => (it.price || 0) * 0.9 + (it.shots || 0) * 0.22 + (it.category === 'Rakete' || it.category === 'Batterie' ? 6 : 0);
  const add = it => {
    if (!it || picked.length >= 18 || seenId.has(it.id) || seenKey.has(keyOf(it))) return false;
    seenId.add(it.id); seenKey.add(keyOf(it)); picked.push(it); return true;
  };
  for (const cat of CATEGORY_ORDER) {
    pool.filter(it => it.category === cat)
      .sort((a, b) => value(b) - value(a) || (a._idx || 0) - (b._idx || 0))
      .slice(0, 2)
      .forEach(add);
  }
  if (picked.length < 18) {
    pool.slice().sort((a, b) => value(b) - value(a) || (a._idx || 0) - (b._idx || 0)).forEach(it => { if (picked.length < 18) add(it); });
  }
  return picked.slice(0, 18);
}

function retailerOf(it) {
  return RETAILER_BY_ID.get(it.retailerId) || { color: '#e2ff4a', name: it.retailer || 'Händler' };
}
function retailerLabel(it) {
  return (it.retailer || 'Händler') + (it.regionShort ? ' · ' + it.regionShort : (it.scope ? ' · Netto.de' : ''));
}
function sceneCardHTML(it, idx) {
  const r = retailerOf(it);
  const flags = it.flags || [];
  const inList = isInList(it.id);
  const hint = compareHintFor(it);
  const nameCls = it.name.length > 30 ? ' is-xlong' : (it.name.length > 18 ? ' is-long' : '');
  const subBits = [];
  if (it.cardPrice != null) subBits.push(`<span class="card-deal">${esc(it.cardLabel || 'App/Card')} ${fmtEUR(it.cardPrice)}</span>`);
  if (hint) {
    if (hint.cls === 'cmp-save') {
      const g = GROUP_BY_ITEM.get(it.id);
      const best = g ? cheapestOfferOf(g) : null;
      if (best) subBits.push(`<span class="cmp-deal">Im Vergleich ab ${fmtEUR(best.price)}</span>`);
    } else if (hint.cls === 'cmp-best') subBits.push('<span class="cmp-deal">Günstigster im Vergleich</span>');
  }
  const priceTxt = it.price == null ? 'unbekannt' : fmtEUR(it.price);
  return `<section class="scene" data-scene="${idx}" data-id="${esc(it.id)}" aria-label="${esc(it.name)}">
    ${idx === 0 ? `<div class="swipe-hint" id="swipeHint" aria-hidden="true"><span>Wischen</span>${ICO.chevronUp}</div>` : ''}
    <div class="scene-card" data-scene-card>
      <div class="scene-top">
        <span class="scene-index">${String(idx + 1).padStart(2, '0')} / ${String(DISCOVER_ITEMS.length).padStart(2, '0')}</span>
        <span class="scene-pill is-accent" data-vt="tag">${esc(it.category)}</span>
        ${it.fclass ? `<span class="scene-pill ${it.fclass === 'F2' ? 'is-f2' : 'is-f1'}">${esc(it.fclass)} · ${it.fclass === 'F2' ? 'ab 18' : 'ab 12'}</span>` : ''}
        ${flags.includes('Neu') ? '<span class="scene-pill is-new">Neu</span>' : ''}
      </div>
      <h2 class="scene-title${nameCls}" data-vt="title">${esc(it.name)}</h2>
      <p class="scene-maker">${esc(it.maker && it.maker !== 'unbekannt' ? it.maker : (it.brand || 'Hersteller unbekannt'))}${it.shots != null ? ' · ' + fmtInt(it.shots) + ' Schuss' : ''}</p>
      <p class="scene-effect">${esc(effectKnown(it) ? it.effect : 'Effektbeschreibung unbekannt.')}</p>
      <div class="scene-bottom">
        <div class="scene-price-wrap">
          <span class="scene-price${it.price == null ? ' is-unknown' : ''}" data-vt="price">${priceTxt}</span>
          <span class="scene-price-sub">
            <span class="retailer-dot" style="--dot:${esc(r.color)}"></span>${esc(retailerLabel(it))}${subBits.length ? ' · ' + subBits.join(' · ') : ''}
          </span>
        </div>
        <div class="scene-actions">
          <button class="btn-save" type="button" data-bookmark="${esc(it.id)}" aria-pressed="${inList}" aria-label="${inList ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen'}: ${esc(it.name)}" title="${inList ? 'Von Merkliste entfernen' : 'Zur Merkliste hinzufügen'}">${inList ? ICO.bookmarkFill : ICO.bookmark}</button>
          <button class="btn-primary scene-details" type="button" data-open-detail="${esc(it.id)}" aria-label="Details zu ${esc(it.name)} öffnen">Details ${ICO.arrow}</button>
        </div>
      </div>
    </div>
  </section>`;
}
function endSceneHTML() {
  return `<section class="scene scene-end" data-scene="${DISCOVER_ITEMS.length}" aria-label="Alle Angebote">
    <p class="end-kicker">14 Händler · 51 Vergleiche</p>
    <p class="end-title" id="discoverEndCount">841</p>
    <p class="end-sub">Alle Angebote, Preise und Quellen findest du im Katalog.</p>
    <div class="end-actions">
      <button class="btn-primary" type="button" data-goto-tab="catalog">Katalog öffnen ${ICO.arrow}</button>
      <button class="btn-soft" type="button" data-open-info>Daten &amp; Sicherheit</button>
    </div>
  </section>`;
}

function pulseSceneVeil() {
  const v = $('#sceneVeil');
  if (!v || prefersReduced) return;
  v.style.transition = 'none';
  v.style.opacity = '0.68';
  void v.offsetWidth;
  requestAnimationFrame(() => {
    v.style.transition = 'opacity .6s ease-out';
    v.style.opacity = '0';
  });
}

function setDiscoverActive(idx) {
  if (idx === discoverActiveIndex) return;
  const prev = discoverActiveIndex;
  discoverActiveIndex = idx;
  if (prev >= 0 && discoverScenes[prev]) setVtNames(discoverScenes[prev].querySelector('.scene-card'), false);
  const scene = discoverScenes[idx];
  if (!scene) return;
  const card = scene.querySelector('.scene-card');
  if (idx < DISCOVER_ITEMS.length) {
    const item = DISCOVER_ITEMS[idx];
    activeDiscoverItem = item;
    if (fx) {
      fx.showItem(item);
      if (!fx.active) { fx.setReduced(prefersReduced); fx.setActive(true); }
    }
    if (prev >= 0) pulseSceneVeil();
    if (card) setVtNames(card, true);
    const priceEl = scene.querySelector('.scene-price');
    if (priceEl && item.price != null) {
      priceEl._cuVal = null;
      countUp(priceEl, item.price, { format: fmtPrice2, from: 0, restart: true, duration: 900 });
    }
  } else {
    activeDiscoverItem = null;
    if (fx && !fx.item && DISCOVER_ITEMS.length) fx.showItem(DISCOVER_ITEMS[DISCOVER_ITEMS.length - 1]);
    const endCount = scene.querySelector('#discoverEndCount');
    if (endCount) countUp(endCount, META.totalOffers, { format: fmtInt, restart: true, from: 0, duration: 950 });
  }
}

function syncDiscover() {
  const scroller = discoverEls.scroller;
  if (!scroller || currentTab !== 'discover') return;
  const vh = scroller.clientHeight || window.innerHeight;
  const st = scroller.scrollTop;
  const sr = scroller.getBoundingClientRect();
  let nearest = 0, nearestP = 0, best = Infinity;
  for (let i = 0; i < discoverScenes.length; i++) {
    const sc = discoverScenes[i];
    const r = sc.getBoundingClientRect();
    const center = (r.top - sr.top) + r.height / 2;
    const p = (center - vh / 2) / vh;
    if (Math.abs(p) < best) { best = Math.abs(p); nearest = i; nearestP = p; }
    if (Math.abs(p) < 1.35) {
      const card = sc.querySelector('.scene-card');
      if (card) {
        const ty = -p * 30;
        const scale = 1 - Math.min(0.13, Math.abs(p) * 0.07);
        const op = Math.max(0.3, 1 - Math.abs(p) * 0.48);
        card.style.transform = `translate3d(0,${ty.toFixed(2)}px,0) scale(${scale.toFixed(4)})`;
        card.style.opacity = op.toFixed(3);
      }
    }
  }
  const hint = $('#swipeHint');
  if (hint) hint.classList.toggle('is-hidden', st > 24);
  if (nearest !== discoverActiveIndex) setDiscoverActive(nearest);
  if (fx) fx.setEnergy(1 - Math.min(0.5, Math.abs(nearestP) * 0.62));
}

function onDiscoverScroll() {
  if (discoverRaf) return;
  discoverRaf = requestAnimationFrame(() => { discoverRaf = 0; syncDiscover(); });
}

function discoverToggleBookmark(btn) {
  const id = btn.dataset.bookmark;
  if (!id) return;
  toggleListItem(id);
}

function initDiscover() {
  const feed = $('#discoverFeed');
  const scroller = $('#screen-discover');
  if (!feed || !scroller) return;
  discoverEls.feed = feed;
  discoverEls.scroller = scroller;
  DISCOVER_ITEMS = buildDiscoverItems();
  feed.innerHTML = DISCOVER_ITEMS.map(sceneCardHTML).join('') + endSceneHTML();
  discoverScenes = $$('.scene', feed);
  scroller.addEventListener('scroll', onDiscoverScroll, { passive: true });
  feed.addEventListener('click', e => {
    const bm = e.target.closest('[data-bookmark]');
    if (bm) { e.preventDefault(); e.stopPropagation(); discoverToggleBookmark(bm); return; }
    const card = e.target.closest('.scene-card');
    if (!card) return;
    const od = e.target.closest('[data-open-detail]');
    if (od) { e.preventDefault(); openDetail(od.dataset.openDetail, card); return; }
    if (e.target.closest('button, a')) return;
    const scene = card.closest('.scene');
    if (!scene) return;
    openDetail(scene.dataset.id, card);
  });
  feed.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-open-detail]')) {
      e.preventDefault();
      const b = e.target.closest('[data-open-detail]');
      openDetail(b.dataset.openDetail, b.closest('.scene-card'));
    }
  });
  window.addEventListener('resize', () => { if (discoverRaf) return; discoverRaf = requestAnimationFrame(() => { discoverRaf = 0; syncDiscover(); }); }, { passive: true });
  syncDiscover();
  setDiscoverActive(0);
  // Zweiter Durchlauf nach Layout/Fonts
  requestAnimationFrame(() => { if (fx && DISCOVER_ITEMS[0]) fx.showItem(DISCOVER_ITEMS[0]); syncDiscover(); });
}
