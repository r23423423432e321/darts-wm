// Prüft data/stats.json, bevor die Claude-Aufgabe sie hochlädt: npm run check
import { readFileSync } from 'node:fs';
import { mergeSessions, roundOf } from '../src/times.js';
import { liveKey, isLiveUrl, LIVE_PROVIDERS } from '../src/live.js';

const base = JSON.parse(readFileSync(new URL('../data/base.json', import.meta.url)));
const stats = JSON.parse(readFileSync(new URL('../data/stats.json', import.meta.url)));
const TO_WIN = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 5, 6: 6, 7: 7 };
const errors = [];
const pair = (a) => Array.isArray(a) && a.length === 2 && a.every((x) => typeof x === 'number' && x >= 0);
// Match-ID gültig? Runde 1–7, Position 1 … 2^(7-Runde)
const validId = (id) => {
  const m = String(id).match(/^([1-7])-(\d+)$/);
  return !!m && +m[2] >= 1 && +m[2] <= 2 ** (7 - +m[1]);
};

for (const [id, res] of Object.entries(stats.results || {})) {
  const m = id.match(/^([1-7])-(\d+)$/);
  if (!m || +m[2] < 1 || +m[2] > 2 ** (7 - +m[1])) { errors.push(`${id}: ungültige Match-ID`); continue; }
  const r = +m[1];
  for (const k of ['s', 'avg', 't', 'hc']) {
    if (res[k] !== undefined && !pair(res[k])) errors.push(`${id}.${k}: muss [Zahl, Zahl] sein`);
  }
  if (res.s) {
    const [a, b] = res.s;
    if (Math.max(a, b) !== TO_WIN[r] || Math.min(a, b) >= TO_WIN[r]) errors.push(`${id}.s: ${a}:${b} passt nicht zu Runde ${r}`);
  }
  if (res.avg && res.avg.some((v) => v < 40 || v > 125)) errors.push(`${id}.avg: unplausibel`);
  if (res.hc && res.hc.some((v) => v > 170 || (v > 0 && v < 2))) errors.push(`${id}.hc: unplausibel`);
  if (res.t && res.t.some((v) => v > 40)) errors.push(`${id}.t: unplausibel`);
}
for (const n of stats.news || []) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.d) || !n.t || !n.s || !/^https:\/\//.test(n.u)) errors.push(`News unvollständig: ${JSON.stringify(n)}`);
}
if (!Array.isArray(stats.nine)) errors.push('nine muss eine Liste sein');
if (base.r1.length !== 64) errors.push('base.json: r1 muss 64 Partien haben');

// Live-Links: nur erlaubte Anbieter (https, siehe src/live.js), gültige Match-ID, kein Link doppelt
const liveAll = { ...(base.live || {}), ...(stats.live || {}) };
const allowed = LIVE_PROVIDERS.map((p) => p.name).join(', ');
for (const [src, layer] of [['base.json live', base.live || {}], ['live', stats.live || {}]]) {
  for (const [id, u] of Object.entries(layer)) {
    if (!validId(id)) errors.push(`${src}: ${id} ist keine gültige Match-ID`);
    if (!isLiveUrl(u)) errors.push(`${src}.${id}: Adresse nicht erlaubt (nur ${allowed}, siehe src/live.js): ${u}`);
  }
}
const seenLive = new Map();
for (const [id, u] of Object.entries(liveAll)) {
  const k = liveKey(u);
  if (!k) continue;
  if (seenLive.has(k)) errors.push(`live: ${k} steht bei ${seenLive.get(k)} und ${id}`);
  else seenLive.set(k, id);
}

// Spielfolge (order) und Uhrzeiten (times, base.json: at)
const isoUtc = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/.test(v) && !Number.isNaN(Date.parse(v));
const byStart = new Map(base.sessions.map((s) => [s.t, s]));

for (const [t, ids] of Object.entries(stats.order || {})) {
  const s = byStart.get(t);
  if (!s) { errors.push(`order: keine Session beginnt um ${t}`); continue; }
  if (!Array.isArray(ids)) { errors.push(`order[${t}]: muss eine Liste sein`); continue; }
  // Gemischte Sessions (mit lbl, z. B. „3. Runde und Achtelfinale“) dürfen auch die nächste Runde enthalten
  const okRounds = s.lbl ? [s.r, s.r + 1] : [s.r];
  for (const id of ids) {
    if (!validId(id)) errors.push(`order[${t}]: ${id} ist keine gültige Match-ID`);
    else if (!okRounds.includes(roundOf(id))) errors.push(`order[${t}]: ${id} passt nicht zur Runde der Session`);
  }
  const n = s.n ?? s.m.length;
  if (ids.length !== n) errors.push(`order[${t}]: ${ids.length} Partien, erwartet ${n}`);
}

const sessions = mergeSessions(base.sessions, stats);
const where = new Map();
for (const s of sessions) {
  for (const id of s.m) {
    if (where.has(id)) errors.push(`${id} steht in zwei Sessions (${where.get(id).t} und ${s.t})`);
    else where.set(id, s);
  }
}
const checkTime = (src, id, v) => {
  if (!validId(id)) return errors.push(`${src}: ${id} ist keine gültige Match-ID`);
  if (!isoUtc(v)) return errors.push(`${src}.${id}: "${v}" ist keine UTC-Zeit wie 2026-12-11T19:15:00Z`);
  const s = where.get(id);
  if (!s) return errors.push(`${src}.${id}: Partie steht in keiner Session (erst Spielfolge eintragen)`);
  const d = Date.parse(v) - Date.parse(s.t);
  if (d < 0 || d > 7 * 3600e3) errors.push(`${src}.${id}: ${v} liegt nicht in der Session ab ${s.t} (bis 7 Std. danach)`);
};
for (const [id, v] of Object.entries(stats.times || {})) checkTime('times', id, v);
for (const s of base.sessions) {
  for (const [id, v] of Object.entries(s.at || {})) {
    if (!(s.m || []).includes(id)) errors.push(`base.json at.${id}: Partie gehört nicht zur Session ${s.t}`);
    else checkTime('base.json at', id, v);
  }
}

if (errors.length) { console.error('Fehler in stats.json:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log(`stats.json ok: ${Object.keys(stats.results || {}).length} Partien, ${(stats.news || []).length} News, `
  + `${Object.keys(liveAll).length} Live-Links, `
  + `${Object.keys(stats.order || {}).length} Spielfolgen, ${Object.keys(stats.times || {}).length} Uhrzeiten`);
