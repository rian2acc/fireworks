# Silvester 2026 – Feuerwerkskatalog

Interaktiver Feuerwerkskatalog für Silvester 2026/27 in Deutschland: **841 Angebote von 14 Händlern** als eine eigenständige, offline nutzbare HTML-Datei.

**Live-Seite:** https://rian2acc.github.io/fireworks/

## Was die Seite kann

- Suche sowie Filter nach Händler, Kategorie, Klasse (F1/F2) und Preis
- Acht Sortierungen und schrittweises Nachladen
- Preisvergleich: 51 Produkte bei mehreren Händlern (119 Angebote)
- Merkliste mit Mengen, Gesamtsumme und Schalter für App-/Card-Preise (localStorage)
- Detailansicht mit kategorieabhängiger Canvas-Effektvorschau, Quellen und bekannten Lücken
- Eigene SVG-Illustrationen statt Produktfotos
- Rücksicht auf `prefers-reduced-motion`

## Aufbau des Repositories

```
index.html              fertige Seite (eine Datei, alles inline, offline nutzbar)
silvester-feuerwerk-2026.html   gleicher Inhalt unter dem ursprünglichen Dateinamen
src/body.html           HTML-Grundgerüst
src/styles.css          Gestaltung
src/js/                 JavaScript in acht Modulen
src/catalog_data.json   konsolidierte Daten (841 Angebote)
src/build.py            baut index.html aus den Quellen
```

## Seite lokal bauen

```bash
python3 src/build.py index.html
```

Es werden keine Pakete und keine Internetverbindung gebraucht. `index.html` direkt im Browser öffnen.

## Daten und Quellen

Stand: 29.12.2026. Grundlage sind die veröffentlichten Prospekte und Händlerseiten zur Saison 2026/27 sowie die öffentliche PyroBuddy-Datenbank. Fehlende Angaben sind als „unbekannt“ markiert. Preise ohne Gewähr, solange der Vorrat reicht. F2-Feuerwerk ist erst ab 18 Jahren erlaubt.

Dieses Projekt steht in keiner Verbindung zu den genannten Händlern oder Herstellern.
