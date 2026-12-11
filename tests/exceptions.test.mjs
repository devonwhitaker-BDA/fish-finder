import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { normName, matchEntries, evaluate, sanctuaryActive } from '../js/exceptions.js';
import { seasonStatus } from '../js/regs.js';

const sample = {
  entries: [
    {
      section: 'waterbody',
      waterbody: 'Lake Simcoe, Lake Couchiching, Green River, Trent Canal System and their tributaries - ...',
      names: ['Lake Simcoe', 'Lake Couchiching', 'Green River', 'Trent Canal System'],
      rules: [
        { text: 'Muskellunge - closed all year', species: ['muskellunge'], type: 'season', dates: 'closed all year' },
        { text: 'Lake whitefish - S-2 and C-1', species: ['lake_whitefish'], type: 'limits', dates: null },
      ],
    },
    {
      section: 'sanctuary',
      waterbody: 'Talbot River and tributaries - ...',
      names: ['Talbot River'],
      rules: [{ text: 'Fish sanctuary - No fishing - March 1 to Friday before second Saturday in May', species: ['all'], type: 'sanctuary', dates: 'March 1 to Friday before second Saturday in May' }],
    },
  ],
};

test('name normalisation', () => {
  assert.equal(normName('Lake  Simcoe.'), 'lake simcoe');
  assert.equal(normName("Couchiching (Lake)"), 'couchiching');
  assert.equal(normName('Lac Nipissing'), 'nipissing');
});

test('matching by any lake name', () => {
  assert.equal(matchEntries(sample, ['Lake Simcoe']).length, 1);
  assert.equal(matchEntries(sample, ['lake couchiching']).length, 1);
  assert.equal(matchEntries(sample, ['Rice Lake']).length, 0);
});

test('lake rule overrides season for that species only', () => {
  const m = matchEntries(sample, ['Lake Simcoe']);
  assert.equal(evaluate(m, 'muskellunge').season.status, 'closed');
  assert.equal(evaluate(m, 'walleye').season, null);
  assert.deepEqual(evaluate(m, 'lake_whitefish').limits, ['Lake whitefish - S-2 and C-1']);
});

test('sanctuary periods', () => {
  const d = 'March 1 to Friday before second Saturday in May';
  assert.equal(sanctuaryActive(d, new Date(2026, 3, 1)), true);
  assert.equal(sanctuaryActive(d, new Date(2026, 6, 1)), false);
  const m = matchEntries(sample, ['Talbot River']);
  assert.equal(evaluate(m, 'walleye', new Date(2026, 3, 1)).sanctuaryNow.length, 1);
});

// Every transcribed zone file: valid shape, and every season/sanctuary date parses.
const dir = new URL('../data/exceptions/', import.meta.url);
const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^fmz-\d+\.json$/.test(f)) : [];

test('zone exception files are valid and their dates parse', () => {
  const problems = [];
  for (const f of files) {
    const data = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    assert.ok(Array.isArray(data.entries), `${f}: entries`);
    for (const e of data.entries) {
      assert.ok(Array.isArray(e.names), `${f}: names must be an array: ${e.waterbody}`);
      assert.ok(e.waterbody, `${f}: entry without waterbody text`);
      for (const r of e.rules || []) {
        if (!['season', 'sanctuary'].includes(r.type) || !r.dates) continue;
        const ok = r.type === 'season'
          ? seasonStatus(r.dates, new Date(2026, 6, 15)).status !== 'unknown'
          : sanctuaryActive(r.dates, new Date(2026, 6, 15)) !== null;
        if (!ok) problems.push(`${f}: "${r.dates}"  <-  ${r.text}`);
      }
    }
  }
  assert.deepEqual(problems, [], `Unparsed dates:\n${problems.join('\n')}`);
});
