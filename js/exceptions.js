// Lake- and river-specific rules: species exceptions, waterbody exceptions and fish sanctuaries.
// Data lives in data/exceptions/fmz-N.json (one file per zone), transcribed verbatim from
// the 2026 Ontario Fishing Regulations Summary. A lake is matched by name, and by
// distance when the rule gives the water's coordinates.

import { seasonStatus, parseRanges } from './regs.js';
import { t } from './i18n.js';

const cache = new Map();

export async function loadZoneExceptions(zone, base = 'data/exceptions') {
  if (!zone) return null;
  if (!cache.has(zone)) {
    cache.set(zone, fetch(`${base}/fmz-${zone}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return cache.get(zone);
}

/** Normalise a waterbody name for matching ("Lake  Simcoe." -> "lake simcoe"). */
export function normName(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(the|lac)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// "46°49'07″N, 79°16'15″W", "48°04′ N , 85°20′ W", "46°46’34”N., 79°18’56”W."
const COORD = /(\d{2})°\s*(\d{1,2}(?:\.\d+)?)(?:\s*['′’]\s*(?:(\d{1,2}(?:\.\d+)?)\s*(?:["″”]|'')?)?)?\s*N\.?\s*,?\s*(\d{2,3})°\s*(\d{1,2}(?:\.\d+)?)(?:\s*['′’]\s*(?:(\d{1,2}(?:\.\d+)?)\s*(?:["″”]|'')?)?)?\s*W/g;

/** All coordinates written in a waterbody description, as { lat, lon, index }. */
export function parseCoords(text) {
  const out = [];
  for (const m of String(text || '').matchAll(COORD)) {
    const lat = Number(m[1]) + Number(m[2]) / 60 + Number(m[3] || 0) / 3600;
    const lon = -(Number(m[4]) + Number(m[5]) / 60 + Number(m[6] || 0) / 3600);
    out.push({ lat, lon, index: m.index });
  }
  return out;
}

/**
 * The coordinate that pins down this entry's own water, or null.
 * Only when there is exactly one coordinate and it follows the leading name
 * (so "Lake Simcoe, Lake Couchiching (44°39′N…)" is NOT pinned to Couchiching's spot).
 */
export function anchorCoord(entry) {
  const cs = parseCoords(entry.waterbody);
  if (cs.length !== 1) return null;
  const before = entry.waterbody.slice(0, cs[0].index);
  if (/,|\band\b|—| - /.test(before.replace(/\([^)]*$/, ''))) return null;
  return cs[0];
}

function distKm(a, b) {
  const R = 6371; const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/**
 * Entries whose names match any of the lake's names. When an entry gives the
 * coordinates of its water and we know where the angler is, it must also be nearby —
 * Ontario has hundreds of "Long Lake"s and "Pine Lake"s.
 * @param where { lat, lon, areaHa } optional
 */
export function matchEntries(data, lakeNames, where = null) {
  if (!data?.entries) return [];
  const wanted = new Set(lakeNames.filter(Boolean).map(normName).filter(Boolean));
  if (!wanted.size) return [];
  // Allow for the lake's size: about its radius plus 3 km of slack for coordinate rounding.
  const maxKm = where ? 3 + Math.sqrt(((where.areaHa || 0) * 0.01) / Math.PI) * 1.5 : null;
  return data.entries.filter((e) => {
    if (!(e.names || []).some((n) => wanted.has(normName(n)))) return false;
    if (!where) return true;
    const c = anchorCoord(e);
    return !c || distKm(where, c) <= maxKm;
  });
}

/**
 * Entries that cover an area rather than a named water (e.g. "All waters of FMZ 19",
 * "Bruce and Grey Counties inland rivers and streams"), filtered to a species.
 */
export function areaEntries(data, speciesKey) {
  if (!data?.entries) return [];
  return data.entries
    .filter((e) => !(e.names || []).length)
    .map((e) => ({ ...e, rules: (e.rules || []).filter((r) => (r.species || []).includes(speciesKey) || (r.species || []).includes('all')) }))
    .filter((e) => e.rules.length);
}

const dayOnly = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Is the date inside a sanctuary (no-fishing) period? Returns true / false / null (unknown). */
export function sanctuaryActive(dates, date = new Date()) {
  if (!dates) return null;
  const t = dates.trim().toLowerCase();
  if (t === 'closed all year') return true;
  const today = dayOnly(date);
  const ranges = parseRanges(dates, today.getFullYear());
  if (!ranges) return null;
  return ranges.some((r) => today >= r.start && today <= r.end);
}

/**
 * Work out what the matched entries mean for one species today.
 * Returns {
 *   entries: [{ waterbody, section, rules: [{ text, type, status? }] }]  // rules for this species (or all species)
 *   season: seasonStatus result from a lake rule, or null
 *   limits: [text]                                                       // lake limit rules
 *   sanctuaryNow: [waterbody]                                            // entries closed by sanctuary today
 *   ambiguous: true when several sections of the same water have different rules
 * }
 */
export function evaluate(entries, speciesKey, date = new Date()) {
  const out = { entries: [], season: null, limits: [], sanctuaryNow: [], ambiguous: false };
  const relevant = [];
  for (const e of entries) {
    const rules = (e.rules || []).filter((r) => (r.species || []).includes(speciesKey) || (r.species || []).includes('all'));
    if (!rules.length) continue;
    const evaluated = rules.map((r) => {
      const rr = { text: r.text, type: r.type };
      if (r.type === 'season' && r.dates) rr.status = seasonStatus(r.dates, date);
      if (r.type === 'sanctuary') {
        const active = sanctuaryActive(r.dates, date);
        rr.status = active === true
          ? { status: 'closed', label: t('st.noFishingToday') }
          : active === false ? { status: 'open', label: t('st.sanctOff') } : { status: 'unknown', label: t('st.sanctCheck') };
      }
      return rr;
    });
    relevant.push({ waterbody: e.waterbody, section: e.section, rules: evaluated });
  }
  // Drop bare cross-references ("X - refer to waterbody exceptions") when the real entry matched too.
  // Bait entries keep their rule (it may not be repeated in the waterbody entry).
  const isRef = (e) => e.section !== 'bait' && /refer to waterbody exceptions/i.test(e.waterbody);
  const hasReal = relevant.some((e) => !isRef(e));
  out.entries = hasReal ? relevant.filter((e) => !isRef(e)) : relevant;

  const withSeason = out.entries.filter((e) => e.rules.some((r) => r.type === 'season' && r.status && r.status.status !== 'unknown'));
  out.ambiguous = withSeason.length > 1;
  if (withSeason.length === 1) {
    out.season = withSeason[0].rules.find((r) => r.type === 'season' && r.status).status;
  }
  for (const e of out.entries) {
    for (const r of e.rules) {
      if (r.type === 'limits') out.limits.push(r.text);
      if (r.type === 'sanctuary' && r.status?.status === 'closed') out.sanctuaryNow.push(e.waterbody);
    }
  }
  return out;
}
