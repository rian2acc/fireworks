'use strict';
/* ==========================================================================
   Daten, Helfer, Farbwelten, eigene SVG-Illustrationen
   ========================================================================== */
const DATA = JSON.parse(document.getElementById('catalog-data').textContent);
const META = DATA.meta;
const ITEMS = DATA.items;
const ITEM_BY_ID = new Map(ITEMS.map(it => [it.id, it]));
const RETAILER_BY_ID = new Map(META.retailers.map(r => [r.id, r]));
const RETAILER_STATS_BY_ID = new Map(META.retailerStats.map(r => [r.id, r]));
const CATEGORY_ORDER = ['Batterie', 'Rakete', 'Böller', 'Fontäne', 'Sortiment', 'Jugendfeuerwerk', 'Single Shot', 'Römische Lichter', 'Bodenfeuerwerk'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hashStr = s => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function mulberry32(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const EUR_FMT = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const NUM0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const NUM1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NUM2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtEUR = v => (v == null || !isFinite(v)) ? 'unbekannt' : EUR_FMT.format(v);
const fmtInt = n => n == null ? 'unbekannt' : NUM0.format(n);
const fmtNem = n => n == null ? 'unbekannt' : (Math.abs(n - Math.round(n)) < 0.05 ? NUM0.format(n) : NUM1.format(n)) + ' g';
function fmtDuration(sec) {
  if (sec == null) return 'unbekannt';
  if (sec < 60) return sec + ' s';
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + String(s).padStart(2, '0') + ' min';
}
function fmtDate(s) {
  if (!s) return 'unbekannt';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : s;
}
const plural = (n, one, many) => n === 1 ? one : many;
const effectKnown = it => it.effect && it.effect !== 'unbekannt';

/* Suchindex: Umlaute sowohl einfach (ö→o) als auch ausgeschrieben (ö→oe) abbilden */
const foldSimple = s => String(s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const foldTrans = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
function prepareSearch() {
  for (const it of ITEMS) {
    const base = [it.name, it.brand, it.maker, it.retailer, it.regionShort || '', it.scope || '', it.category, it.subtype, it.fclass, it.effect, (it.flags || []).join(' '), it.id, it.articleNo || ''].join(' ');
    it._s1 = foldSimple(base);
    it._s2 = foldTrans(base);
    it._priceStr = it.price != null ? [String(it.price), fmtEUR(it.price), fmtEUR(it.price).replace(/\s/g, '')].join(' ') : '';
  }
}

/* Vergleichsgruppen */
const GROUPS = META.comparison.map(g => Object.assign({}, g, { offers: g.itemIds.map(id => ITEM_BY_ID.get(id)).filter(Boolean) }));
const GROUP_BY_ITEM = new Map();
for (const g of GROUPS) for (const o of g.offers) GROUP_BY_ITEM.set(o.id, g);
function cheapestOfferOf(group) {
  if (!group) return null;
  let best = null;
  for (const o of group.offers) if (o.price != null && (!best || o.price < best.price)) best = o;
  return best;
}
function compareHintFor(it) {
  const g = GROUP_BY_ITEM.get(it.id);
  if (!g || g.saving <= 0 || it.price == null) return null;
  const best = cheapestOfferOf(g);
  if (!best) return null;
  if (it.price > best.price + 0.004) {
    return { cls: 'cmp-save', text: `Im Vergleich ab ${fmtEUR(best.price)} bei ${best.retailer}${best.regionShort ? ' (' + best.regionShort + ')' : ''}` };
  }
  return { cls: 'cmp-best', text: `Günstigster Preis im Vergleich (${g.retailerCount} Händler)` };
}

/* ---------- Farbwelten ---------- */
const PALETTES = {
  gold: ['#F6C667', '#FFE3A3', '#FF9D5C', '#FFF7E6'],
  amber: ['#FBBF24', '#FDE68A', '#FB923C', '#FFFBEB'],
  coral: ['#FF8A6B', '#F6C667', '#FB7185', '#FFE4D6'],
  rose: ['#FB7185', '#FDA4AF', '#F9A8D4', '#FFE4E6'],
  magenta: ['#F0ABFC', '#E879F9', '#C084FC', '#FDE68A'],
  amethyst: ['#A78BFA', '#C4B5FD', '#F0ABFC', '#E0E7FF'],
  ice: ['#7DD3FC', '#A5B4FC', '#E0F2FE', '#C4B5FD'],
  emerald: ['#4ADE80', '#86EFAC', '#7DD3FC', '#FDE68A'],
  silver: ['#E2E8F0', '#CBD5E1', '#F8FAFC', '#FDE68A'],
};
const CAT_PALETTES = {
  'Batterie': ['gold', 'amber', 'amethyst', 'rose'],
  'Rakete': ['ice', 'amethyst', 'gold', 'rose'],
  'Böller': ['coral', 'gold', 'rose', 'amber'],
  'Fontäne': ['gold', 'ice', 'emerald', 'silver'],
  'Sortiment': ['gold', 'rose', 'ice', 'magenta'],
  'Jugendfeuerwerk': ['gold', 'emerald', 'ice', 'amber'],
  'Single Shot': ['amber', 'gold', 'rose', 'ice'],
  'Römische Lichter': ['magenta', 'ice', 'gold', 'rose'],
  'Bodenfeuerwerk': ['emerald', 'gold', 'ice', 'amber'],
};
function paletteFor(item) {
  const names = CAT_PALETTES[item.category] || ['gold', 'ice'];
  return PALETTES[names[hashStr(item.id || item.name || 'x') % names.length]];
}
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 255, 255];
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

/* ==========================================================================
   Eigene, stilisierte SVG-Illustrationen (keine Produktfotos)
   ========================================================================== */
let svgSeq = 0;

function ilBurst(cx, cy, r, colors, rnd, opts = {}) {
  let s = '';
  const rings = opts.rings == null ? 2 : opts.rings;
  for (let ring = 0; ring < rings; ring++) {
    const n = Math.max(5, Math.round((opts.n || 18) * (ring ? 0.62 : 1)));
    const rr = r * (ring ? 0.52 : 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.24 + (rnd() - 0.5) * 0.16;
      const rad = rr * (0.86 + rnd() * 0.22);
      const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad * 0.92;
      const col = colors[(i + ring) % colors.length];
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.1 + rnd() * 1.7).toFixed(1)}" fill="${col}" opacity="${(0.62 + rnd() * 0.38).toFixed(2)}"/>`;
      if (ring === 0) {
        s += `<line x1="${(cx + Math.cos(a) * rad * 0.16).toFixed(1)}" y1="${(cy + Math.sin(a) * rad * 0.16 * 0.92).toFixed(1)}" x2="${(cx + Math.cos(a) * rad * 0.8).toFixed(1)}" y2="${(cy + Math.sin(a) * rad * 0.8 * 0.92).toFixed(1)}" stroke="${col}" stroke-width="1" opacity=".26" stroke-linecap="round"/>`;
      }
    }
  }
  s += `<circle cx="${cx}" cy="${cy}" r="${(r * 0.17).toFixed(1)}" fill="#fff" opacity=".24"/>`;
  return s;
}

