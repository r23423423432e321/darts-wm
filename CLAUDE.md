# Darts-WM 2026/27 – Fan-Webseite

## Über mich und wie du mit mir arbeitest
- Ich lerne gerade programmieren. Erkläre jeden Schritt kurz auf Deutsch: was du änderst und warum.
- Bevor du größere Änderungen machst, beschreibe den Plan und warte auf mein OK.
- Führe nach Änderungen `npm test` aus.

## Was das Projekt macht
Mobile Webseite zur PDC Darts-WM 2026/27 (11.12.2026 – 3.1.2027), geteilt mit Freunden.
Bereiche: Heute (Spielplan), Turnierbaum, Spieler, Statistik, News.

## Aufbau
- `public/index.html` – die komplette Webseite (HTML, CSS, JS in einer Datei). Lädt `/api/data` und fragt jede Minute neu nach.
- `src/worker.js` – Cloudflare Worker: liefert die Seite aus, `/api/data` (Basisdaten + Ergebnisse), `/api/refresh?key=…` (Abruf von Hand), Cron alle 3 Min. (nur während der Sessions).
- `src/parse.js` – liest Ergebnisse aus dem HTML des Wikipedia-Artikels (Tabellenzeilen mit "Spieler A … 3–1 … Spieler B").
- `data/base.json` – Auslosung (`r1`), Sessions, News, Quellen. Wird von Hand gepflegt.
- `data/stats.json` – 180er, Highfinishes, Neun-Darter, News; pflegt die geplante Cloud-Aufgabe nach `docs/statistik-aufgabe.md`. Der Worker liest sie über `STATS_URL` von GitHub (raw).
- `scripts/check-stats.mjs` – prüft stats.json (`npm run check`).
- Cloudflare KV (`WM`): `results` (automatisch), `manual` (Korrekturen von Hand, Vorrang), `updated`.
- Vorrang beim Zusammenführen (schwach → stark): base.json < stats.json < Wikipedia < manual; Felder werden einzeln gemischt.
- `test/parse.test.js` – Tests für den Parser.

## Datenmodell
- Match-ID `"Runde-Position"`, Runde 1–7 (4 = Achtelfinale, 5 = VF, 6 = HF, 7 = Finale). Runde r hat 2^(7-r) Partien.
- Partie `r-k` = Sieger von `(r-1)-(2k-1)` (oben, Index 0) gegen Sieger von `(r-1)-(2k)` (unten, Index 1).
- Ergebnis: `{"s":[Sätze oben, unten], "avg":[…], "t":[180er…], "hc":[Highfinish…]}`; nur `s` ist Pflicht. Walkover: `{"w":0|1}`.

## Regeln
- Einzige automatische Datenquelle ist die Wikipedia-API mit eigenem User-Agent. Keine anderen Seiten automatisch abrufen (Nutzungsbedingungen, §§ 87a ff. UrhG).
- Wikipedia-Inhalte stehen unter CC BY-SA 4.0: Quellenangabe im Footer muss bleiben.
- KV nur schreiben, wenn sich etwas geändert hat (Schreiblimit im kostenlosen Tarif).
- Keine Geheimnisse (Schlüssel) in den Code oder ins Repository; dafür `wrangler secret` bzw. `.dev.vars`.
- Plausibilitätsprüfung im Parser nicht abschwächen: Sieger muss genau die nötigen Sätze haben.

## Befehle
- `npm test` – Parser testen
- `npm run check` – stats.json prüfen
- `npm run dev` – lokal starten (http://localhost:8787); Cron auslösen mit http://localhost:8787/__scheduled
- `npm run deploy` – veröffentlichen

## Ideen für später
- News automatisch (z. B. RSS-Feeds), Push-Hinweis bei Favoriten-Spielen
