// Ergebnisse aus mehreren Quellen zusammenführen, von schwach nach stark:
// base.json < stats.json (Claude-Aufgabe) < Wikipedia (automatisch) < manual (von Hand).
// Felder werden einzeln gemischt. Bei den Paaren avg, t und hc sogar Wert für Wert:
// Ein unbekannter Wert (null) einer stärkeren Quelle überschreibt nie einen bekannten
// Wert einer schwächeren, z. B. [155, null] + [null, 120] = [155, 120].
export const PAIRS = ['avg', 't', 'hc'];

export function mergeResults(layers) {
  const all = {};
  for (const layer of layers) {
    for (const [id, res] of Object.entries(layer || {})) {
      const cur = all[id] || {};
      const next = { ...cur, ...res };
      for (const k of PAIRS) {
        if (res[k] == null && cur[k] != null) next[k] = cur[k];
        else if (Array.isArray(res[k]) && Array.isArray(cur[k])) next[k] = res[k].map((v, i) => v ?? cur[k][i] ?? null);
      }
      all[id] = next;
    }
  }
  // Nur Partien mit Ergebnis behalten (Statistik ohne Ergebnis wäre verwirrend)
  for (const id of Object.keys(all)) if (!all[id].s && all[id].w == null) delete all[id];
  return all;
}