function ilSkyline(rnd, accent) {
  let s = '';
  let x = -6;
  while (x < 404) {
    const w = 16 + rnd() * 22, h = 10 + rnd() * 44, y = 204 - h;
    s += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(h + 2).toFixed(1)}" fill="#050a15"/>`;
    if (rnd() < 0.3) s += `<rect x="${(x + w * 0.42).toFixed(1)}" y="${(y - 8 - rnd() * 8).toFixed(1)}" width="2" height="10" fill="#050a15"/>`;
    if (rnd() < 0.22) s += `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${(x + w / 2).toFixed(1)},${(y - 10).toFixed(1)} ${(x + w).toFixed(1)},${y.toFixed(1)}" fill="#050a15"/>`;
    const cols = Math.floor(w / 10);
    for (let c = 0; c < cols; c++) for (let r = 0; r < 2; r++) {
      if (rnd() < 0.42) s += `<rect x="${(x + 4 + c * 9).toFixed(1)}" y="${(y + 6 + r * 10).toFixed(1)}" width="3" height="4.5" fill="${accent}" opacity=".34"/>`;
    }
    x += w + rnd() * 4;
  }
  s += `<rect x="0" y="203" width="400" height="40" fill="#03060e"/><rect x="0" y="203" width="400" height="1.2" fill="${accent}" opacity=".18"/>`;
  return s;
}

