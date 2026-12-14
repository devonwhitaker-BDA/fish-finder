// Québec sport fishing rules: zone lookup and lake exceptions come live from the government's
// ArcGIS services; periods, limits and exceptions are copied from "Pêche sportive au Québec —
// Périodes, limites et exceptions" into data/qc-regs/ by tools/scrape-qc-regs.mjs.

const SVC = 'https://peche.faune.gouv.qc.ca/arcgiswa/rest/services/PRODC-E';
const RULES_PAGE = (lang, id) => `https://peche.faune.gouv.qc.ca/RegPec/${lang}/info/reglements?id_zone=${id}`;
const ZONE_PAGE = (lang, z) => (lang === 'fr'
  ? `https://www.quebec.ca/tourisme-loisirs-sport/activites-sportives-et-de-plein-air/peche-sportive/zones-periodes/zones-de-peche/zone-${z}`
  : `https://www.quebec.ca/en/tourism-recreation-sport/sporting-and-outdoor-activities/sport-fishing/zones-periods/particular-rules/zone-${z}`);

// App species → patterns matched against the French species text of each rule row.
const MATCH = {
  walleye: /dor[ée]s?\b|dor[ée] jaune/i,
  northern_pike: /brochet/i,
  smallmouth_bass: /achigan/i,
  largemouth_bass: /achigan/i,
  muskellunge: /maskinong/i,
  lake_trout: /touladi/i,
  brook_trout: /ombles?\b|omble de fontaine/i,
  rainbow_trout: /truite arc-en-ciel/i,
  brown_trout: /truite brune|truites?\b(?! arc)/i,
  yellow_perch: /perchaude/i,
  crappie: /marigane/i,
  lake_whitefish: /grand cor[ée]gone|cor[ée]gone/i,
  channel_catfish: /barbue/i,
  splake: /moulac/i,
  pacific_salmon: /saumon (chinook|coho|du pacifique|kéta|rose)/i,
};
const ALL = /^toutes les esp[èe]ces/i;
const OTHER = /^autres esp[èe]ces/i;
const CLOSED = /p[êe]che interdite/i;
const SAME = /m[êe]mes? que (celles? de )?la zone/i; // "Mêmes que la zone": the zone rule applies

