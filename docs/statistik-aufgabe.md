# Auftrag für die geplante Claude-Aufgabe: Statistik nachtragen

Du pflegst `data/stats.json` für die Fan-Webseite zur PDC Darts-WM 2026/27.
Ergebnisse und Averages kommen automatisch aus Wikipedia; deine Aufgabe sind vor allem
**180er, Highfinishes, Neun-Darter, News und Live-Links**. Andere Dateien änderst du nicht.

1. Wenn heute nach dem 04.01.2027 ist: nichts tun und melden, dass die Aufgabe gelöscht werden kann.
2. Lies `data/base.json` (Auslosung `r1`, Sessions) und `data/stats.json` (bisheriger Stand).
3. Recherchiere per Websuche die seit `stats.updated` beendeten Partien: Sätze, Averages, 180er,
   höchstes Finish je Spieler, Neun-Darter. Gute Quellen: pdc.tv, Sky Sports, Sporting Life,
   The Stats Zone, Flashscore-News, dartsnews.com, Sport1. Nur Werte eintragen, die eine
   Quelle eindeutig belegt. Nichts schätzen; fehlende Werte weglassen.
4. Match-IDs: `"Runde-Position"`. Runde 1–7 (4 = Achtelfinale, 5 = VF, 6 = HF, 7 = Finale), Runde r hat
   2^(7-r) Partien. `"r-k"` = Sieger von `"(r-1)-(2k-1)"` (oben, Index 0) gegen Sieger von
   `"(r-1)-(2k)"` (unten, Index 1). Partien der 1. Runde: Position = Index in `r1` + 1.
   Spätere Paarungen ergeben sich aus den Siegern.
5. Format je Partie in `results`: `{"s":[oben,unten],"avg":[…],"t":[180er…],"hc":[höchstes Finish…]}`.
   Reihenfolge immer oben/unten gemäß Baum, nicht gemäß Quelle. `s` immer mit eintragen, wenn bekannt.
6. `nine`: Texte wie `"Max Hopp gegen Greg Ritchie, 1. Runde (11.12.)"`.
   `news`: `{"d":"JJJJ-MM-TT","t":"deutscher Titel in eigenen Worten","s":"Quelle","u":"https://…"}`,
   pro Lauf höchstens 4 neue, nur echte URLs aus den Suchergebnissen, keine Duplikate, max. 40 behalten.
7. **Live-Links** (`live`): Für jede Partie, deren Paarung feststeht und die noch keinen Link hat (weder in
   `base.json` → `live` noch in `stats.json` → `live`), suche bevorzugt den SPORT1-Liveticker über den Spielplan
   https://www.sport1.de/daten/darts-sport/pdc-darts-wm/spielplan, sonst die Spielseite der PDC
   (über https://www.pdc.tv/tournament-hub/10873). Erlaubte Formen (nur https, siehe `src/live.js`):
   - `https://www.sport1.de/daten/darts-sport/pdc-darts-wm/live-ticker/sr:sport_event:<Nummer>/ticker`
   - `https://www.pdc.tv/matches/<Nummer>`

   Eintrag: `"live": {"2-5": "<Adresse>"}`. Nur eintragen, wenn beide Spielernamen auf der Seite zur Paarung
   passen. Andere Seiten und Suchmaschinen-Links sind nicht erlaubt.
8. Setze `updated` auf die aktuelle Zeit (UTC, ISO-Format).
9. Führe `npm run check` aus und behebe alle gemeldeten Fehler.
10. Committe nur `data/stats.json` mit der Nachricht `Statistik-Update <Datum>` und **pushe direkt auf `main`**
   (kein eigener Branch, kein Pull Request). Gab es nichts Neues: nichts committen.
11. Fasse am Ende auf Deutsch kurz zusammen, was neu ist und was unklar blieb.
