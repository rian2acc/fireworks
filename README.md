# Silvester 2026 – Feuerwerkskatalog

Immersiver Feuerwerkskatalog für Silvester 2026/27 in Deutschland: **841 Angebote von 14 Händlern** als eine eigenständige, offline nutzbare HTML-Datei.

**Live-Seite:** https://rian2acc.github.io/fireworks/

## Was die Seite kann

- **Durchgehendes Vollbild-Canvas:** Raketen, Explosionen und Funkenregen laufen hinter allen Inhalten und färben Hintergrund und Karten kurz mit. Die Partikelzahl passt sich an die Leistung an.
- **Entdecken:** 18 kuratierte Produkte (zwei pro Kategorie) als bildschirmfüllende Szenen mit Scroll-Snap, scroll-gekoppelter Bewegung und passendem Vollbild-Effekt. Am Ende eine Übersicht mit 841 Angeboten, 14 Händlern und 51 Vergleichen.
- **Detailansicht:** Antippen öffnet das Produkt mit Shared-Element-Transition; Wischen nach unten oder die Schaltfläche schließt sie. Enthält Preis, Effekt, Kennzahlen, Preisvergleich, Quellen und bekannte Lücken.
- **Katalog:** Suche, Filter als Bottom Sheet (Händler, Kategorie, Klasse, Preis, Schnellfilter, acht Sortierungen), Filter-Chips und Nachladen in 20er-Schritten.
- **Vergleich:** 51 Vergleichsgruppen mit 119 Angeboten, Suche, Sortierung und Preisbalken; Antippen eines Angebots öffnet die Detailansicht.
- **Merkliste:** Mengen, Gesamtsumme, Schalter für App-/Card-Preise, lokale Speicherung (localStorage).
- **Daten & Sicherheit:** Kennzahlen, Quellen, bekannte Lücken und Regeln als Bottom Sheet.
- Untere Tab-Leiste (Entdecken, Katalog, Vergleich, Merkliste) mit gleitendem Indikator, URL-Hashes und Zurück-Unterstützung.
- Eigene SVG-Illustrationen statt Produktfotos.
- `prefers-reduced-motion`: statisches Hintergrundbild, keine Fläschen- oder Federanimationen, keine schnellen Vollbild-Blitze.

## Aufbau des Repositories

```
index.html                      fertige Seite (eine Datei, alles inline, offline nutzbar)
silvester-feuerwerk-2026.html   gleicher Inhalt unter dem ursprünglichen Dateinamen
favicon.ico                     kleines Favicon
.nojekyll                       verhindert Jekyll-Verarbeitung auf GitHub Pages
src/body.html                   HTML-Grundgerüst
src/styles.css                  Gestaltung
src/js/                         JavaScript in elf Modulen
src/catalog_data.json           konsolidierte Daten (841 Angebote)
src/build.py                    baut index.html aus den Quellen
```

## Seite lokal bauen

```bash
python3 src/build.py index.html
```

Es werden keine Pakete und keine Internetverbindung gebraucht. `index.html` direkt im Browser öffnen.

## Daten und Quellen

Stand: 29.12.2026. Grundlage sind die veröffentlichten Prospekte und Händlerseiten zur Saison 2026/27 sowie die öffentliche PyroBuddy-Datenbank. Fehlende Angaben sind als „unbekannt“ markiert. Preise ohne Gewähr, solange der Vorrat reicht. F2-Feuerwerk ist erst ab 18 Jahren erlaubt.

Dieses Projekt steht in keiner Verbindung zu den genannten Händlern oder Herstellern.
