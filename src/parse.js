// Liest Ergebnisse aus dem HTML eines Wikipedia-Artikels.
// Idee: Jede Tabellenzeile (<tr>) wird in Zellen zerlegt. Enthält eine Zeile
// beide Spieler einer offenen Partie und dazwischen ein Ergebnis wie "3–1",
// wird das Ergebnis übernommen. So hängt der Parser nicht an einer bestimmten
// Wikipedia-Vorlage, solange die Zeile "Spieler A … 3–1 … Spieler B" enthält.

// Schreibweise vereinheitlichen: ohne Akzente, klein, nur Buchstaben/Ziffern
export const norm = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();

const decode = (s) => s
  .replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&');

// HTML -> Liste von Zeilen, jede Zeile = Liste von Zelltexten
export function rowsFromHtml(html) {
  const rows = [];
  for (const part of html.split(/<tr\b[^>]*>/i).slice(1)) {
    const body = part.split(/<\/tr>/i)[0];
    const cells = body.split(/<t[dh]\b[^>]*>/i).slice(1).map((c) =>
      decode(c.replace(/<sup[\s\S]*?<\/sup>/gi, ' ').replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ').trim());
    if (cells.length >= 3) rows.push(cells);
  }
  return rows;
}

const SCORE = /^(\d{1,2})\s*[–—-]\s*(\d{1,2})$/;
const AVG = /(\d{2,3}\.\d{2})\s*$/;
const has = (cell, name) => (' ' + norm(cell) + ' ').includes(' ' + name + ' ');

// Average steht meist in der Namenszelle ("Luke Littler 104.60"),
// manchmal in einer eigenen Nachbarzelle.
function avgOf(cells, i) {
  const own = cells[i].match(AVG);
  if (own) return +own[1];
  for (const j of [i - 1, i + 1]) {
    const c = cells[j];
    if (c && /^\d{2,3}\.\d{2}$/.test(c)) return +c;
  }
  return null;
}

// open: [{id, r, a, b}] = Partien, deren beide Spieler feststehen
// toWin: Sätze zum Sieg je Runde, z. B. {1:3, 2:3, 3:4, …}
export function extractResults(html, open, toWin) {
  const rows = rowsFromHtml(html);
  const found = {};
  for (const m of open) {
    const na = norm(m.a), nb = norm(m.b);
    for (const cells of rows) {
      const ia = cells.findIndex((c) => has(c, na));
      const ib = cells.findIndex((c) => has(c, nb));
      if (ia < 0 || ib < 0 || ia === ib) continue;
      const lo = Math.min(ia, ib), hi = Math.max(ia, ib);
      let sc = null;
      for (let i = lo + 1; i < hi; i++) {
        const x = cells[i].match(SCORE);
        if (x) { sc = [+x[1], +x[2]]; break; }
      }
      if (!sc) continue;
      // Ergebnis in Baum-Reihenfolge drehen (a = oben, b = unten)
      const s = ia < ib ? sc : [sc[1], sc[0]];
      // Plausibilität: Sieger muss genau die nötigen Sätze haben (fängt
      // laufende Spiele und Tippfehler ab)
      const need = toWin[m.r];
      if (Math.max(...s) !== need || Math.min(...s) >= need) continue;
      const res = { s };
      const avg = [avgOf(cells, ia), avgOf(cells, ib)];
      if (avg[0] != null && avg[1] != null) res.avg = avg;
      found[m.id] = res;
      break;
    }
  }
  return found;
}
