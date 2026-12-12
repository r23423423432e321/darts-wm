// Cloudflare Worker: liefert die Webseite aus, stellt /api/data bereit und
// holt per Zeitplan (Cron) neue Ergebnisse aus Wikipedia.
// Zusätzlich liest er data/stats.json aus deinem GitHub-Repository: Diese
// Datei pflegt eine Claude-Aufgabe (180er, Highfinishes, Neun-Darter, News).
import base from '../data/base.json';
import { extractResults } from './parse.js';
import { mergeSessions, matchTimes } from './times.js';
import { mergeLive, LIVE_FALLBACK } from './live.js';
import { mergeResults } from './merge.js';

// Sätze zum Sieg je Runde: 1./2. Runde Bo5, 3. Runde/AF Bo7, VF Bo9, HF Bo11, F Bo13
const TO_WIN = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 5, 6: 6, 7: 7 };

// Baut den Turnierbaum aus den bekannten Ergebnissen (results) und gibt alle
// Partien zurück, deren beide Spieler feststehen und die Wikipedia noch nicht
// geliefert hat (skip). So ergänzt Wikipedia z. B. Averages auch bei Partien,
// die die Claude-Aufgabe schon eingetragen hat.
export function openMatches(results, skip = {}) {
  const winner = {};
  const open = [];
  for (let r = 1; r <= 7; r++) {
    for (let k = 1; k <= 2 ** (7 - r); k++) {
      const id = `${r}-${k}`;
      const p = r === 1
        ? base.r1[k - 1].map((x) => x[0])
        : [winner[`${r - 1}-${2 * k - 1}`], winner[`${r - 1}-${2 * k}`]];
      const res = results[id];
      winner[id] = res && (res.s || res.w != null)
        ? p[res.w ?? (res.s[0] > res.s[1] ? 0 : 1)] ?? null
        : null;
      if (p[0] && p[1] && !skip[id]) open.push({ id, r, a: p[0], b: p[1] });
    }
  }
  return open;
}

// stats.json von GitHub holen (Cloudflare speichert sie 2 Minuten zwischen)
async function loadStats(env) {
  if (!env.STATS_URL) return {};
  try {
    const r = await fetch(env.STATS_URL, { cf: { cacheTtl: 120, cacheEverything: true } });
    return r.ok ? await r.json() : {};
  } catch {
    return {};
  }
}

// Alle Quellen zusammenführen. Vorrang (von schwach nach stark):
// base.json < stats.json (Claude-Aufgabe) < Wikipedia (automatisch) < manual (von Hand)
// Felder werden einzeln gemischt (Wikipedia liefert s/avg, die Claude-Aufgabe t/hc),
// avg/t/hc sogar Wert für Wert, damit null nie einen bekannten Wert verdrängt (src/merge.js).
async function loadAll(env) {
  const [auto, manual, stats] = await Promise.all([
    env.WM.get('results', 'json'),
    env.WM.get('manual', 'json'),
    loadStats(env),
  ]);
  const all = mergeResults([base.results, stats.results, auto, manual]);
  return { auto: auto || {}, manual: manual || {}, all, stats };
}

const uniqBy = (arr, key) => [...new Map(arr.map((x) => [key(x), x])).values()];

export async function update(env) {
  const { auto, manual, all } = await loadAll(env);
  const url = 'https://en.wikipedia.org/w/api.php?action=parse&prop=text'
    + '&format=json&formatversion=2&redirects=1&page=' + encodeURIComponent(env.WIKI_TITLE);
  const r = await fetch(url, { headers: { 'User-Agent': env.USER_AGENT } });
  if (!r.ok) throw new Error('Wikipedia antwortet mit ' + r.status);
  const j = await r.json();
  const html = j.parse?.text;
  if (!html) throw new Error('Artikel nicht gefunden: ' + (j.error?.info || env.WIKI_TITLE));

  // Mehrere Durchgänge: Ergebnisse der 1. Runde machen Paarungen der 2. Runde bekannt usw.
  const added = {};
  for (let pass = 0; pass < 7; pass++) {
    const found = extractResults(html, openMatches(all, { ...auto, ...manual, ...added }), TO_WIN);
    if (!Object.keys(found).length) break;
    Object.assign(added, found);
    for (const [id, res] of Object.entries(found)) all[id] = { ...all[id], ...res };
  }
  const n = Object.keys(added).length;
  if (n) {
    // KV nur bei Änderungen beschreiben: schont das Schreiblimit
    await env.WM.put('results', JSON.stringify({ ...auto, ...added }));
    await env.WM.put('updated', new Date().toISOString());
  }
  return { neu: n, ids: Object.keys(added) };
}

// Nur während der Sessions abrufen (15 Min. vorher bis 7 Std. nach Beginn)
const inSession = (now) => base.sessions.some((s) => {
  const t = Date.parse(s.t);
  return now >= t - 15 * 60e3 && now <= t + 7 * 3600e3;
});

export default {
  async scheduled(event, env, ctx) {
    if (!inSession(Date.now())) return;
    ctx.waitUntil(update(env).then(
      (x) => console.log('Update', JSON.stringify(x)),
      (e) => console.error('Update fehlgeschlagen:', e.message),
    ));
  },

  async fetch(req, env) {
    const url = new URL(req.url);

    if (url.pathname === '/api/data') {
      const [{ all, stats }, updated] = await Promise.all([loadAll(env), env.WM.get('updated')]);
      const stamps = [updated, stats.updated, base.updated].filter(Boolean).sort();
      // Spielfolge und Uhrzeiten: base.json < stats.json; fehlende Zeiten werden geschätzt
      const sessions = mergeSessions(base.sessions, stats);
      return Response.json({
        ...base,
        sessions,
        times: matchTimes(sessions),
        // Live-Link je Partie (SPORT1, PDC): base.json < stats.json; sonst SPORT1-Tagesübersicht
        live: mergeLive(base.live, stats.live),
        liveFallback: LIVE_FALLBACK,
        results: all,
        updated: stamps[stamps.length - 1],
        // 180er-Rangliste des Turniers (z. B. PDC „Stats Update“), von der Claude-Aufgabe gepflegt
        top180: stats.top180 && Array.isArray(stats.top180.liste) ? stats.top180 : null,
        nine: uniqBy([...(base.nine || []), ...(stats.nine || [])], (x) => x),
        news: uniqBy([...(stats.news || []), ...(base.news || [])], (x) => x.u)
          .sort((a, b) => b.d.localeCompare(a.d)).slice(0, 40),
      }, { headers: { 'Cache-Control': 'public, max-age=30' } });
    }

    // Abruf von Hand anstoßen: /api/refresh?key=DEIN_SCHLÜSSEL
    if (url.pathname === '/api/refresh') {
      if (!env.REFRESH_KEY || url.searchParams.get('key') !== env.REFRESH_KEY) {
        return new Response('Nicht erlaubt', { status: 403 });
      }
      try { return Response.json(await update(env)); }
      catch (e) { return Response.json({ fehler: e.message }, { status: 502 }); }
    }

    return env.ASSETS.fetch(req);
  },
};
