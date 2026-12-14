import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parsePeriod, evaluateQc, zoneLabel } from '../js/qc-regs.js';

const P = (fr, en, rows) => ({ period: { fr, en }, rules: { fr: rows.map((r) => r[0]), en: rows.map((r) => r[1]) } });
const zone = {
  id: 11, zone: '11',
  periods: [
    P('Du 1er avril 2026 au 31 mars 2027', 'From April 1st, 2026 to March 31st, 2027', [[['Bar rayé', 'Pêche interdite', '', '', ''], ['Striped bass', 'Fishing prohibited', '', '', '']]]),
    P('Du 15 mai 2026 au 15 octobre 2026', 'From May 15th, 2026 to October 15th, 2026', [
      [['Doré jaune et doré noir', '6 en tout', 'Doré jaune: 37 cm à 53 cm inclusivement', 'Pêche à la ligne seulement', ''], ['Walleye and sauger', '6 in all', 'Walleye: 37 cm to 53 cm inclusively', 'Angling only', '']],
      [['Brochets', '6 en tout', '', '', ''], ['Pike', '6 in all', '', '', '']],
    ]),
    P('Du 23 avril 2026 au 31 mars 2027 - Autres espèces', 'From April 23rd, 2026 to March 31st, 2027- Other species', [[['Autres espèces', 'aucune limite', '', '', ''], ['Other species', 'no limit', '', '', '']]]),
  ],
  exceptions: [{
    id: 99, name: { fr: 'Lac Test', en: 'Test Lake' },
    periods: [P('Mêmes que la zone - Autres espèces', 'Same as the zone - Other species', [[['Autres espèces', 'Mêmes que la zone', '', '', ''], ['Other species', 'same as the zone', '', '', '']]])],
  }, {
    id: 2802, name: { fr: 'Lac Tremblant', en: 'Lake Tremblant' },
    periods: [P('Du 23 avril 2026 au 15 septembre 2026', 'From April 23rd, 2026 to September 15th, 2026', [[['Touladi, moulac et lacmou', '0 gardé', '', 'Pêche à la ligne seulement', ''], ['Lake trout and splake trout', '0 kept', '', 'Angling only', '']]])],
  }],
};

test('Québec period dates', () => {
  const [a, b] = parsePeriod('Du 1er avril 2026 au 31 mars 2027');
  assert.equal(a.getFullYear(), 2026); assert.equal(a.getMonth(), 3); assert.equal(a.getDate(), 1);
  assert.equal(b.getFullYear(), 2027); assert.equal(b.getMonth(), 2); assert.equal(b.getDate(), 31);
  assert.ok(parsePeriod('Du 15 août 2026 au 1er décembre 2026'));
  assert.equal(parsePeriod('n/a'), null);
});

test('Québec zone rule: open in season, closed with next opening outside it', () => {
  const summer = evaluateQc(zone, [], 'walleye', 'en', new Date(2026, 6, 1));
  assert.equal(summer.status, 'open');
  assert.equal(summer.rows[0].row[0], 'Walleye and sauger');
  const winter = evaluateQc(zone, [], 'walleye', 'fr', new Date(2026, 11, 14));
  assert.equal(winter.status, 'closed');
  assert.equal(winter.rows[0].row[0], 'Doré jaune et doré noir');
  const spring = evaluateQc(zone, [], 'northern_pike', 'en', new Date(2026, 4, 1));
  assert.equal(spring.status, 'closed');
  assert.equal(spring.nextOpen.getMonth(), 4); assert.equal(spring.nextOpen.getDate(), 15);
});

test('Québec: unnamed fish fall back to "other species"; a lake exception replaces the zone rule', () => {
  const perch = evaluateQc(zone, [], 'yellow_perch', 'en', new Date(2026, 6, 1));
  assert.equal(perch.rows[0].other, true);
  assert.equal(perch.status, 'open');
  const lt = evaluateQc(zone, [2802], 'lake_trout', 'en', new Date(2026, 6, 1));
  assert.equal(lt.exception.id, 2802);
  assert.equal(lt.rows[0].row[1], '0 kept');
  const same = evaluateQc(zone, [99], 'walleye', 'en', new Date(2026, 6, 1));
  assert.equal(same.sameAsZone, true);
  assert.equal(same.rows[0].row[0], 'Walleye and sauger');
});

test('Québec zone labels', () => {
  assert.equal(zoneLabel({ zone: '13W' }, 'en'), '13 West');
  assert.equal(zoneLabel({ zone: '13W' }, 'fr'), '13 ouest');
  assert.equal(zoneLabel({ zone: '19SA' }, 'fr'), '19 sud – A');
  assert.equal(zoneLabel({ zone: '7' }, 'fr'), '7');
});

test('Québec rule files: every zone, both languages line up, dates parse', () => {
  const dir = new URL('../data/qc-regs/', import.meta.url);
  const idx = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
  assert.equal(Object.keys(idx.zones).length, 34);
  let bad = 0; let wrong = 0;
  const SAME = { 'Touladi, moulac et lacmou': 'Lake trout and splake trout', Brochets: 'Pike', 'Doré jaune et doré noir': 'Walleye and sauger', Achigans: 'Bass', Perchaude: 'Yellow perch', Ouananiche: 'Landlocked salmon' };
  for (const f of readdirSync(dir).filter((x) => /^\d+\.json$/.test(x))) {
    const z = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    assert.ok(z.periods.length > 0, `${f} has zone periods`);
    for (const p of [...z.periods, ...z.exceptions.flatMap((e) => e.periods)]) {
      assert.equal(p.rules.fr.length, p.rules.en.length);
      p.rules.fr.forEach((r, i) => { if (SAME[r[0]] && p.rules.en[i][0] !== SAME[r[0]]) wrong++; });
      if (!parsePeriod(p.period.fr) && !/^Mêmes que la zone/.test(p.period.fr)) bad++;
    }
  }
  assert.equal(bad, 0, 'all period dates parse');
  assert.equal(wrong, 0, 'French and English rows describe the same species');
});

test('Québec: a lake split into sections shows each section when their rules differ', () => {
  const sec = (id, limit) => ({ id, name: { fr: `Lac Sec ${id}`, en: `Lake Sec ${id}` }, periods: [P('Du 15 mai 2026 au 15 octobre 2026', 'From May 15th, 2026 to October 15th, 2026', [[['Brochets', limit, '', '', ''], ['Pike', limit, '', '', '']]])] });
  const z = { ...zone, exceptions: [sec(1, '6 en tout'), sec(2, '2 en tout'), sec(3, '6 en tout')], polygons: { 500: [1, 2], 600: [1, 3] } };
  const mixed = evaluateQc(z, [500], 'northern_pike', 'en', new Date(2026, 6, 1));
  assert.equal(mixed.split, true);
  assert.equal(mixed.status, 'open', 'sections differ in limits but are all open today');
  assert.equal(mixed.sections.length, 2);
  const same = evaluateQc(z, [600], 'northern_pike', 'en', new Date(2026, 6, 1));
  assert.equal(same.status, 'open');
  assert.equal(same.allSections, true);
});
