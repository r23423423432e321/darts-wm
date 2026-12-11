// Live-Links je Partie (nur verlinkt, nie automatisch abgerufen).
// Wird vom Worker (/api/data) und von scripts/check-stats.mjs benutzt.

// Erlaubte Anbieter: nur https, nur diese Hosts und Pfade (also keine Suchmaschinen).
// Neue Anbieter hier ergänzen und in public/index.html (LIVE_OK) nachziehen.
export const LIVE_PROVIDERS = [
  {
    name: 'SPORT1',
    // z. B. https://www.sport1.de/daten/darts-sport/pdc-darts-wm/live-ticker/sr:sport_event:77222424/ticker
    re: /^https:\/\/www\.sport1\.de\/daten\/darts-sport\/pdc-darts-wm\/live-ticker\/sr:sport_event:(\d+)(\/(ticker|spieltag|uebersicht))?$/,
  },
  {
    name: 'PDC',
    // z. B. https://www.pdc.tv/matches/518573
    re: /^https:\/\/www\.pdc\.tv\/matches\/(\d+)$/,
  },
];
// Ersatz, wenn für eine Partie (noch) kein Link eingetragen ist: alle Darts-Partien des Tages
export const LIVE_FALLBACK = 'https://www.sport1.de/live/darts-sport';

export const liveProvider = (u) => (typeof u === 'string' && LIVE_PROVIDERS.find((p) => p.re.test(u))) || null;
export const isLiveUrl = (u) => liveProvider(u) !== null;
// Eindeutiger Schlüssel „Anbieter:Nummer“, um doppelt eingetragene Links zu erkennen
export const liveKey = (u) => {
  const p = liveProvider(u);
  return p ? `${p.name}:${u.match(p.re)[1]}` : null;
};

// Vorrang wie überall: base.json < stats.json. Ungültige Adressen werden verworfen.
export function mergeLive(...layers) {
  const out = {};
  for (const layer of layers) {
    for (const [id, u] of Object.entries(layer || {})) if (isLiveUrl(u)) out[id] = u;
  }
  return out;
}
