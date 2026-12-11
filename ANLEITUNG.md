# Anleitung: Darts-WM-Seite mit Claude Code in Betrieb nehmen

Dauer: etwa 1–2 Stunden. Kosten: 0 €. Du brauchst: Claude-Desktop-App (vorhanden), Internet.

## Teil A – Programme installieren (einmalig)

1. **Node.js** (führt JavaScript auf deinem Rechner aus, bringt `npm` mit)
   - https://nodejs.org öffnen → Version **LTS** herunterladen → Installer mit Standardeinstellungen durchklicken.
2. **Git** (Versionsverwaltung)
   - Windows: https://git-scm.com/downloads/win → „Git for Windows“ installieren, Standardeinstellungen.
   - Mac: Terminal öffnen, `git --version` eingeben; falls nicht vorhanden, bietet macOS die Installation der „Command Line Tools“ an → bestätigen.
3. **GitHub CLI** (`gh`, erleichtert Anmeldung und Upload zu GitHub)
   - https://cli.github.com → Installer für dein System.
4. **Prüfen:** Neues Terminal öffnen (Windows: „PowerShell“, Mac: „Terminal“) und eingeben:
   ```
   node -v
   git --version
   gh --version
   ```
   Jede Zeile muss eine Versionsnummer zeigen. Wenn nicht: Rechner neu starten und erneut prüfen.

## Teil B – Konten anlegen (kostenlos)

5. **GitHub:** https://github.com/signup
6. **Cloudflare:** https://dash.cloudflare.com/sign-up

## Teil C – Projekt öffnen

7. ZIP entpacken, den Ordner `darts-wm` z. B. nach `Dokumente` legen.
8. Claude-Desktop-App → Tab **Code** → neue **lokale** Sitzung → Ordner `darts-wm` auswählen.
9. Erste Nachricht an Claude Code:
   > Lies CLAUDE.md und ANLEITUNG.md. Führe mich ab Teil D Schritt für Schritt durch die Einrichtung. Führe die Befehle selbst aus und erkläre mir jeweils, was sie tun. Wenn ich mich irgendwo anmelden muss, sag mir Bescheid.

Claude Code fragt vor jedem Befehl um Erlaubnis. Lies kurz, was es vorhat, und bestätige.

## Teil D – Einrichtung (Claude Code führt die Befehle aus)

10. **Abhängigkeiten installieren und testen**
    ```
    npm install
    npm test
    npm run check
    ```
11. **Bei GitHub anmelden und Repository anlegen** (öffentlich, damit der Worker die Statistik-Datei lesen kann; es enthält keine Geheimnisse)
    ```
    gh auth login
    git init
    git add .
    git commit -m "Erste Version"
    gh repo create darts-wm --public --source . --push
    ```
    Bei `gh auth login`: GitHub.com → HTTPS → „Login with a web browser“ → Code im Browser eingeben.
12. **Bei Cloudflare anmelden und Speicher anlegen**
    ```
    npx wrangler login
    npx wrangler kv namespace create WM
    ```
    Der zweite Befehl gibt eine `id` aus.
13. **`wrangler.jsonc` anpassen**
    - `HIER_DIE_KV_ID_EINTRAGEN` → die id aus Schritt 12
    - `DEIN-NAME` (zweimal) → dein GitHub-Benutzername
14. **Lokal testen**
    ```
    npm run dev
    ```
    Im Browser http://localhost:8787 öffnen. Ergebnisse von Wikipedia von Hand abrufen: http://localhost:8787/__scheduled aufrufen (wirkt nur während einer Session). Beenden mit Strg+C.
15. **Veröffentlichen**
    ```
    npx wrangler secret put REFRESH_KEY
    npm run deploy
    git add . && git commit -m "Konfiguration" && git push
    ```
    Bei `secret put` ein selbst ausgedachtes Passwort eingeben. Nach `deploy` steht deine Adresse in der Ausgabe, z. B. `https://darts-wm.DEIN-NAME.workers.dev`. Diese Adresse teilst du mit deinen Freunden.
16. **Abruf von Hand prüfen:** `https://…workers.dev/api/refresh?key=DEIN_PASSWORT` im Browser.
    Antwort `{"neu":…}` = funktioniert. „Artikel nicht gefunden“ = in `wrangler.jsonc` den `WIKI_TITLE` an den tatsächlichen Wikipedia-Titel anpassen und neu deployen.

## Teil E – Statistik-Aufgabe einrichten (Cloud, läuft auch bei ausgeschaltetem Rechner)

17. Claude-Desktop → Tab **Code** → **Scheduled** (Seitenleiste, ggf. unter „More“) → **New** → **Cloud**.
18. Felder ausfüllen:
    - **Instructions:** `Folge genau den Anweisungen in docs/statistik-aufgabe.md.`
    - **Repository:** `darts-wm` (falls nötig, GitHub-Zugriff für Claude erlauben)
    - **Environment:** Default
    - **Trigger:** Schedule → Daily → anlegen
19. Danach die Aufgabe bearbeiten (**Edit**) → Zeitplan **Custom** → eintragen:
    ```
    CRON_TZ=Europe/Berlin 40 0,18 * * *
    ```
    (läuft täglich um 18:40 und 0:40 Uhr, nach den Sessions)
20. **Run now** klicken und den Lauf öffnen: Er sollte `data/stats.json` ändern und auf `main` pushen. Nach einigen Minuten erscheinen die Werte auf der Seite unter „Statistik“.

## Teil F – Aufräumen

21. Wenn die neue Seite zuverlässig läuft: die alte geplante Aufgabe „Darts-WM: Ergebnisse nachtragen“ im Claude-Chat löschen (spart Kontingent).
22. Nach der WM (ab 4.1.2027): die Statistik-Aufgabe löschen. Der Worker ruft außerhalb der Sessions ohnehin nichts ab.

## Wenn etwas nicht klappt

- **Falsches Ergebnis auf der Seite:** Claude Code bitten, es im KV-Schlüssel `manual` zu korrigieren (hat Vorrang).
- **Logs ansehen:** `npx wrangler tail` zeigt live, was der Worker macht.
- **Grundsätzlich:** Fehlermeldung komplett in Claude Code einfügen und fragen „Was bedeutet das und wie beheben wir es?“
