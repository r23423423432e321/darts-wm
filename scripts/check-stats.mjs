// Prüft data/stats.json, bevor die Claude-Aufgabe sie hochlädt: npm run check
import { readFileSync } from 'node:fs';

const base = JSON.parse(readFileSync(new URL('../data/base.json', import.meta.url)));
const stats = JSON.parse(readFileSync(new URL('../data/stats.json', import.meta.url)));
const TO_WIN = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 5, 6: 6, 7: 7 };
const errors = [];
const pair = (a) => Array.isArray(a) && a.length === 2 && a.every((x) => typeof x === 'number' && x >= 0);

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

if (errors.length) { console.error('Fehler in stats.json:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log(`stats.json ok: ${Object.keys(stats.results || {}).length} Partien, ${(stats.news || []).length} News`);
