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

test('coordinates in a rule keep same-named lakes apart', async () => {
  const { parseCoords, anchorCoord } = await import('../js/exceptions.js');
  const [c] = parseCoords("Round Lake (46°46’34”N., 79°18’56”W.)");
  assert.ok(Math.abs(c.lat - 46.776) < 0.001 && Math.abs(c.lon + 79.316) < 0.001);
  assert.equal(anchorCoord({ waterbody: "Lake Simcoe, Lake Couchiching (44°39'51\" N, 79°22'34\" W)" }), null);
  const data = { entries: [
    { section: 'bait', waterbody: "Long Lake (45°49'48″N, 79°15'33″W)", names: ['Long Lake'], rules: [] },
    { section: 'bait', waterbody: "Long Lake (45°51'04″N, 79°11'23″W)", names: ['Long Lake'], rules: [] },
    { section: 'species', waterbody: 'Long Lake - Bruton Township', names: ['Long Lake'], rules: [] },
  ] };
  // At the first Long Lake: its own bait rule and the uncoordinated entry, not the other Long Lake 6 km away.
  const here = matchEntries(data, ['Long Lake'], { lat: 45.8300, lon: -79.2592, areaHa: 40 });
  assert.deepEqual(here.map((e) => e.waterbody.slice(0, 22)), ["Long Lake (45°49'48″N,", 'Long Lake - Bruton Tow']);
  // A Long Lake far away gets neither bait rule.
  assert.equal(matchEntries(data, ['Long Lake'], { lat: 44.0, lon: -77.0, areaHa: 40 }).length, 1);
  // Without a location, name matching alone (all three).
  assert.equal(matchEntries(data, ['Long Lake']).length, 3);
});

test('every bait entry has a gear rule for all species', async () => {
  const fs = await import('node:fs');
  for (const z of [5, 6, 7, 8, 10, 11, 15]) {
    const d = JSON.parse(fs.readFileSync(new URL(`../data/exceptions/fmz-${z}.json`, import.meta.url)));
    const bait = d.entries.filter((e) => e.section === 'bait');
    assert.ok(bait.length, `fmz-${z} has bait entries`);
    for (const e of bait) assert.ok(e.rules.every((r) => r.type === 'gear' && r.species.includes('all')), e.waterbody);
  }
});
