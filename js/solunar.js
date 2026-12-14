// Solunar feeding times and a simple "fishing conditions" rating.
// Uses SunCalc (loaded globally from a CDN in index.html) for moon position and rise/set.
import { t as tr, phaseT } from './i18n.js';
import { speciesName } from './species-i18n.js';

const SC = () => globalThis.SunCalc;

/** Moon upper/lower transit (major periods) and rise/set (minor periods) for a day. */
export function solunar(date, lat, lon) {
  const sc = SC();
  if (!sc) return null;
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  let maxAlt = -Infinity; let minAlt = Infinity; let upper = null; let lower = null;
  for (let m = 0; m <= 24 * 60; m += 5) {
    const t = new Date(start.getTime() + m * 60000);
    const alt = sc.getMoonPosition(t, lat, lon).altitude;
    if (alt > maxAlt) { maxAlt = alt; upper = t; }
    if (alt < minAlt) { minAlt = alt; lower = t; }
  }
  const times = sc.getMoonTimes(start, lat, lon);
  const illum = sc.getMoonIllumination(date);
  const span = (center, hours) => center && { start: new Date(center.getTime() - hours * 1800000), end: new Date(center.getTime() + hours * 1800000) };
  const majors = [span(upper, 2), span(lower, 2)].filter(Boolean).sort((a, b) => a.start - b.start);
  const minors = [span(times.rise, 1), span(times.set, 1)].filter(Boolean).sort((a, b) => a.start - b.start);
  return { majors, minors, phase: illum.phase, fraction: illum.fraction, phaseName: phaseT(illum.phase) };
}

export function phaseName(p) {
  if (p < 0.03 || p > 0.97) return 'New moon';
  if (p < 0.22) return 'Waxing crescent';
  if (p < 0.28) return 'First quarter';
  if (p < 0.47) return 'Waxing gibbous';
  if (p < 0.53) return 'Full moon';
  if (p < 0.72) return 'Waning gibbous';
  if (p < 0.78) return 'Last quarter';
  return 'Waning crescent';
}

export function phaseEmoji(p) {
  return ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'][Math.round(p * 8) % 8];
}

/**
 * 1–5 rating from barometric trend, wind, cloud, moon phase and time of day.
 * Returns { stars, notes[] }.
 */
export function rateConditions({ pressureTrend, wind, cloud, moonPhase, species, now = new Date(), sunrise, sunset, sol }) {
  let score = 3;
  const notes = [];
  if (pressureTrend <= -1.5) { score += 0.75; notes.push(tr('rate.falling')); }
  else if (pressureTrend >= 1.5) { score -= 0.75; notes.push(tr('rate.rising')); }
  else notes.push(tr('rate.steady'));

  if (wind > 8 && wind < 25) { score += 0.4 * (species?.windBonus ?? 0.3); notes.push(tr('rate.wind')); }
  if (wind >= 30) { score -= 0.75; notes.push(tr('rate.strongWind')); }

  if (cloud >= 60 && species?.lowLight) { score += 0.4; notes.push(tr('rate.overcast', { fish: speciesName(species).toLowerCase() })); }

  if (moonPhase < 0.06 || moonPhase > 0.94 || Math.abs(moonPhase - 0.5) < 0.06) { score += 0.4; notes.push(tr('rate.moon')); }

  const t = now.getTime();
  const nearLight = [sunrise, sunset].filter(Boolean).some((d) => Math.abs(t - d.getTime()) < 90 * 60000);
  if (nearLight) { score += 0.5; notes.push(tr('rate.light')); }
  if (sol?.majors?.some((p) => t >= p.start && t <= p.end)) { score += 0.4; notes.push(tr('rate.major')); }

  return { stars: Math.max(1, Math.min(5, Math.round(score))), notes };
}
