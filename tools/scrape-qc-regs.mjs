// Rebuild: node tools/scrape-qc-regs.mjs <tmpDir> && node tools/merge-qc-regs.mjs <tmpDir> data/qc-regs
// Scrape Québec "Périodes, limites et exceptions" for every zone, EN + FR.
// Usage: node scrape.mjs <outDir> [zoneId,...]
import fs from 'node:fs';
const OUT = process.argv[2];
const ZONES = { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: '11', 12: '12', 13: '13E', 14: '13W', 15: '14', 16: '15', 17: '16', 18: '17', 19: '18', 3063: '19N', 2652: '19SA', 2653: '19SB', 22: '20', 23: '21', 24: '22N', 25: '22S', 26: '23N', 27: '23S', 28: '24', 29: '25', 30: '26', 31: '27', 32: '28', 33: '29' };
const only = process.argv[3]?.split(',').map(Number);
const BASE = 'https://peche.faune.gouv.qc.ca/RegPec';
const UA = { 'User-Agent': 'Mozilla/5.0 (fish-finder regulations import)' };

const ent = (s) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&hellip;/g, '…')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const text = (h) => ent(h.replace(/<sup>(.*?)<\/sup>/g, '$1').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function parseGrid(html, gridId, keys = null) {
  const out = []; let cur = null; let per = null;
  let carry = []; // [{ left, value }] per column, from rowspan cells
  const re = new RegExp(`<tr[^>]*id="${gridId}_(DXDataRow|DXGroupRow(?:Exp)?)\\d+"[^>]*>([\\s\\S]*?)</tr>`, 'g');
  let m;
  while ((m = re.exec(html))) {
    const [, kind, inner] = m;
    const idx = Number((m[0].match(/_DX(?:DataRow|GroupRow(?:Exp)?)(\d+)"/) || [])[1]);
    const t = text(inner);
    if (!t) continue;
    const tds = [...inner.matchAll(/<td([^>]*class="[^"]*dx-wrap[^"]*"[^>]*)>([\s\S]*?)<\/td>/g)].map((c) => ({ v: text(c[2]), span: Number((c[1].match(/rowspan="(\d+)"/) || [])[1] || 1) }));
    let cells = tds.map((x) => x.v);
    if (kind === 'DXDataRow' && tds.length < 5 && carry.some((c) => c && c.left > 0)) {
      // Fill columns still covered by a rowspan cell from an earlier row.
      const full = []; let k = 0;
      for (let col = 0; col < 5; col++) {
        if (carry[col] && carry[col].left > 0) { full.push(carry[col].value); carry[col].left--; } else if (k < tds.length) { const x = tds[k++]; full.push(x.v); carry[col] = x.span > 1 ? { left: x.span - 1, value: x.v } : null; } else full.push('');
      }
      cells = full;
      // A continuation row belongs to the rule above it: fill in what it adds.
      const prev = per?.rules[per.rules.length - 1];
      if (prev) {
        const k5 = ['species', 'limit', 'length', 'gear', 'note'];
        k5.forEach((key, c) => { const v = cells[c]; if (v && v !== prev[key]) prev[key] = prev[key] ? `${prev[key]} · ${v}` : v; });
        continue;
      }
    } else if (kind === 'DXDataRow' && tds.length >= 5) {
      carry = tds.slice(0, 5).map((x) => (x.span > 1 ? { left: x.span - 1, value: x.v } : null));
    }
    if (kind === 'DXDataRow' && cells.length >= 5) {
      if (!cur) { cur = { name: null, periods: [] }; out.push(cur); }
      if (!per) { per = { period: '', rules: [] }; cur.periods.push(per); }
      if (keys && cur.id == null && keys[idx] && !/DXN/.test(keys[idx])) cur.id = Number(keys[idx]);
      const [species, limit, length, gear, note] = cells;
      per.rules.push({ species, limit, length, gear, note });
      continue;
    }
    if (/table-periode/.test(inner) || /^P[ÉE]RIODE\b/i.test(t) || /^PERIOD\b/i.test(t)) {
      per = { period: t.replace(/^(P[ÉE]RIODE|PERIOD)\s*/i, '').replace(/^Période\s*/, '').replace(/^Period\s*/, ''), rules: [] };
      if (!cur) { cur = { name: null, periods: [] }; out.push(cur); }
      cur.periods.push(per);
      continue;
    }
    cur = { name: t, winter: /snowflake/.test(inner), salmon: /saumon\.png/.test(inner), periods: [] }; per = null; out.push(cur);
  }
  return out;
}

// The "Plans d'eau" dropdown: map polygon IDs (value) to names; a lake with several rule
// sections (e.g. Memphrémagog north/south) has one polygon but several exception IDs.
function waterbodies(html) {
  const i = html.indexOf("'id_endro_DDD_L'");
  if (i < 0) return [];
  const j = html.indexOf('createControl', i + 20);
  const seg = html.slice(i, j < 0 ? undefined : j);
  return [...seg.matchAll(/\{'value':(\d+),'text':'((?:[^'\\]|\\.)*)'/g)].map((m) => ({ value: +m[1], text: ent(m[2].replace(/\\'/g, "'")) }));
}

