import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSpots } from '../js/spots.js';
import { speciesById, guessSeason } from '../js/species.js';

// Synthetic lake: parallel east-west contours stepping down to the north.
// A steep 4→10 m drop sits around lat 45.002.
const line = (depth, lat) => ({ type: 'Feature', properties: { depth }, geometry: { type: 'LineString', coordinates: [[-79.01, lat], [-78.99, lat]] } });
const contours = { type: 'FeatureCollection', features: [
  line(2, 45.000), line(4, 45.0020), line(6, 45.0024), line(8, 45.0028), line(10, 45.0032), line(20, 45.010),
] };

test('summer walleye spots land on the 4-10 m breakline', () => {
  const sp = speciesById.walleye;
  const { spots } = findSpots(contours, sp.seasons.summer, sp, null);
  assert.ok(spots.length > 0);
  const top = spots[0];
  assert.ok(top.lat > 45.0015 && top.lat < 45.004, `top spot at ${top.lat}`);
  assert.ok(top.drop >= 3);
  assert.ok(top.reasons.some((r) => /drop-off/.test(r)));
});

test('bbox clipping keeps spots inside the search area', () => {
  const sp = speciesById.walleye;
  const bbox = [-79.0, 44.99, -78.99, 45.02];
  const { spots } = findSpots(contours, sp.seasons.summer, sp, null, { bbox });
  for (const s of spots) assert.ok(s.lon >= bbox[0] && s.lon <= bbox[2]);
});

test('no contours -> no spots', () => {
  const sp = speciesById.lake_trout;
  assert.deepEqual(findSpots({ features: [] }, sp.seasons.summer, sp, null).spots, []);
});

test('season guess', () => {
  assert.equal(guessSeason(new Date(2026, 6, 10)), 'summer');
  assert.equal(guessSeason(new Date(2026, 11, 11), null, false), 'fall');
  assert.equal(guessSeason(new Date(2026, 0, 20), null, true), 'ice');
});
