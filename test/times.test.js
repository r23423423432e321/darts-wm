// Tests für Uhrzeiten je Partie: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeSessions, matchTimes } from '../src/times.js';

const base = JSON.parse(readFileSync(new URL('../data/base.json', import.meta.url)));
const iso = (s) => new Date(s).toISOString();

test('schätzt Abend-Session der 1. Runde: Beginn + 15 Min., dann stündlich', () => {
  const t = matchTimes([{ t: '2026-12-11T19:00:00Z', r: 1, m: ['1-3', '1-62', '1-1', '1-12'] }]);
  assert.deepEqual(t['1-3'], { t: iso('2026-12-11T19:15:00Z'), ca: true });
  assert.deepEqual(t['1-62'], { t: iso('2026-12-11T20:15:00Z'), ca: true });
  assert.deepEqual(t['1-1'], { t: iso('2026-12-11T21:15:00Z'), ca: true });
  assert.deepEqual(t['1-12'], { t: iso('2026-12-11T22:15:00Z'), ca: true });
});

test('angegebene Zeit gilt ohne ca. und ist Ausgangspunkt für die folgenden', () => {
  const t = matchTimes([{
    t: '2026-12-11T19:00:00Z', r: 1, m: ['1-3', '1-62', '1-1'],
    at: { '1-62': '2026-12-11T20:30:00Z' },
  }]);
  assert.deepEqual(t['1-3'], { t: iso('2026-12-11T19:15:00Z'), ca: true });
  assert.deepEqual(t['1-62'], { t: iso('2026-12-11T20:30:00Z'), ca: false });
  assert.deepEqual(t['1-1'], { t: iso('2026-12-11T21:30:00Z'), ca: true });
});

test('Finale wie alle: Sessionbeginn + 15 Min.; Halbfinals 120 Min. Abstand', () => {
  const t = matchTimes([
    { t: '2027-01-02T19:30:00Z', r: 6, m: ['6-1', '6-2'] },
    { t: '2027-01-03T20:00:00Z', r: 7, m: ['7-1'] },
  ]);
  assert.equal(t['6-1'].t, iso('2027-01-02T19:45:00Z'));
  assert.equal(t['6-2'].t, iso('2027-01-02T21:45:00Z'));
  assert.deepEqual(t['7-1'], { t: iso('2027-01-03T20:15:00Z'), ca: true }); // 21:15 Uhr deutscher Zeit
});

test('gemischte Session: Abstand richtet sich nach der Runde der Partie', () => {
  // Achtelfinale (90 Min.), danach Viertelfinale (120 Min.)
  const t = matchTimes([{ t: '2027-01-01T12:30:00Z', r: 4, m: ['4-1', '5-1', '5-2'] }]);
  assert.equal(t['4-1'].t, iso('2027-01-01T12:45:00Z'));
  assert.equal(t['5-1'].t, iso('2027-01-01T14:15:00Z'));
  assert.equal(t['5-2'].t, iso('2027-01-01T16:15:00Z'));
});

test('Raster wie PDC/Sport1: 3. Runde +15/+105/+195, Viertelfinale +15/+135', () => {
  const r3 = matchTimes([{ t: '2026-12-27T19:00:00Z', r: 3, m: ['3-1', '3-2', '3-3'] }]);
  assert.deepEqual(['3-1', '3-2', '3-3'].map((id) => r3[id].t),
    ['2026-12-27T19:15:00Z', '2026-12-27T20:45:00Z', '2026-12-27T22:15:00Z'].map(iso));
  const vf = matchTimes([{ t: '2027-01-01T19:00:00Z', r: 5, m: ['5-3', '5-4'] }]);
  assert.deepEqual(['5-3', '5-4'].map((id) => vf[id].t), ['2027-01-01T19:15:00Z', '2027-01-01T21:15:00Z'].map(iso));
});

test('jede Session aus base.json: Zeiten auf Viertelstunden, letzte Partie spätestens 3 Std. 15 Min. nach Beginn', () => {
  for (const s of base.sessions) {
    const n = s.m.length || s.n;
    // Leere Sessions mit Platzhalter-IDs der passenden Runde füllen (Position egal für die Zeit)
    const m = s.m.length ? s.m : Array.from({ length: n }, (_, i) => `${s.r}-${i + 1}`);
    const t = matchTimes([{ ...s, m }]);
    const start = Date.parse(s.t);
    for (const id of m) {
      const d = new Date(t[id].t);
      assert.equal(d.getUTCMinutes() % 15, 0, `${s.t} ${id}: ${t[id].t} liegt nicht auf einer Viertelstunde`);
    }
    const last = Date.parse(t[m[m.length - 1]].t) - start;
    assert.ok(last <= 195 * 60e3, `${s.t}: letzte Partie ${last / 60e3} Min. nach Beginn`);
  }
});

test('mergeSessions: stats.json hat Vorrang vor base.json', () => {
  const sessions = [
    { t: '2026-12-11T19:00:00Z', r: 1, m: ['1-3', '1-62'], at: { '1-3': '2026-12-11T19:10:00Z' } },
    { t: '2026-12-20T12:30:00Z', r: 2, m: [], n: 2 },
  ];
  const stats = {
    order: { '2026-12-20T12:30:00Z': ['2-1', '2-17'] },
    times: { '1-3': '2026-12-11T19:20:00Z', '2-17': '2026-12-20T14:00:00Z' },
  };
  const out = mergeSessions(sessions, stats);
  assert.deepEqual(out[0].m, ['1-3', '1-62']);
  assert.equal(out[0].at['1-3'], '2026-12-11T19:20:00Z');
  assert.deepEqual(out[1].m, ['2-1', '2-17']);
  assert.deepEqual(out[1].at, { '2-17': '2026-12-20T14:00:00Z' });
  // base.json bleibt unverändert
  assert.deepEqual(sessions[1].m, []);
  const t = matchTimes(out);
  assert.equal(t['2-1'].ca, true);
  assert.deepEqual(t['2-17'], { t: iso('2026-12-20T14:00:00Z'), ca: false });
});

test('echte base.json: jede eingeplante Partie bekommt genau eine Zeit in ihrer Session', () => {
  const sessions = mergeSessions(base.sessions, {});
  const t = matchTimes(sessions);
  const ids = sessions.flatMap((s) => s.m);
  assert.equal(new Set(ids).size, ids.length, 'keine Partie doppelt');
  assert.equal(ids.filter((id) => id.startsWith('1-')).length, 64);
  for (const s of sessions) {
    for (const id of s.m) {
      const d = Date.parse(t[id].t) - Date.parse(s.t);
      assert.ok(d >= 0 && d <= 7 * 3600e3, `${id} liegt in seiner Session`);
    }
  }
  assert.equal(t['7-1'].t, iso('2027-01-03T20:15:00Z'));
});
