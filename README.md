# Silvester 2026 – Feuerwerkskatalog

Interaktiver Feuerwerkskatalog für Silvester 2026/27 in Deutschland: **841 Angebote von 14 Händlern** als eine eigenständige, offline nutzbare HTML-Datei.

**Live-Seite:** https://rian2acc.github.io/fireworks/

## Was die Seite kann

- **Live-Bühne:** Artikel per Mauszeiger, Tastatur oder Tippen auf die Bühne holen; die Canvas-Vorschau spielt den passenden Effekt zur Kategorie. Vor/Zurück, Pause und „Show starten“.
- **Vollbild-Show:** bis zu 12 Artikel nacheinander, 6,5 Sekunden pro Artikel, mit Pause, Weiter, Zurück und Fortschrittsbalken. Die eigene Merkliste lässt sich als Show abspielen.
- **Rasteransicht:** kompakte Poster-Karten als Alternative zu Bühne + Liste.
- Suche sowie Filter nach Händler, Kategorie, Klasse (F1/F2) und Preis; Schnellfilter (unter 25 €, Batterien, Raketen, F1 ab 12, mit Preisvorteil), entfernbare Filter-Chips und acht Sortierungen.
- **Preisradar:** die drei größten Preisunterschiede als Balkenvergleich, dazu 51 Vergleichsgruppen mit 119 Angeboten im Vergleichs-Dialog.
- Merkliste mit Mengen, Gesamtsumme und Schalter für App-/Card-Preise (localStorage).
- Detailansicht mit kategorieabhängiger Canvas-Effektvorschau, Quellen und bekannten Lücken.
- Eigene SVG-Illustrationen statt Produktfotos.
- Rücksicht auf `prefers-reduced-motion`: statische Vorschau, Show ohne Automatik, keine Reveal-Animationen.

## Aufbau des Repositories

```
index.html                      fertige Seite (eine Datei, alles inline, offline nutzbar)
silvester-feuerwerk-2026.html   gleicher Inhalt unter dem ursprünglichen Dateinamen
favicon.ico                     kleines Favicon
.nojekyll                       verhindert Jekyll-Verarbeitung auf GitHub Pages
src/body.html                   HTML-Grundgerüst
src/styles.css                  Gestaltung
src/js/                         JavaScript in acht Modulen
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