async function scrape(id, lang) {
  const url = `${BASE}/${lang}/info/reglements?id_zone=${id}`;
  const res = await fetch(url, { headers: UA });
  const cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const html = await res.text();
  const season = (html.match(/id_saisn=(\d+)/) || [])[1];
  const zone = parseGrid(html, 'GrilleReglementsZonePeche');
  // Grid state for the "expand all" callback.
  const i = html.indexOf("'GrilleReglementsPlansEau',");
  const init = html.slice(i, i + 200000);
  const cbs = (init.match(/'callbackState':'([^']*)'/) || [])[1];
  const keys = JSON.parse(((init.match(/'keys':(\[[^\]]*\])/) || [])[1] || '[]').replace(/'/g, '"'));
  let exceptions = [];
  if (cbs && keys.length) {
    const keysJson = JSON.stringify(keys);
    const state = { groupLevelState: { 0: [[0, keys.length - 1]] }, selection: '', callbackState: cbs, mergedCellState: {}, keys, toolbar: '{}', contextMenu: null };
    const stateStr = JSON.stringify(state).replace(/"/g, '&quot;');
    const arg = `c0:KV|${keysJson.length};${keysJson};CT|2;{};GB|11;9|EXPANDALL;`;
    const body = `DXCallbackName=GrilleReglementsPlansEau&__DXCallbackArgument=${encodeURIComponent(arg)}&GrilleReglementsPlansEau=${encodeURIComponent(stateStr)}&DXMVCEditorsValues=${encodeURIComponent('{}')}`;
    const r = await fetch(`${BASE}/${lang}/Info/PartialGrilleReglementsPlanEau?id_zone=${id}&id_saisn=${season}&courantes=False`, {
      method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', Cookie: cookie, Referer: url, 'X-Requested-With': 'XMLHttpRequest' }, body,
    });
    const part = await r.text();
    const km = part.match(/['"]keys['"]:(\[[^\]]*\])/);
    const rowKeys = km ? JSON.parse(km[1].replace(/'/g, '"')) : null;
    exceptions = parseGrid(part, 'GrilleReglementsPlansEau', rowKeys);
    if (!exceptions.length) fs.writeFileSync(`${OUT}/debug-${id}-${lang}.html`, part);
  }
  return { id, zone: ZONES[id], lang, season, url, zoneRules: zone, exceptions, waterbodies: waterbodies(html) };
}

if (process.env.WB_ONLY) {
  for (const id of Object.keys(ZONES).map(Number)) {
    if (only && !only.includes(id)) continue;
    for (const lang of ['fr', 'en']) {
      const html = await (await fetch(`${BASE}/${lang}/info/reglements?id_zone=${id}`, { headers: UA })).text();
      const f = `${OUT}/z${ZONES[id]}-${lang}.json`; const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      d.waterbodies = waterbodies(html); fs.writeFileSync(f, JSON.stringify(d, null, 1));
      console.log(ZONES[id], lang, 'waterbodies', d.waterbodies.length);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  process.exit(0);
}
for (const id of Object.keys(ZONES).map(Number)) {
  if (only && !only.includes(id)) continue;
  for (const lang of ['fr', 'en']) {
    try {
      const d = await scrape(id, lang);
      fs.writeFileSync(`${OUT}/z${ZONES[id]}-${lang}.json`, JSON.stringify(d, null, 1));
      console.log(ZONES[id], lang, 'periods', d.zoneRules.reduce((a, z) => a + z.periods.length, 0), 'exceptions', d.exceptions.length, 'withRules', d.exceptions.filter((e) => e.periods.length).length);
    } catch (e) { console.log(ZONES[id], lang, 'ERR', e.message); }
    await new Promise((r) => setTimeout(r, 800));
  }
}
