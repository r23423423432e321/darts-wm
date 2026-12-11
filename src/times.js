// Uhrzeiten je Partie: angegebene Zeiten übernehmen, fehlende schätzen.
// Wird vom Worker (/api/data) und von scripts/check-stats.mjs benutzt.

// Abstand zwischen zwei Partien je Runde in Minuten, ausgerichtet am Raster von PDC/Sport1:
// 1. Runde dort: Sessionbeginn + 15 Min., dann stündlich; letzte Partie 3 Std. 15 Min. nach Beginn.
// Spätere Runden (dort noch Platzhalter) so gewählt, dass die letzte Partie ebenfalls etwa
// 3 Std. 15 Min. nach Beginn anfängt und alles auf Viertelstunden liegt:
// R1/R2 (Bo5, 4 Partien) 60 · R3/AF (Bo7, 3 Partien) 90 · VF (Bo9, 2 Partien) 120 · HF (Bo11, 2) 120.
// Das Finale ist die einzige Partie seiner Session; ein Abstand danach wird nicht gebraucht.
export const DUR = { 1: 60, 2: 60, 3: 90, 4: 90, 5: 120, 6: 120, 7: 0 };
// Zwischen Sessionbeginn und erstem Anwurf (Einlauf, Vorstellung), in jeder Session inkl. Finale
export const LEAD = 15;

const MIN = 60e3;
export const roundOf = (id) => +String(id).split('-')[0];

// Sessions aus base.json mit den Angaben aus stats.json ergänzen.
// Vorrang wie überall: base.json < stats.json.
// - stats.order: { "<Sessionbeginn UTC>": ["2-1", …] } ersetzt die Spielfolge m
// - stats.times: { "<Match-ID>": "<UTC-Zeit>" } ergänzt/überschreibt at
export function mergeSessions(sessions, stats = {}) {
  const order = stats.order || {};
  const times = stats.times || {};
  return sessions.map((s) => {
    const m = Array.isArray(order[s.t]) && order[s.t].length ? [...order[s.t]] : [...(s.m || [])];
    const at = { ...(s.at || {}) };
    for (const id of m) if (times[id]) at[id] = times[id];
    return { ...s, m, at };
  });
}

// Zeit je Partie: { "1-3": { t: "2026-12-11T19:15:00.000Z", ca: true }, … }
// ca = true heißt geschätzt. Eine angegebene Zeit dient als neuer Ausgangspunkt
// für die Schätzung der folgenden Partien derselben Session.
export function matchTimes(sessions) {
  const out = {};
  for (const s of sessions) {
    const start = Date.parse(s.t);
    let cur = null;
    for (const id of s.m || []) {
      const r = roundOf(id);
      if (cur === null) cur = start + LEAD * MIN;
      const given = s.at && s.at[id] ? Date.parse(s.at[id]) : NaN;
      if (!Number.isNaN(given)) {
        out[id] = { t: new Date(given).toISOString(), ca: false };
        cur = given;
      } else {
        out[id] = { t: new Date(cur).toISOString(), ca: true };
      }
      cur += DUR[r] * MIN;
    }
  }
  return out;
}
