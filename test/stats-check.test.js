// Tests für die Prüfregeln von stats.json (top180, null statt 0): node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkStats } from '../src/stats-check.js';

const base = JSON.parse(readFileSync(new URL('../data/base.json', import.meta.url)));
const realStats = JSON.parse(readFileSync(new URL('../data/stats.json', import.meta.url)));
// Fester „heute“-Zeitpunkt, damit die Tests nicht vom Datum abhängen
const now = Date.parse('2026-12-20T12:00:00Z');
const empty = { results: {}, order: {}, times: {}, live: {}, nine: [], news: [] };
const check = (extra) => checkStats(base, { ...empty, ...extra }, { now });
const has = (errors, text) => errors.some((e) => e.includes(text));

test('echte stats.json besteht die Prüfung', () => {
  assert.deepEqual(checkStats(base, realStats), []);
});

test('null-Regel: unbekannte Einzelwerte erlaubt, aber nicht beide und nicht bei Sätzen', () => {
  assert.deepEqual(check({ results: { '1-62': { s: [3, 2], hc: [155, null], avg: [null, 93.94], t: [0, null] } } }), []);
  assert.ok(has(check({ results: { '1-62': { s: [3, 2], hc: [null, null] } } }), '1-62.hc: beide Werte unbekannt'));
  assert.ok(has(check({ results: { '1-62': { s: [3, null] } } }), '1-62.s: muss [Zahl, Zahl] sein'));
  assert.ok(has(check({ results: { '1-62': { s: [3, 2], t: [6, 'x'] } } }), '1-62.t: muss'));
});

test('Highfinish 0 ist ein Fehler (unbekannt = null), 0 × 180 ist erlaubt', () => {
  assert.ok(has(check({ results: { '1-62': { s: [3, 2], hc: [155, 0] } } }), '1-62.hc: unplausibel'));
  assert.deepEqual(check({ results: { '1-62': { s: [3, 2], t: [4, 0] } } }), []);
  assert.ok(has(check({ results: { '1-62': { s: [3, 2], t: [6.5, 2] } } }), '1-62.t: unplausibel'));
});

const goodTop = {
  stand: '2026-12-19',
  quelle: 'https://www.pdc.tv/news/2026/december/20/world-championship-stats-update',
  gesamt: 250,
  liste: [{ n: 'Luke Littler', v: 21 }, { n: 'Max Hopp', v: 9 }],
};

test('top180: gültige Rangliste wird angenommen, auch ohne gesamt; null = leer', () => {
  assert.deepEqual(check({ top180: goodTop }), []);
  const { gesamt, ...ohne } = goodTop;
  assert.deepEqual(check({ top180: ohne }), []);
  assert.deepEqual(check({ top180: null }), []);
});

test('top180: Namen müssen in base.json stehen und dürfen nicht doppelt sein', () => {
  assert.ok(has(check({ top180: { ...goodTop, liste: [{ n: 'Luke Litler', v: 21 }] } }), '"Luke Litler" steht nicht in base.json'));
  assert.ok(has(check({ top180: { ...goodTop, liste: [{ n: 'Max Hopp', v: 9 }, { n: 'Max Hopp', v: 8 }] } }), 'steht doppelt'));
});

test('top180: Zahlen plausibel, gesamt mindestens die Summe der Liste', () => {
  for (const v of [0, 151, 7.5, '9']) {
    assert.ok(has(check({ top180: { ...goodTop, liste: [{ n: 'Max Hopp', v }] } }), 'unplausibel'), `v = ${v}`);
  }
  assert.ok(has(check({ top180: { ...goodTop, gesamt: 20 } }), 'kleiner als die Summe der Liste (30)'));
  assert.ok(has(check({ top180: { ...goodTop, liste: [] } }), 'nicht leere Liste'));
});

test('top180: Quelle nur https, Datum gültig, im Turnier und nicht in der Zukunft', () => {
  assert.ok(has(check({ top180: { ...goodTop, quelle: 'http://www.pdc.tv/news' } }), 'top180.quelle'));
  assert.ok(has(check({ top180: { ...goodTop, quelle: 'javascript:alert(1)' } }), 'top180.quelle'));
  assert.ok(has(check({ top180: { ...goodTop, stand: '2026-12-32' } }), 'kein Datum'));
  assert.ok(has(check({ top180: { ...goodTop, stand: '2026-11-30' } }), 'liegt nicht im Turnier'));
  assert.ok(has(check({ top180: { ...goodTop, stand: '2026-12-28' } }), 'liegt in der Zukunft'));
});