function illustrationSVG(item) {
  const rnd = mulberry32(hashStr(item.id + '|' + item.name));
  const pal = paletteFor(item);
  const c0 = pal[0], c1 = pal[1], c2 = pal[2], c3 = pal[3];
  const uid = 'il' + (svgSeq++).toString(36);
  const cat = item.category;

  /* Sterne */
  let stars = '';
  for (let i = 0; i < 20; i++) {
    const x = rnd() * 400, y = rnd() * 150, r = 0.4 + rnd() * 1.2;
    stars += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${rnd() < 0.2 ? c1 : '#fff'}" opacity="${(0.2 + rnd() * 0.6).toFixed(2)}"/>`;
  }

  /* Hintergrund-Bursts & Motiv */
  let back = '', front = '';
  const burstCols = [c0, c1, c2, '#ffffff'];

  if (cat === 'Batterie') {
    back += ilBurst(278, 72, 50, burstCols, rnd, { n: 20, rings: 2 });
    back += ilBurst(112, 86, 34, [c1, c2, c0, '#fff'], rnd, { n: 14, rings: 2 });
    back += ilBurst(345, 116, 20, [c2, c1, '#fff'], rnd, { n: 10, rings: 1 });
    // Leuchtspuren aus dem Batteriekasten
    back += `<path d="M96 176 C 132 118, 196 82, 268 74" fill="none" stroke="url(#${uid}trail)" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>`;
    back += `<path d="M84 176 C 84 140, 96 108, 110 88" fill="none" stroke="url(#${uid}trail)" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
    back += `<path d="M108 176 C 178 142, 268 122, 342 116" fill="none" stroke="url(#${uid}trail)" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>`;
    // Batteriekasten
    front += `<g transform="rotate(-4 92 192)">`;
    front += `<ellipse cx="92" cy="216" rx="66" ry="7" fill="#000" opacity=".45"/>`;
    front += `<rect x="36" y="164" width="112" height="46" rx="7" fill="#101a30" stroke="${c0}" stroke-opacity=".5" stroke-width="1.2"/>`;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) {
      const cx = 47 + i * 15, cy = 173 + r * 13;
      front += `<circle cx="${cx}" cy="${cy}" r="4.6" fill="#0a1120" stroke="${r === 0 ? c0 : c1}" stroke-opacity="${r === 0 ? 0.9 : 0.45}" stroke-width="1.1"/>`;
    }
    front += `<rect x="36" y="196" width="112" height="5" fill="${c0}" opacity=".55"/><rect x="78" y="199" width="28" height="16" rx="2" fill="${c2}" opacity=".22"/>`;
    front += `</g>`;
  } else if (cat === 'Rakete') {
    back += ilBurst(292, 62, 52, [c0, c1, c2, '#fff'], rnd, { n: 20, rings: 2 });
    back += ilBurst(92, 92, 26, [c2, c1, c0, '#fff'], rnd, { n: 12, rings: 1 });
    // Flugbahn & Rauch
    back += `<path d="M126 222 C 142 200, 146 178, 162 160 C 178 142, 200 128, 218 116" fill="none" stroke="url(#${uid}trail)" stroke-width="4" stroke-linecap="round" opacity=".65"/>`;
    for (let i = 0; i < 7; i++) { const t = i / 6; back += `<circle cx="${(128 + t * 86).toFixed(1)}" cy="${(218 - t * 100).toFixed(1)}" r="${(2 + rnd() * 3).toFixed(1)}" fill="${c1}" opacity="${(0.35 - t * 0.04).toFixed(2)}"/>`; }
    // Rakete (schräg nach oben rechts)
    front += `<g>`;
    front += `<line x1="156" y1="176" x2="128" y2="216" stroke="#c8b28c" stroke-width="3.4" stroke-linecap="round"/>`;
    front += `<path d="M160 164 L204 120 L218 132 L174 176 Z" fill="#f3eee2"/>`;
    front += `<path d="M204 120 L228 104 L219 134 Z" fill="${c0}"/>`;
    front += `<path d="M172 152 L186 166 L196 156 L182 142 Z" fill="${c2}" opacity=".85"/>`;
    front += `<path d="M158 162 L142 152 L150 172 Z" fill="${c0}"/>`;
    front += `<path d="M176 178 L188 190 L196 176 L184 166 Z" fill="${c1}" opacity=".9"/>`;
    front += `<circle cx="211" cy="122" r="22" fill="${c0}" opacity=".14"/><circle cx="211" cy="122" r="10" fill="${c0}" opacity=".3"/>`;
    front += `</g>`;
  } else if (cat === 'Böller') {
    back += `<circle cx="246" cy="120" r="44" fill="none" stroke="${c0}" stroke-width="1.6" opacity=".34"/>`;
    back += `<circle cx="246" cy="120" r="66" fill="none" stroke="${c0}" stroke-width="1.2" opacity=".22" stroke-dasharray="3 6"/>`;
    back += `<circle cx="246" cy="120" r="90" fill="none" stroke="${c1}" stroke-width="1" opacity=".13" stroke-dasharray="2 8"/>`;
    back += ilBurst(246, 120, 34, [c0, c1, c2, '#fff'], rnd, { n: 16, rings: 2 });
    // Konfetti oben links
    for (let i = 0; i < 16; i++) { const x = 40 + rnd() * 130, y = 34 + rnd() * 70; back += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(3 + rnd() * 4).toFixed(1)}" height="${(2 + rnd() * 3).toFixed(1)}" rx="1" fill="${[c0, c1, c2, '#fff'][i % 4]}" opacity="${(0.45 + rnd() * 0.45).toFixed(2)}" transform="rotate(${(rnd() * 120 - 60).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }
    // Böller
    front += `<g transform="rotate(-18 196 164)">`;
    front += `<ellipse cx="196" cy="206" rx="76" ry="7" fill="#000" opacity=".4"/>`;
    front += `<rect x="132" y="140" width="128" height="52" rx="12" fill="url(#${uid}red)"/>`;
    front += `<rect x="124" y="140" width="16" height="52" rx="5" fill="${c1}"/><rect x="252" y="140" width="16" height="52" rx="5" fill="${c1}"/>`;
    front += `<rect x="164" y="140" width="8" height="52" fill="${c0}"/><rect x="220" y="140" width="8" height="52" fill="${c0}"/>`;
    front += `<rect x="178" y="152" width="36" height="28" rx="4" fill="#fff" opacity=".1"/>`;
    front += `<path d="M196 155 L205 166 L196 177 L187 166 Z" fill="${c1}" opacity=".9"/>`;
    front += `<path d="M254 140 C 264 128, 272 138, 278 126" fill="none" stroke="${c1}" stroke-width="2.6" stroke-linecap="round"/>`;
    front += `</g>`;
    // Zündfunke
    front += `<g transform="translate(281 124)">${ilBurst(0, 0, 16, [c1, c0, '#fff'], rnd, { n: 11, rings: 2 })}</g>`;
  } else if (cat === 'Fontäne') {
    back += ilBurst(200, 66, 20, [c1, c0, '#fff'], rnd, { n: 10, rings: 1 });
    // Fontänenbögen
    for (let i = 0; i < 11; i++) {
      const spread = (i - 5) / 5;
      const topX = 200 + spread * 118 + (rnd() - 0.5) * 14, topY = 54 + Math.abs(spread) * 44 + rnd() * 22;
      const col = [c0, c1, c2, '#fff'][i % 4];
      back += `<path d="M200 186 Q ${(200 + spread * 40).toFixed(1)} ${(topY - 26).toFixed(1)}, ${topX.toFixed(1)} ${topY.toFixed(1)} Q ${(topX + spread * 18).toFixed(1)} ${(topY + 42).toFixed(1)}, ${(topX + spread * 34).toFixed(1)} ${(topY + 92).toFixed(1)}" fill="none" stroke="${col}" stroke-width="1.5" opacity="${(0.42 + rnd() * 0.3).toFixed(2)}" stroke-linecap="round" stroke-dasharray="${i % 2 ? '2 5' : 'none'}"/>`;
      back += `<circle cx="${topX.toFixed(1)}" cy="${topY.toFixed(1)}" r="${(1.6 + rnd() * 1.8).toFixed(1)}" fill="${col}" opacity=".95"/>`;
    }
    back += `<path d="M200 188 C 196 140, 198 94, 200 54" fill="none" stroke="url(#${uid}trail)" stroke-width="3" opacity=".8" stroke-linecap="round"/>`;
    // Fontänenkegel
    front += `<ellipse cx="200" cy="218" rx="56" ry="7" fill="#000" opacity=".45"/>`;
    front += `<polygon points="156,216 244,216 214,182 186,182" fill="url(#${uid}tube)"/>`;
    front += `<rect x="180" y="176" width="40" height="9" rx="4" fill="${c0}"/>`;
    front += `<rect x="176" y="200" width="48" height="8" rx="3" fill="${c2}" opacity=".55"/>`;
    front += `<circle cx="200" cy="178" r="14" fill="${c0}" opacity=".28"/>`;
  } else if (cat === 'Sortiment') {
    back += ilBurst(108, 74, 38, [c2, c1, '#fff', c0], rnd, { n: 16, rings: 2 });
    back += ilBurst(244, 56, 46, [c0, c1, '#fff', c2], rnd, { n: 19, rings: 2 });
    back += ilBurst(336, 98, 26, [c1, c2, '#fff'], rnd, { n: 12, rings: 1 });
    // Aufsteigende Spuren
    back += `<path d="M130 176 C 110 140, 106 108, 110 84" fill="none" stroke="url(#${uid}trail)" stroke-width="2" stroke-linecap="round" opacity=".65"/>`;
    back += `<path d="M212 176 C 226 128, 238 88, 246 64" fill="none" stroke="url(#${uid}trail)" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>`;
    back += `<path d="M276 178 C 306 152, 326 124, 336 104" fill="none" stroke="url(#${uid}trail)" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>`;
    // Sortimentsbox mit Inhalt
    front += `<ellipse cx="204" cy="222" rx="104" ry="8" fill="#000" opacity=".45"/>`;
    // Rakete im Karton
    front += `<line x1="132" y1="180" x2="118" y2="118" stroke="#c8b28c" stroke-width="3" stroke-linecap="round"/><path d="M112 116 L126 84 L140 116 Z" fill="${c0}"/><rect x="114" y="114" width="16" height="6" rx="2" fill="${c2}"/>`;
    // Römisches Licht / Fontäne
    front += `<rect x="168" y="122" width="13" height="62" rx="4" fill="url(#${uid}tube)" stroke="${c1}" stroke-opacity=".5" stroke-width="1"/><rect x="168" y="132" width="13" height="5" fill="${c1}" opacity=".8"/>`;
    front += `<polygon points="248,186 282,186 270,150 258,150" fill="url(#${uid}tube)"/><rect x="256" y="146" width="16" height="6" rx="2" fill="${c0}"/>`;
    // Kiste vorn
    front += `<path d="M98 182 L306 182 L288 220 L116 220 Z" fill="#111a2e" stroke="${c0}" stroke-opacity=".55" stroke-width="1.3"/>`;
    front += `<path d="M98 182 L306 182 L302 192 L102 192 Z" fill="${c0}" opacity=".72"/>`;
    front += `<rect x="168" y="198" width="70" height="14" rx="3" fill="${c2}" opacity=".28"/>`;
    front += `<circle cx="140" cy="204" r="4" fill="${c0}" opacity=".8"/><circle cx="264" cy="204" r="4" fill="${c1}" opacity=".8"/>`;
  } else if (cat === 'Jugendfeuerwerk') {
    back += ilBurst(246, 100, 54, [c0, c1, c2, '#fff'], rnd, { n: 8, rings: 1 });
    back += ilBurst(84, 86, 18, [c1, c2, '#fff'], rnd, { n: 8, rings: 1 });
    for (let i = 0; i < 22; i++) {
      const a = rnd() * Math.PI * 2, d = 38 + rnd() * 78, x = 246 + Math.cos(a) * d, y = 100 + Math.sin(a) * d * 0.85;
      back += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.9 + rnd() * 1.8).toFixed(1)}" fill="${[c0, c1, c2, '#fff', '#fda4af'][i % 5]}" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`;
    }
    // Konfetti
    for (let i = 0; i < 14; i++) { const x = 60 + rnd() * 280, y = 26 + rnd() * 90; back += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(3 + rnd() * 4).toFixed(1)}" height="${(2 + rnd() * 2.5).toFixed(1)}" rx="1" fill="${[c0, c1, c2, '#fdba74'][i % 4]}" opacity="${(0.4 + rnd() * 0.5).toFixed(2)}" transform="rotate(${(rnd() * 140 - 70).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }
    // Wunderkerze
    front += `<g transform="rotate(8 190 160)">`;
    front += `<line x1="126" y1="222" x2="240" y2="104" stroke="#b7986a" stroke-width="5" stroke-linecap="round"/>`;
    front += `<line x1="150" y1="196" x2="240" y2="104" stroke="#e7d3ad" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>`;
    front += `</g>`;
    front += `<circle cx="243" cy="101" r="46" fill="${c0}" opacity=".13"/><circle cx="243" cy="101" r="26" fill="${c0}" opacity=".24"/><circle cx="243" cy="101" r="9" fill="#fff" opacity=".9"/>`;
    for (let i = 0; i < 18; i++) { const a = rnd() * Math.PI * 2, d = 10 + rnd() * 42; front += `<line x1="${(243 + Math.cos(a) * 6).toFixed(1)}" y1="${(101 + Math.sin(a) * 6).toFixed(1)}" x2="${(243 + Math.cos(a) * d).toFixed(1)}" y2="${(101 + Math.sin(a) * d).toFixed(1)}" stroke="${[c0, c1, '#fff'][i % 3]}" stroke-width="1.3" stroke-linecap="round" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`; }
  } else if (cat === 'Single Shot') {
    back += ilBurst(214, 72, 54, [c0, c1, c2, '#fff'], rnd, { n: 21, rings: 3 });
    back += `<path d="M188 172 C 190 136, 198 100, 208 80" fill="none" stroke="url(#${uid}trail)" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>`;
    for (let i = 0; i < 6; i++) { const t = i / 5; back += `<circle cx="${(190 + t * 16 + (rnd() - .5) * 6).toFixed(1)}" cy="${(166 - t * 80).toFixed(1)}" r="${(1.4 + rnd() * 1.6).toFixed(1)}" fill="${c1}" opacity=".8"/>`; }
    back += ilBurst(92, 126, 17, [c1, c2, '#fff'], rnd, { n: 9, rings: 1 });
    // Single-Shot-Rohr
    front += `<ellipse cx="190" cy="220" rx="54" ry="7" fill="#000" opacity=".45"/>`;
    front += `<rect x="170" y="164" width="40" height="50" rx="6" fill="url(#${uid}tube)" stroke="${c0}" stroke-opacity=".45" stroke-width="1.2"/>`;
    front += `<ellipse cx="190" cy="164" rx="20" ry="6" fill="#0a1120" stroke="${c0}" stroke-width="1.4"/>`;
    front += `<rect x="168" y="186" width="44" height="7" rx="2" fill="${c0}" opacity=".8"/><rect x="176" y="203" width="28" height="5" rx="2" fill="${c2}" opacity=".55"/>`;
    front += `<circle cx="190" cy="162" r="15" fill="${c0}" opacity=".3"/>`;
  } else if (cat === 'Römische Lichter') {
    const balls = [
      { x: 88, y: 108, c: c2 }, { x: 128, y: 68, c: c1 }, { x: 176, y: 46, c: c0 }, { x: 226, y: 52, c: c2 }, { x: 272, y: 78, c: c1 }, { x: 314, y: 112, c: c0 }, { x: 342, y: 148, c: c2 },
    ];
    balls.forEach((b, i) => {
      back += `<path d="M180 184 Q ${(180 + (b.x - 180) * 0.18).toFixed(1)} ${(b.y + 20).toFixed(1)}, ${b.x} ${b.y}" fill="none" stroke="${b.c}" stroke-width="2" opacity=".55" stroke-linecap="round"/>`;
      back += `<circle cx="${b.x}" cy="${b.y}" r="19" fill="${b.c}" opacity=".16"/><circle cx="${b.x}" cy="${b.y}" r="10" fill="${b.c}" opacity=".3"/><circle cx="${b.x}" cy="${b.y}" r="5" fill="${b.c}"/><circle cx="${b.x - 1.5}" cy="${b.y - 1.5}" r="1.8" fill="#fff" opacity=".9"/>`;
      for (let k = 0; k < 5; k++) { const a = rnd() * 6.28, d = 12 + rnd() * 9; back += `<circle cx="${(b.x + Math.cos(a) * d).toFixed(1)}" cy="${(b.y + Math.sin(a) * d).toFixed(1)}" r="1" fill="${b.c}" opacity=".7"/>`; }
    });
    front += `<ellipse cx="164" cy="220" rx="50" ry="7" fill="#000" opacity=".45"/>`;
    front += `<g transform="rotate(12 164 190)"><rect x="148" y="160" width="32" height="54" rx="6" fill="url(#${uid}tube)" stroke="${c0}" stroke-opacity=".5" stroke-width="1.2"/><rect x="146" y="172" width="36" height="6" rx="2" fill="${c0}" opacity=".85"/><rect x="146" y="188" width="36" height="4" rx="2" fill="${c1}" opacity=".5"/><ellipse cx="164" cy="160" rx="16" ry="5" fill="#0a1120" stroke="${c0}" stroke-width="1.3"/></g>`;
    front += `<circle cx="172" cy="157" r="13" fill="${c2}" opacity=".28"/>`;
  } else if (cat === 'Bodenfeuerwerk') {
    const arms = [[-1, -0.85], [1, -0.85], [-1, 0.25], [1, 0.25]];
    back += `<circle cx="200" cy="186" r="66" fill="${c0}" opacity=".07"/><circle cx="200" cy="186" r="104" fill="${c1}" opacity=".05"/>`;
    arms.forEach((arm, ai) => {
      for (let i = 0; i < 26; i++) {
        const t = i / 25, ang = t * 7.8 + ai * 1.57, rad = 8 + t * 86;
        const x = 200 + Math.cos(ang) * rad * (arm[0] < 0 ? -1 : 1);
        const y = 178 + Math.sin(ang) * rad * 0.46 + (arm[1] < 0 ? -t * 62 : t * 10);
        const col = [c0, c1, c2, '#fff'][(i + ai) % 4];
        back += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(2.4 - t * 1.4).toFixed(1)}" fill="${col}" opacity="${(0.9 - t * 0.55).toFixed(2)}"/>`;
      }
    });
    back += `<path d="M200 186 C 152 156, 112 128, 82 92" fill="none" stroke="url(#${uid}trail)" stroke-width="1.8" opacity=".5"/>`;
    back += `<path d="M200 186 C 248 156, 288 128, 318 92" fill="none" stroke="url(#${uid}trail)" stroke-width="1.8" opacity=".5"/>`;
    front += `<ellipse cx="200" cy="221" rx="66" ry="7" fill="#000" opacity=".45"/>`;
    front += `<rect x="170" y="186" width="60" height="28" rx="6" fill="url(#${uid}tube)" stroke="${c0}" stroke-opacity=".5" stroke-width="1.2"/>`;
    front += `<rect x="176" y="196" width="48" height="5" rx="2" fill="${c0}" opacity=".7"/><rect x="190" y="181" width="20" height="10" rx="4" fill="#0a1120" stroke="${c0}" stroke-width="1.2"/>`;
    front += `<circle cx="200" cy="180" r="26" fill="${c0}" opacity=".2"/><circle cx="200" cy="180" r="11" fill="${c0}" opacity=".5"/><circle cx="200" cy="180" r="4" fill="#fff" opacity=".95"/>`;
  } else {
    back += ilBurst(280, 80, 44, burstCols, rnd, { n: 18, rings: 2 });
    front += `<rect x="170" y="180" width="60" height="30" rx="6" fill="url(#${uid}tube)" stroke="${c0}" stroke-opacity=".5"/>`;
  }

  const defs = `<defs>
    <linearGradient id="${uid}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04070f"/><stop offset=".55" stop-color="#0a1330"/><stop offset="1" stop-color="#151a35"/></linearGradient>
    <radialGradient id="${uid}glow" cx="50%" cy="82%" r="68%"><stop offset="0" stop-color="${c0}" stop-opacity=".26"/><stop offset=".5" stop-color="${c1}" stop-opacity=".09"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>
    <linearGradient id="${uid}trail" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${c1}" stop-opacity="0"/><stop offset="1" stop-color="${c0}" stop-opacity=".95"/></linearGradient>
    <linearGradient id="${uid}tube" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#141c30"/><stop offset=".5" stop-color="#35425f"/><stop offset="1" stop-color="#101627"/></linearGradient>
    <linearGradient id="${uid}red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2464f"/><stop offset=".5" stop-color="#b91c2e"/><stop offset="1" stop-color="#7f1220"/></linearGradient>
    <radialGradient id="${uid}vig" cx="50%" cy="48%" r="72%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>
  </defs>`;

  return `<svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${defs}
    <rect width="400" height="240" fill="url(#${uid}sky)"/>
    <ellipse cx="200" cy="226" rx="280" ry="110" fill="url(#${uid}glow)"/>
    ${stars}${back}${ilSkyline(rnd, c1)}${front}
    <rect width="400" height="240" fill="url(#${uid}vig)"/>
  </svg>`;
}

/* Kleine Icons */
const ICON = {
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17.2 6.5 21V4.5Z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17.2 6.5 21V4.5Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m0 0-5-5m5 5-5 5"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2m-8 0 1 13h8l1-13M10 11v6M14 11v6"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.2c.7 6.2 4 9.5 10.2 10.2v1.2c-6.2.7-9.5 4-10.2 10.2h-1.2C10.1 16.6 6.8 13.3.6 12.6v-1.2C6.8 10.7 10.1 7.4 10.8 1.2H12Z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7L8 5Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
};
