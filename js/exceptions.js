// Lake- and river-specific rules: species exceptions, waterbody exceptions and fish sanctuaries.
// Data lives in data/exceptions/fmz-N.json (one file per zone), transcribed verbatim from
// the 2026 Ontario Fishing Regulations Summary. A lake is matched by name.

import { seasonStatus, parseRanges } from './regs.js';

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

/** Entries whose names match any of the lake's names. */
export function matchEntries(data, lakeNames) {
  if (!data?.entries) return [];
  const wanted = new Set(lakeNames.filter(Boolean).map(normName).filter(Boolean));
  if (!wanted.size) return [];
  return data.entries.filter((e) => (e.names || []).some((n) => wanted.has(normName(n))));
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
          ? { status: 'closed', label: 'No fishing today' }
          : active === false ? { status: 'open', label: 'Sanctuary period not in effect today' } : { status: 'unknown', label: 'Check sanctuary dates' };
      }
      return rr;
    });
    relevant.push({ waterbody: e.waterbody, section: e.section, rules: evaluated });
  }
  // Drop bare cross-references ("X - refer to waterbody exceptions") when the real entry matched too.
  const hasReal = relevant.some((e) => !/refer to waterbody exceptions/i.test(e.waterbody));
  out.entries = hasReal ? relevant.filter((e) => !/refer to waterbody exceptions/i.test(e.waterbody)) : relevant;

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
