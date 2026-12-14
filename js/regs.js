// Ontario regulations: load zone data and work out whether a season is open on a date.
// Season text is transcribed verbatim from the Ontario Fishing Regulations Summary;
// this module parses it ("third Saturday in May", "Friday before ...", "Labour Day").
import { t as tr, locale, getLang, officialUrls } from './i18n.js';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july',
  'august', 'september', 'october', 'november', 'december'];
const ORDINALS = { '1': 1, '2': 2, '3': 3, '4': 4, first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, last: -1 };
const WEEKDAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };

let cache = null;
export async function loadRegulations(url = 'data/regulations.json') {
  if (!cache) cache = fetch(url).then((r) => {
    if (!r.ok) throw new Error(`Could not load regulations (${r.status})`);
    return r.json();
  });
  return cache;
}

function nthWeekday(year, month, weekday, n) {
  if (n === -1) {
    const d = new Date(year, month + 1, 0);
    while (d.getDay() !== weekday) d.setDate(d.getDate() - 1);
    return d;
  }
  const d = new Date(year, month, 1);
  while (d.getDay() !== weekday) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7 * (n - 1));
  return d;
}

/** Parse one date expression for a given year. Returns a Date (local midnight) or null. */
export function parseDateExpr(expr, year) {
  let s = expr.trim().toLowerCase().replace(/\(ontario\)/g, '').replace(/^the\s+/, '').replace(/\s+/g, ' ').trim();
  if (s === 'labour day') return nthWeekday(year, 8, 1, 1);
  if (s === 'family day') return nthWeekday(year, 1, 1, 3); // third Monday in February
  const after = s.match(/^day after (.+)$/);
  if (after) { const d = parseDateExpr(after[1], year); if (d) d.setDate(d.getDate() + 1); return d; }
  let m = s.match(/^last day (?:in|of) ([a-z]+)$/);
  if (m && MONTHS.includes(m[1])) return new Date(year, MONTHS.indexOf(m[1]) + 1, 0);
  m = s.match(/^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?$/);
  if (m && MONTHS.includes(m[1])) return new Date(year, MONTHS.indexOf(m[1]), Number(m[2]));
  let offset = 0;
  m = s.match(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday) (before|after) (.+)$/);
  if (m) {
    const target = parseDateExpr(m[3], year);
    if (!target) return null;
    const want = WEEKDAYS[m[1]];
    const step = m[2] === 'before' ? -1 : 1;
    const d = new Date(target);
    do { d.setDate(d.getDate() + step); } while (d.getDay() !== want);
    return d;
  }
  m = s.match(/^([a-z0-9]+) ([a-z]+) in ([a-z]+)$/);
  if (m && m[1] in ORDINALS && m[2] in WEEKDAYS && MONTHS.includes(m[3])) {
    return nthWeekday(year, MONTHS.indexOf(m[3]), WEEKDAYS[m[2]], ORDINALS[m[1]]);
  }
  return null;
}

/** Parse "A to B and C to D" into [{start, end}] date ranges for a year (end inclusive). */
export function parseRanges(text, year) {
  const ranges = [];
  for (const part of text.split(/\s+and\s+/i)) {
    const m = part.replace(/^from\s+/i, '').match(/^(.+?)\s+to\s+(.+)$/i);
    if (!m) return null;
    const start = parseDateExpr(m[1], year);
    const end = parseDateExpr(m[2], year);
    if (!start || !end) return null;
    ranges.push({ start, end });
  }
  return ranges;
}

const fmt = (d) => d.toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' });
// Labelled season parts ("Regular season: …") come from the English summary.
const partName = (p) => (getLang() === 'fr' ? ({ 'regular season': 'saison régulière', 'early season': 'début de saison', 'late season': 'fin de saison' }[p] || p) : p);
const dayOnly = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Season status for a season string on a date.
 * Returns { status: 'open' | 'closed' | 'release' | 'unknown', label, detail }
 */
export function seasonStatus(seasonText, date = new Date()) {
  if (!seasonText) return { status: 'unknown', label: tr('st.noSeason'), detail: '' };
  const t = seasonText.trim();
  const today = dayOnly(date);
  if (/^open all year$/i.test(t)) return { status: 'open', label: tr('st.openYear'), detail: '' };
  if (/^closed all year$/i.test(t)) return { status: 'closed', label: tr('st.closedYear'), detail: '' };

  // Labelled parts e.g. "Early season catch and release: A; Regular season: B"
  if (t.includes(':')) {
    const parts = t.split(';').map((p) => {
      const [label, ...rest] = p.split(':');
      return { label: label.trim(), text: rest.join(':').trim() };
    });
    for (const p of parts) {
      const r = seasonStatus(p.text, date);
      if (r.status === 'open') {
        const release = /catch and release/i.test(p.label);
        return { status: release ? 'release' : 'open', label: release ? tr('st.release') : tr('st.openPart', { part: partName(p.label.toLowerCase()) }), detail: r.detail };
      }
    }
    const next = parts.map((p) => nextOpening(p.text, date)).filter(Boolean).sort((a, b) => a - b)[0];
    return { status: 'closed', label: next ? tr('st.closedOpens', { date: fmt(next) }) : tr('st.closed'), detail: '' };
  }

  const ranges = parseRanges(t, today.getFullYear());
  if (!ranges) return { status: 'unknown', label: tr('st.check'), detail: '' };
  for (const r of ranges) {
    if (today >= r.start && today <= r.end) return { status: 'open', label: tr('st.openUntil', { date: fmt(r.end) }), detail: '' };
  }
  const next = nextOpening(t, date);
  return { status: 'closed', label: next ? tr('st.closedOpens', { date: fmt(next) }) : tr('st.closed'), detail: '' };
}

function nextOpening(text, date) {
  const today = dayOnly(date);
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const ranges = parseRanges(text, year);
    if (!ranges) return null;
    const upcoming = ranges.map((r) => r.start).filter((d) => d > today).sort((a, b) => a - b);
    if (upcoming.length) return upcoming[0];
  }
  return null;
}

/** Pull min/max size limits out of the limits text, in cm, for a quick summary. */
export function summarizeLimits(limits) {
  if (!limits) return { sport: 0, conservation: 0, notes: [] };
  const sport = limits.match(/S-(\d+)/);
  const cons = limits.match(/C-(\d+)/);
  const notes = [];
  const re = /(must be (?:greater|less) than \d+ (?:centimetres|cm)|must be between [\d-]+ ?(?:centimetres|cm)|not more than (?:\d+|one) greater than \d+ (?:centimetres|cm)|none (?:between [\d-]+|greater than \d+) (?:centimetres|cm))/gi;
  for (const m of limits.matchAll(re)) notes.push(m[1]);
  return {
    sport: sport ? Number(sport[1]) : null,
    conservation: cons ? Number(cons[1]) : null,
    notes: [...new Set(notes)],
  };
}

export function zoneUrl(zone) {
  return officialUrls().zone(zone);
}
