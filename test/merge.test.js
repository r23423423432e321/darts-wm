// Tests für das Zusammenführen der Ergebnisse aus allen Quellen: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeResults } from '../src/merge.js';

test('null einer stärkeren Quelle verdrängt keinen bekannten Wert', () => {
  const all = mergeResults([{ '1-62': { s: [3, 2], hc: [155, null] } }, { '1-62': { hc: [null, 120] } }]);
  assert.deepEqual(all['1-62'].hc, [155, 120]);
});

test('bekannter Wert einer stärkeren Quelle gewinnt', () => {
  const all = mergeResults([{ '1-1': { s: [3, 0], t: [5, 2] } }, { '1-1': { t: [6, null] } }]);
  assert.deepEqual(all['1-1'].t, [6, 2]);
});

test('Felder einzeln: avg von Wikipedia, t und hc von der Claude-Aufgabe bleiben erhalten', () => {
  const stats = { '1-3': { s: [3, 1], t: [4, 3], hc: [121, null] } };
  const wiki = { '1-3': { s: [3, 1], avg: [96.96, 91.54] } };
  assert.deepEqual(mergeResults([{}, stats, wiki, {}])['1-3'], { s: [3, 1], t: [4, 3], hc: [121, null], avg: [96.96, 91.54] });
});

test('manual korrigiert das Satzergebnis vollständig, ein fehlendes Feld bleibt erhalten', () => {
  const all = mergeResults([{ '1-12': { s: [3, 1], hc: [100, null] } }, { '1-12': { s: [3, 0], hc: null } }]);
  assert.deepEqual(all['1-12'], { s: [3, 0], hc: [100, null] });
});

test('Partien ohne Ergebnis fallen weg, Walkover bleibt', () => {
  const all = mergeResults([{ '1-5': { t: [3, 2] }, '1-6': { w: 1 } }, undefined, null]);
  assert.deepEqual(Object.keys(all), ['1-6']);
});
