// Merge scraped FR + EN zone files into data/qc-regs/<id>.json, checking the two languages line up.
// Usage: node merge.mjs <scrapeDir> <repoDataDir>
import fs from 'node:fs';
const [IN, OUT] = process.argv.slice(2);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const shape = (periods) => periods.map((p) => p.rules.length).join(',');
// Rows as compact arrays: [species, limit, length, gear, note]
const rows = (p) => p.rules.map((r) => [r.species, r.limit, r.length, r.gear, r.note]);
// Each language lists species alphabetically in its own language, so rows are paired by
// species name (FR → EN), learned from periods that have a single row, not by position.
const dict = new Map();
// Rare names that always appear together, so counting can't tell them apart.
const HINTS = { Kokani: /kokan|sockeye/i, Aloses: /shad/i, 'Ombles, ouananiche et truites': /^char, landlocked salmon,? (and )?trout$/i, Chevaliers: /redhorse/i, Meuniers: /sucker/i };
function learn(files) {
  // For each French name, count the English names that appear in the same period (same zone or
  // exception, same position). The real translation shows up nearly every time.
  const co = new Map(); const occ = new Map();
  for (const [fr, en] of files) {
    const groups = [[fr.zoneRules.flatMap((x) => x.periods), en.zoneRules.flatMap((x) => x.periods)]];
    const enById = new Map(en.exceptions.map((e) => [e.id, e]));
    for (const e of fr.exceptions) { const o = enById.get(e.id); if (o) groups.push([e.periods, o.periods]); }
    for (const [pf, pe] of groups) {
      if (pf.length !== pe.length) continue;
      pf.forEach((p, i) => {
        const es = new Set(pe[i].rules.map((r) => r.species));
        for (const r of p.rules) {
          occ.set(r.species, (occ.get(r.species) || 0) + 1);
          const m = co.get(r.species) || new Map(); co.set(r.species, m);
          for (const x of es) m.set(x, (m.get(x) || 0) + 1);
        }
      });
    }
  }
  for (const [f, m] of co) {
    const [best, n] = [...m].sort((x, y) => y[1] - x[1])[0];
    const second = [...m].sort((x, y) => y[1] - x[1])[1]?.[1] || 0;
    if (n / occ.get(f) >= 0.9 && n > second) dict.set(f, best);
    else if (!HINTS[f]) console.log('UNSURE', f, '→', best, n, '/', occ.get(f), 'next', second);
  }
}
function pairRows(pf, pe) {
  const fr = rows(pf); const enRows = rows(pe); const en = [];
  const pool = enRows.slice();
  for (const r of fr) {
    const want = dict.get(r[0]);
    let k = want ? pool.findIndex((x) => x && x[0] === want) : -1;
    if (k < 0 && HINTS[r[0]]) k = pool.findIndex((x) => x && HINTS[r[0]].test(x[0]));
    if (k < 0 && fr.length === 1) k = 0;
    if (k < 0) return null;
    en.push(pool[k]); pool[k] = null;
  }
  return { fr, en };
}
const zip = (fr, en) => {
  const out = [];
  for (let i = 0; i < fr.length; i++) {
    const rr = pairRows(fr[i], en[i]);
    if (!rr) return null;
    out.push({ period: { fr: fr[i].period, en: en[i].period }, rules: rr });
  }
  return out;
};

const files = fs.readdirSync(IN).filter((x) => x.endsWith('-fr.json')).map((f) => [JSON.parse(fs.readFileSync(`${IN}/${f}`, 'utf8')), JSON.parse(fs.readFileSync(`${IN}/${f.replace('-fr', '-en')}`, 'utf8'))]);
learn(files);
const index = {};
let problems = 0; let nExc = 0; let nPoly = 0;
for (const f of fs.readdirSync(IN).filter((x) => x.endsWith('-fr.json'))) {
  const fr = JSON.parse(fs.readFileSync(`${IN}/${f}`, 'utf8'));
  const en = JSON.parse(fs.readFileSync(`${IN}/${f.replace('-fr', '-en')}`, 'utf8'));
  const zfr = fr.zoneRules.flatMap((z) => z.periods); const zen = en.zoneRules.flatMap((z) => z.periods);
  const zp = shape(zfr) === shape(zen) ? zip(zfr, zen) : null;
  if (!zp) { console.log('ZONE MISMATCH', fr.zone); problems++; continue; }
  const enById = new Map(en.exceptions.map((e) => [e.id, e]));
  const exceptions = [];
  for (const e of fr.exceptions) {
    const o = enById.get(e.id);
    if (e.id == null || !o || shape(e.periods) !== shape(o.periods)) { console.log('EXC MISMATCH', fr.zone, e.id, e.name.slice(0, 60)); problems++; continue; }
    const ep = zip(e.periods, o.periods);
    if (!ep) { console.log('EXC PAIRING', fr.zone, e.id, e.name.slice(0, 60)); problems++; continue; }
    exceptions.push({ id: e.id, name: { fr: e.name, en: o.name }, winter: e.winter || undefined, salmon: e.salmon || undefined, periods: ep });
  }
  nExc += exceptions.length;
  // Polygons (dropdown values) whose rules live under other IDs, e.g. a lake split into sections.
  const norm = (x) => String(x).toLowerCase().replace(/[\u2019']/g, "'").replace(/[″"]/g, '"').replace(/\s+/g, '');
  const polygons = {}; let unlinked = 0;
  for (const w of fr.waterbodies || []) {
    const own = exceptions.some((e) => e.id === w.value);
    let byName = exceptions.filter((e) => e.id !== w.value && norm(e.name.fr).startsWith(norm(w.text))).map((e) => e.id);
    // Second pass: names led by a group ("Eaux de la rivière du Gouffre Rivière de la Mare …").
    // Case-sensitive, so a capitalised waterbody name doesn't match a lowercase mention in a prefix.
    if (!byName.length) {
      const sp = (x) => String(x).replace(/\s+/g, ' ').trim();
      const want = sp(w.text);
      byName = exceptions.filter((e) => { const n = sp(e.name.fr); const k = n.indexOf(want); return k > 0 && /[\s(]/.test(n[k - 1]) && (n.length === k + want.length || /[\s,.(]/.test(n[k + want.length])); }).map((e) => e.id);
    }
    if (!own && byName.length) polygons[w.value] = byName;
    else if (!own) unlinked++;
  }
  if (unlinked) console.log('zone', fr.zone, 'polygons without rules:', unlinked);
  nPoly += Object.keys(polygons).length;
  const out = { id: fr.id, zone: fr.zone, season: fr.season, fetched: new Date().toISOString().slice(0, 10), periods: zp, exceptions, polygons };
  fs.writeFileSync(`${OUT}/${fr.id}.json`, JSON.stringify(out));
  index[fr.id] = fr.zone;
}
fs.writeFileSync(`${OUT}/index.json`, JSON.stringify({ source: 'Pêche sportive au Québec — Périodes, limites et exceptions (peche.faune.gouv.qc.ca)', fetched: new Date().toISOString().slice(0, 10), zones: index }));
console.log({ zones: Object.keys(index).length, exceptions: nExc, problems, speciesNames: dict.size, linkedPolygons: nPoly });
if (process.env.DICT) console.log([...dict]);
