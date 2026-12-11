// Tests für die Live-Links (SPORT1, PDC): node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isLiveUrl, liveKey, mergeLive } from '../src/live.js';

const base = JSON.parse(readFileSync(new URL('../data/base.json', import.meta.url)));
const T = (n) => `https://www.sport1.de/daten/darts-sport/pdc-darts-wm/live-ticker/sr:sport_event:${n}/ticker`;
const P = (n) => `https://www.pdc.tv/matches/${n}`;

test('erlaubt: SPORT1-Liveticker der Darts-WM und PDC-Spielseiten', () => {
  assert.ok(isLiveUrl(T(77222424)));
  assert.ok(isLiveUrl('https://www.sport1.de/daten/darts-sport/pdc-darts-wm/live-ticker/sr:sport_event:77222464/spieltag'));
  assert.ok(isLiveUrl(P(518573)));
});

test('abgelehnt: http, Suchmaschinen, fremde Wettbewerbe, Täuschungs-Adressen', () => {
  for (const u of [
    'http://www.sport1.de/daten/darts-sport/pdc-darts-wm/live-ticker/sr:sport_event:1/ticker',
    'http://www.pdc.tv/matches/1',
    'https://www.google.com/search?q=darts+wm+live',
    'https://www.bing.com/search?q=darts',
    'https://duckduckgo.com/?q=darts',
    'https://www.sport1.de/daten/darts-sport/bahrain-darts-masters/live-ticker/sr:sport_event:1/ticker',
    'https://www.sport1.de.example.com/daten/darts-sport/pdc-darts-wm/live-ticker/sr:sport_event:1/ticker',
    'https://www.pdc.tv.example.com/matches/1',
    'https://www.pdc.tv/matches/1?redirect=https://example.com',
    'https://www.pdc.tv/news/2026/december/11/day-one',
    null,
  ]) assert.ok(!isLiveUrl(u), String(u));
});

test('liveKey unterscheidet Anbieter, damit gleiche Nummern nicht kollidieren', () => {
  assert.equal(liveKey(T(5)), 'SPORT1:5');
  assert.equal(liveKey(P(5)), 'PDC:5');
  assert.equal(liveKey('https://www.google.com/'), null);
});

test('mergeLive: stats.json hat Vorrang, ungültige Adressen fallen weg', () => {
  const out = mergeLive(
    { '1-1': T(1), '1-2': T(2) },
    { '1-2': P(22), '2-1': T(3), '2-2': 'https://www.google.com/search?q=x' },
  );
  assert.deepEqual(out, { '1-1': T(1), '1-2': P(22), '2-1': T(3) });
});

test('base.json: Link für alle 64 Partien der 1. Runde, keiner doppelt', () => {
  const ids = Object.keys(base.live);
  assert.equal(ids.length, 64);
  for (let k = 1; k <= 64; k++) assert.ok(isLiveUrl(base.live[`1-${k}`]), `1-${k}`);
  assert.equal(new Set(Object.values(base.live).map(liveKey)).size, 64);
});

test('base.json: Stichproben stimmen mit SPORT1 überein', () => {
  assert.equal(base.live['1-3'], T(77222424)); // Cullen – Morris
  assert.equal(base.live['1-62'], T(77222280)); // Hopp – Ritchie
  assert.equal(base.live['1-1'], T(77222414)); // Littler – Kist
  const woodhouse = base.r1.findIndex((p) => p.some((x) => x[0] === 'Luke Woodhouse')) + 1;
  assert.equal(base.live[`1-${woodhouse}`], T(77222464)); // Woodhouse – Robb
});
