// Test für den Parser: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractResults, norm } from '../src/parse.js';

const TO_WIN = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 5, 6: 6, 7: 7 };

// So ähnlich sehen die Session-Tabellen im Wikipedia-Artikel aus
const html = `
<table class="wikitable">
<tr><th>No.</th><th>Round</th><th>Player 1</th><th>Score</th><th>Player 2</th></tr>
<tr><td>01</td><td>1</td><td><a href="#">Joe Cullen</a> <span>94.12</span></td><td>3–1</td><td>Tommy Morris 88.30</td></tr>
<tr><td>02</td><td>1</td><td>Greg Ritchie 92.10</td><td>3&#8211;1</td><td>Max Hopp 89.50</td></tr>
<tr><td>03</td><td>1</td><td>Luke Littler 104.60</td><td>2–1</td><td>Christian Kist 90.20</td></tr>
<tr><td>04</td><td>1</td><td>Jesús Salate</td><td>3–0</td><td>Jermaine Wattimena</td></tr>
</table>`;

const open = [
  { id: '1-3', r: 1, a: 'Joe Cullen', b: 'Tommy Morris' },
  { id: '1-62', r: 1, a: 'Max Hopp', b: 'Greg Ritchie' },
  { id: '1-1', r: 1, a: 'Luke Littler', b: 'Christian Kist' },
  { id: '1-23', r: 1, a: 'Jermaine Wattimena', b: 'Jesus Salate' },
];

test('liest Ergebnisse und Averages in Baum-Reihenfolge', () => {
  const r = extractResults(html, open, TO_WIN);
  assert.deepEqual(r['1-3'], { s: [3, 1], avg: [94.12, 88.3] });
  // In der Tabelle steht Ritchie links: Ergebnis muss gedreht werden
  assert.deepEqual(r['1-62'], { s: [1, 3], avg: [89.5, 92.1] });
  // Akzente egal, kein Average vorhanden
  assert.deepEqual(r['1-23'], { s: [0, 3] });
});

test('ignoriert laufende Spiele (2–1 im Best of 5)', () => {
  const r = extractResults(html, open, TO_WIN);
  assert.equal(r['1-1'], undefined);
});

test('norm entfernt Akzente', () => {
  assert.equal(norm('Jesús  Salate'), 'jesus salate');
});
