import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDateExpr, seasonStatus, summarizeLimits } from '../js/regs.js';

const regs = JSON.parse(readFileSync(new URL('../data/regulations.json', import.meta.url)));

test('every season string in the data parses', () => {
  for (const [zone, z] of Object.entries(regs.zones)) {
    for (const [key, sp] of Object.entries(z.species)) {
      const r = seasonStatus(sp.season, new Date(2026, 6, 15));
      assert.notEqual(r.status, 'unknown', `FMZ ${zone} ${key}: "${sp.season}"`);
    }
  }
});

test('2026 calendar dates', () => {
  assert.equal(parseDateExpr('second Saturday in May', 2026).toDateString(), new Date(2026, 4, 9).toDateString());
  assert.equal(parseDateExpr('third Saturday in May', 2026).toDateString(), new Date(2026, 4, 16).toDateString());
  assert.equal(parseDateExpr('fourth Saturday in June', 2026).toDateString(), new Date(2026, 5, 27).toDateString());
  assert.equal(parseDateExpr('Labour Day', 2026).toDateString(), new Date(2026, 8, 7).toDateString());
  assert.equal(parseDateExpr('Friday before third Saturday in May', 2026).toDateString(), new Date(2026, 4, 15).toDateString());
});

test('FMZ 16 walleye open/closed', () => {
  const s = regs.zones['16'].species.walleye.season;
  assert.equal(seasonStatus(s, new Date(2026, 3, 1)).status, 'closed');
  assert.equal(seasonStatus(s, new Date(2026, 4, 9)).status, 'open');
  assert.equal(seasonStatus(s, new Date(2026, 11, 11)).status, 'open');
});

test('FMZ 20 bass catch-and-release period', () => {
  const s = regs.zones['20'].species.smallmouth_bass.season;
  assert.equal(seasonStatus(s, new Date(2026, 2, 1)).status, 'release');
  assert.equal(seasonStatus(s, new Date(2026, 5, 1)).status, 'closed');
});

test('limit summary', () => {
  const r = summarizeLimits('S-4 and C-2; not more than 1 greater than 46 centimetres');
  assert.equal(r.sport, 4); assert.equal(r.conservation, 2);
  assert.deepEqual(r.notes, ['not more than 1 greater than 46 centimetres']);
});

test('holiday-relative dates', () => {
  assert.equal(parseDateExpr('the day after Labour Day', 2026).toDateString(), new Date(2026, 8, 8).toDateString());
  assert.equal(parseDateExpr('Friday before Family Day (Ontario)', 2026).toDateString(), new Date(2026, 1, 13).toDateString());
  assert.equal(parseDateExpr('Friday after the second Saturday in May', 2026).toDateString(), new Date(2026, 4, 15).toDateString());
  assert.equal(parseDateExpr('last day in February', 2026).toDateString(), new Date(2026, 1, 28).toDateString());
});
