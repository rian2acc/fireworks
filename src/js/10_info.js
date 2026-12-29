'use strict';
/* ==========================================================================
   Info-Sheet: Daten, Quellen, bekannte Lücken, Sicherheit
   ========================================================================== */
function infoHTML() {
  const maxSaving = Math.max(...GROUPS.map(g => g.saving || 0), 0);
  const ver = META.verification || {};
  const links = META.retailers.map(r => {
    const u = safeUrl(r.sourceUrl);
    if (!u) return '';
    const st = RETAILER_STATS_BY_ID.get(r.id);
    let host = '';
    try { host = new URL(u).hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
    return `<a class="info-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span>${esc(r.name)}<small>${esc((r.kind || 'Händler') + (st ? ' · ' + st.count + ' Angebote' : '') + (host ? ' · ' + host : ''))}</small></span>${ICO.ext}</a>`;
  }).join('');
  const gaps = (META.gaps || []).map(g => `<li>${esc(g)}</li>`).join('');
  return `
    <div class="info-stats">
      <div class="info-stat"><strong>${fmtInt(META.totalOffers)}</strong><span>Angebote erfasst, inkl. Regionalprospekte</span></div>
      <div class="info-stat"><strong>${fmtInt(META.totalRetailers)}</strong><span>Händler und Baumärkte</span></div>
      <div class="info-stat"><strong>${fmtInt(META.comparisonGroups)}</strong><span>Vergleichsgruppen mit ${fmtInt(META.comparisonOffers)} Angeboten</span></div>
      <div class="info-stat"><strong>${fmtInt(ver.samplesMatched != null ? ver.samplesMatched : 51)} / ${fmtInt(ver.samplesTotal != null ? ver.samplesTotal : 57)}</strong><span>Preis-Stichproben bestätigt</span></div>
    </div>

    <div class="info-block">
      <h3>Sicherheit</h3>
      <ul class="info-rules">
        <li class="info-rule"><i>01</i><span><b>F2 erst ab 18 Jahren.</b> Jugendfeuerwerk der Klasse F1 ist ab 12 erlaubt – Eltern sollten dabei sein.</span></li>
        <li class="info-rule"><i>02</i><span><b>Verkauf nur 29.–31.12.2026.</b> Viele Märkte schließen am 31.12. früher. Begehrte Batterien sind schnell weg.</span></li>
        <li class="info-rule"><i>03</i><span><b>Abbrennen nur an Silvester.</b> Anleitung lesen, Abstand halten, nichts in die Hand nehmen. Blindgänger mindestens 20 Minuten liegen lassen.</span></li>
        <li class="info-rule"><i>04</i><span><b>Verbotszonen beachten.</b> Ganzjährig verboten sind Feuerwerk in der Nähe von Kirchen, Kliniken, Kinder- und Altenheimen. Viele Städte sperren zusätzlich Innenstädte oder Bahnhöfe.</span></li>
      </ul>
      <div class="d-links" style="margin-top:10px">
        <a class="d-link-btn" href="https://www.gesetze-im-internet.de/sprengv_1/__20.html" target="_blank" rel="noopener noreferrer">§ 20 SprengV ${ICO.ext}</a>
        <a class="d-link-btn" href="https://www.gesetze-im-internet.de/sprengv_1/__22.html" target="_blank" rel="noopener noreferrer">§ 22 SprengV ${ICO.ext}</a>
        <a class="d-link-btn" href="https://www.gesetze-im-internet.de/sprengv_1/__23.html" target="_blank" rel="noopener noreferrer">§ 23 SprengV ${ICO.ext}</a>
      </div>
    </div>

    <div class="info-block">
      <h3>Daten &amp; Methodik</h3>
      <p>Stand ${esc(META.stand)}. Grundlage sind veröffentlichte Prospekte und Händlerseiten zur Saison 2026/27 sowie die öffentliche PyroBuddy-Datenbank als Gerüst. ${fmtInt(META.withPrice)} von ${fmtInt(META.totalOffers)} Angeboten haben einen Preis; ${fmtInt(META.withEffect)} eine belegte Effektbeschreibung. Fehlende Angaben stehen als „unbekannt“ im Katalog.</p>
      <p>${ver.note ? esc(ver.note) : ''}${maxSaving > 0.004 ? ' Größter erfasster Preisunterschied: ' + fmtEUR(maxSaving) + '.' : ''} Preise ohne Gewähr, solange der Vorrat reicht. F2-Feuerwerk ist erst ab 18 Jahren erlaubt.</p>
    </div>

    <div class="info-block">
      <h3>Bekannte Lücken</h3>
      <ul class="info-gaps">${gaps || '<li>Keine Lücken erfasst.</li>'}</ul>
    </div>

    <div class="info-block">
      <h3>Quellen der Händler</h3>
      <p>Alle erfassten Prospekte und Händlerseiten. Produktquellen und Effekttext-Quellen stehen im jeweiligen Artikeldetail.</p>
      <div class="info-links">${links}</div>
    </div>

    <div class="info-block">
      <h3>Hinweis</h3>
      <p>Dieses Angebot ist unabhängig und steht in keiner Verbindung zu den genannten Händlern oder Herstellern. Alle Illustrationen sind eigene, stilisierte SVG-Grafiken – keine Produktfotos. Kein Feuerwerk in der Wohnung, in der Hand oder in Richtung von Menschen anzünden.</p>
    </div>`;
}
function initInfo() {
  const body = $('#infoBody');
  if (body) body.innerHTML = infoHTML();
}
