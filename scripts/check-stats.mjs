// Prüft data/stats.json, bevor die Claude-Aufgabe sie hochlädt: npm run check
// Die Regeln stehen in src/stats-check.js (dort auch getestet).
import { readFileSync } from 'node:fs';
import { checkStats, summary } from '../src/stats-check.js';

const base = JSON.parse(readFileSync(new URL('../data/base.json', import.meta.url)));
const stats = JSON.parse(readFileSync(new URL('../data/stats.json', import.meta.url)));
const errors = checkStats(base, stats);

if (errors.length) { console.error('Fehler in stats.json:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log(summary(base, stats));