const MONTHS = { janvier: 0, février: 1, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6, août: 7, aout: 7, septembre: 8, octobre: 9, novembre: 10, décembre: 11, decembre: 11 };
/** "Du 1er avril 2026 au 31 mars 2027" → [Date, Date (end of day)] or null. */
export function parsePeriod(fr) {
  const m = String(fr).match(/Du (\d+)(?:er)?\s+([a-zéû]+)\s+(\d{4})\s+au\s+(\d+)(?:er)?\s+([a-zéû]+)\s+(\d{4})/i);
  if (!m) return null;
  const a = new Date(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  const b = new Date(+m[6], MONTHS[m[5].toLowerCase()], +m[4], 23, 59, 59);
  return Number.isNaN(+a) || Number.isNaN(+b) ? null : [a, b];
}

async function query(url, params) {
  const u = new URL(url);
  for (const [k, v] of Object.entries({ ...params, f: 'json' })) u.searchParams.set(k, v);
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(u, { signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    if (d.error) throw new Error(d.error.message);
    return d.features || [];
  } finally { clearTimeout(tm); }
}
const at = (lat, lon) => ({ geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', returnGeometry: false });

/** Québec fishing zone at a point: { id, name } or null (outside Québec). */
export async function qcZoneAt(lat, lon) {
  const f = await query(`${SVC}/ZonesPeche/MapServer/0/query`, { ...at(lat, lon), outFields: 'ID_ENDRO,NM_ENDRO_FR' });
  if (!f.length) return null;
  const a = f[0].attributes;
  return { id: a.ID_ENDRO, name: a.NM_ENDRO_FR };
}

/** Waterbodies with their own rules (exceptions) at or within 150 m of a point: [{ id, zoneId }]. */
export async function qcExceptionsAt(lat, lon) {
  // 150 m of slack so a tap on the shore or a dock still finds the lake's own rules.
  const f = await query(`${SVC}/PlansEauExceptions/MapServer/2/query`, { ...at(lat, lon), distance: 150, units: 'esriSRUnit_Meter', outFields: 'ID_ENDRO,ID_ZONE' });
  return f.map((x) => ({ id: x.attributes.ID_ENDRO, zoneId: x.attributes.ID_ZONE }));
}

const cache = new Map();
export function loadQcZone(id) {
  if (!cache.has(id)) cache.set(id, fetch(`data/qc-regs/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(id);
}

/** Zone label for display: "13 ouest" / "13 West", "19 sud – A" … */
export function zoneLabel(data, lang) {
  const z = String(data?.zone ?? '');
  const m = z.match(/^(\d+)([A-Z]*)$/);
  if (!m) return z;
  const suf = { E: { fr: 'est', en: 'East' }, W: { fr: 'ouest', en: 'West' }, N: { fr: 'nord', en: 'North' }, S: { fr: 'sud', en: 'South' }, SA: { fr: 'sud – A', en: 'South – A' }, SB: { fr: 'sud – B', en: 'South – B' } }[m[2]];
  return suf ? `${m[1]} ${suf[lang]}` : m[1];
}
const pageZone = (data) => String(data?.zone ?? '').match(/^\d+/)?.[0];

/**
 * Rows for one species from a list of periods (zone or exception).
 * Returns [{ from, to, period, row: [species, limit, length, gear, note], closed, other }].
 */
function rowsFor(periods, key, lang) {
  const re = MATCH[key];
  const pick = (test, other) => periods.flatMap((p) => {
    const dates = parsePeriod(p.period.fr);
    return p.rules.fr.map((r, i) => (test(r[0]) ? {
      from: dates?.[0], to: dates?.[1], period: p.period[lang], row: p.rules[lang][i] || r, closed: CLOSED.test(r[1]), other,
      same: SAME.test(p.period.fr) || SAME.test(r[1]),
    } : null)).filter(Boolean);
  });
  const own = pick((s) => (re && re.test(s)) || ALL.test(s), false);
  return own.length ? own : pick((s) => OTHER.test(s), true);
}

function statusOf(rows, now) {
  const active = rows.filter((r) => r.from && r.from <= now && now <= r.to);
  if (active.some((r) => r.closed)) return { status: 'closed', active };
  if (active.length) return { status: 'open', active };
  const next = rows.filter((r) => r.from && r.from > now && !r.closed).sort((x, y) => x.from - y.from)[0];
  return { status: rows.length ? 'closed' : 'unknown', active, nextOpen: next?.from };
}

/** Polygon IDs from the map → exception IDs with rules (a lake can be split into sections). */
export function expandIds(zoneData, ids) {
  return [...new Set(ids.flatMap((id) => zoneData?.polygons?.[id] || [id]))];
}

/**
 * Evaluate the rules for a species at a place.
 * An exception replaces the zone rules for its waterbody. When a waterbody is split into
 * sections with different rules, every section is returned and the status is 'mixed'.
 * @returns {{ status, active, nextOpen, rows, exception, sameAsZone, sections, exceptions, zone }}
 */
export function evaluateQc(zoneData, polygonIds, key, lang, now = new Date()) {
  if (!zoneData) return null;
  const ids = expandIds(zoneData, polygonIds);
  const exc = (zoneData.exceptions || []).filter((e) => ids.includes(e.id));
  const sections = exc.map((e) => {
    const r = rowsFor(e.periods, key, lang);
    if (!r.length) return null;
    let rows = r.filter((x) => !x.same); const sameAsZone = !rows.length;
    if (sameAsZone) rows = rowsFor(zoneData.periods, key, lang);
    return { exception: e, rows, sameAsZone, ...statusOf(rows, now) };
  }).filter(Boolean);
  const base = { sections, exceptions: exc, zone: zoneData };
  if (!sections.length) {
    const rows = rowsFor(zoneData.periods, key, lang);
    return { ...base, rows, exception: null, sameAsZone: false, ...statusOf(rows, now) };
  }
  if (sections.length === 1) return { ...base, ...sections[0] };
  const sig = (x) => `${x.status}|${x.rows.map((r) => r.row.slice(1).join('/')).join(';')}`;
  if (sections.every((x) => sig(x) === sig(sections[0]))) return { ...base, ...sections[0], exception: sections[0].exception, allSections: true };
  // Sections differ in detail; if they agree on open/closed today, say so in the headline.
  const st = sections.every((x) => x.status === sections[0].status) ? sections[0].status : 'mixed';
  const opens = sections.map((x) => x.nextOpen).filter(Boolean).sort((p, q) => p - q)[0];
  return { ...base, status: st, split: true, nextOpen: st === 'closed' ? opens : undefined, rows: [], active: st === 'open' ? sections.flatMap((x) => x.active) : [], exception: null, sameAsZone: false };
}

export function qcLinks(zoneData, lang) {
  return { rules: RULES_PAGE(lang, zoneData.id), zone: ZONE_PAGE(lang, pageZone(zoneData)) };
}
