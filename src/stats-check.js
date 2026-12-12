// Prüfregeln für data/stats.json. Genutzt von `npm run check` (scripts/check-stats.mjs)
// und den Tests (test/stats-check.test.js).
import { mergeSessions, roundOf } from './times.js';
import { liveKey, isLiveUrl, LIVE_PROVIDERS } from './live.js';

// Sätze zum Sieg je Runde: 1./2. Runde Bo5, 3. Runde/AF Bo7, VF Bo9, HF Bo11, F Bo13
export const TO_WIN = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 5, 6: 6, 7: 7 };

// Match-ID gültig? Runde 1–7, Position 1 … 2^(7-Runde)
export const validId = (id) => {
  const m = String(id).match(/^([1-7])-(\d+)$/);
  return !!m && +m[2] >= 1 && +m[2] <= 2 ** (7 - +m[1]);
};

// Alle Spielernamen der Auslosung (base.json → r1)
export const playerNames = (base) => new Set(base.r1.flat().map((p) => p[0]));

const isNum = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
// Sätze: immer zwei Zahlen
const pair = (a) => Array.isArray(a) && a.length === 2 && a.every(isNum);
// avg, t, hc: zwei Werte, unbekannte als null; mindestens einer muss bekannt sein
const pairOrNull = (a) => Array.isArray(a) && a.length === 2 && a.every((x) => x === null || isNum(x));
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const isHttps = (u) => {
  try { return new URL(u).protocol === 'https:'; } catch { return false; }
};
const isoUtc = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/.test(v) && !Number.isNaN(Date.parse(v));

function checkResults(stats, errors) {
  for (const [id, res] of Object.entries(stats.results || {})) {
    if (!validId(id)) { errors.push(`${id}: ungültige Match-ID`); continue; }
    const r = roundOf(id);
    if (res.s !== undefined && !pair(res.s)) errors.push(`${id}.s: muss [Zahl, Zahl] sein`);
    for (const k of ['avg', 't', 'hc']) {
      if (res[k] === undefined) continue;
      if (!pairOrNull(res[k])) { errors.push(`${id}.${k}: muss [Zahl oder null, Zahl oder null] sein`); continue; }
      if (res[k].every((v) => v === null)) errors.push(`${id}.${k}: beide Werte unbekannt – Feld dann weglassen`);
    }
    if (pair(res.s)) {
      const [a, b] = res.s;
      if (Math.max(a, b) !== TO_WIN[r] || Math.min(a, b) >= TO_WIN[r]) errors.push(`${id}.s: ${a}:${b} passt nicht zu Runde ${r}`);
    }
    const known = (k) => (pairOrNull(res[k]) ? res[k].filter((v) => v !== null) : []);
    if (known('avg').some((v) => v < 40 || v > 125)) errors.push(`${id}.avg: unplausibel`);
    // Highfinish 0 gibt es nicht: unbekannt = null
    if (known('hc').some((v) => v < 2 || v > 170)) errors.push(`${id}.hc: unplausibel (2–170, unbekannt = null)`);
    if (known('t').some((v) => !Number.isInteger(v) || v > 40)) errors.push(`${id}.t: unplausibel (ganze Zahl 0–40)`);
  }
}

// 180er-Rangliste des Turniers (z. B. PDC „Stats Update“)
function checkTop180(base, stats, errors, now) {
  const x = stats.top180;
  if (x === undefined || x === null) return;
  if (typeof x !== 'object' || Array.isArray(x)) { errors.push('top180: muss ein Objekt sein'); return; }
  const first = Date.parse(base.sessions[0].t.slice(0, 10));
  const last = Date.parse(base.sessions[base.sessions.length - 1].t.slice(0, 10)) + 86400e3;
  if (!isDay(x.stand)) errors.push(`top180.stand: "${x.stand}" ist kein Datum wie 2026-12-12`);
  else {
    const d = Date.parse(x.stand);
    if (d < first || d > last) errors.push(`top180.stand: ${x.stand} liegt nicht im Turnier`);
    if (d > now + 86400e3) errors.push(`top180.stand: ${x.stand} liegt in der Zukunft`);
  }
  if (!isHttps(x.quelle)) errors.push(`top180.quelle: muss eine https-Adresse sein`);
  if (!Array.isArray(x.liste) || !x.liste.length) { errors.push('top180.liste: muss eine nicht leere Liste sein'); return; }
  const names = playerNames(base);
  const seen = new Set();
  let sum = 0;
  for (const e of x.liste) {
    const n = e && e.n;
    if (!names.has(n)) errors.push(`top180.liste: "${n}" steht nicht in base.json (Schreibweise wie dort)`);
    if (seen.has(n)) errors.push(`top180.liste: "${n}" steht doppelt`);
    seen.add(n);
    if (!(Number.isInteger(e && e.v) && e.v >= 1 && e.v <= 150)) errors.push(`top180.liste: ${n}: ${e && e.v} ist unplausibel (ganze Zahl 1–150)`);
    else sum += e.v;
  }
  if (x.gesamt !== undefined) {
    if (!(Number.isInteger(x.gesamt) && x.gesamt >= 1 && x.gesamt <= 3000)) errors.push(`top180.gesamt: ${x.gesamt} ist unplausibel`);
    else if (x.gesamt < sum) errors.push(`top180.gesamt: ${x.gesamt} ist kleiner als die Summe der Liste (${sum})`);
  }
}

function checkLive(base, stats, errors) {
  // nur erlaubte Anbieter (https, siehe src/live.js), gültige Match-ID, kein Link doppelt
  const allowed = LIVE_PROVIDERS.map((p) => p.name).join(', ');
  for (const [src, layer] of [['base.json live', base.live || {}], ['live', stats.live || {}]]) {
    for (const [id, u] of Object.entries(layer)) {
      if (!validId(id)) errors.push(`${src}: ${id} ist keine gültige Match-ID`);
      if (!isLiveUrl(u)) errors.push(`${src}.${id}: Adresse nicht erlaubt (nur ${allowed}, siehe src/live.js): ${u}`);
    }
  }
  const seen = new Map();
  for (const [id, u] of Object.entries({ ...(base.live || {}), ...(stats.live || {}) })) {
    const k = liveKey(u);
    if (!k) continue;
    if (seen.has(k)) errors.push(`live: ${k} steht bei ${seen.get(k)} und ${id}`);
    else seen.set(k, id);
  }
}

function checkOrderTimes(base, stats, errors) {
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
  const where = new Map();
  for (const s of mergeSessions(base.sessions, stats)) {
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
}

// Gibt die Liste der Fehler zurück (leer = alles in Ordnung)
export function checkStats(base, stats, { now = Date.now() } = {}) {
  const errors = [];
  checkResults(stats, errors);
  for (const n of stats.news || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.d) || !n.t || !n.s || !/^https:\/\//.test(n.u)) errors.push(`News unvollständig: ${JSON.stringify(n)}`);
  }
  if (!Array.isArray(stats.nine)) errors.push('nine muss eine Liste sein');
  if (base.r1.length !== 64) errors.push('base.json: r1 muss 64 Partien haben');
  checkTop180(base, stats, errors, now);
  checkLive(base, stats, errors);
  checkOrderTimes(base, stats, errors);
  return errors;
}

export function summary(base, stats) {
  const live = Object.keys({ ...(base.live || {}), ...(stats.live || {}) }).length;
  const top = stats.top180 && Array.isArray(stats.top180.liste) ? stats.top180.liste.length : 0;
  return `stats.json ok: ${Object.keys(stats.results || {}).length} Partien, ${(stats.news || []).length} News, `
    + `${live} Live-Links, ${Object.keys(stats.order || {}).length} Spielfolgen, `
    + `${Object.keys(stats.times || {}).length} Uhrzeiten, 180er-Rangliste: ${top ? `${top} Spieler (Stand ${stats.top180.stand})` : 'leer'}`;
}
