// Best-spot finder: scores the lake bottom using Ontario MNR depth contours.
//
// The view is cut into ~120 m cells. Each cell records the range of contour depths
// that pass through it. A cell scores well when:
//   - its depths overlap the target species' depth range for the season, and
//   - it has a sharp depth change (drop-off / breakline), for species that use structure,
//   - and, for wind-loving species like walleye, it sits on the downwind (wind-blown) side.
// It is a heuristic to tell you where to start looking, not a guarantee.

const M_PER_DEG = 111320;

function densify(coords, stepM, lat0) {
  const out = [];
  const kx = M_PER_DEG * Math.cos((lat0 * Math.PI) / 180);
  for (let i = 0; i < coords.length - 1; i++) {
    const [x1, y1] = coords[i];
    const [x2, y2] = coords[i + 1];
    const dist = Math.hypot((x2 - x1) * kx, (y2 - y1) * M_PER_DEG);
    const n = Math.max(1, Math.ceil(dist / stepM));
    for (let j = 0; j < n; j++) out.push([x1 + ((x2 - x1) * j) / n, y1 + ((y2 - y1) * j) / n]);
  }
  if (coords.length) out.push(coords[coords.length - 1]);
  return out;
}

function lines(geom) {
  if (!geom) return [];
  if (geom.type === 'LineString') return [geom.coordinates];
  if (geom.type === 'MultiLineString') return geom.coordinates;
  return [];
}

function depthFit(min, max, [a, b]) {
  if (max < a) return Math.max(0, 1 - (a - max) / 3);
  if (min > b) return Math.max(0, 1 - (min - b) / 4);
  return 1;
}

/**
 * @param contours GeoJSON FeatureCollection with properties.depth (m, positive)
 * @param profile  season profile from species.js ({ depth: [a,b], structure })
 * @param species  species object (windBonus)
 * @param wind     { speed (km/h), from (deg) } or null
 */
export function findSpots(contours, profile, species, wind, { cellM = 120, max = 8, minSepM = 450, bbox = null } = {}) {
  const inside = bbox ? ([x, y]) => x >= bbox[0] && x <= bbox[2] && y >= bbox[1] && y <= bbox[3] : () => true;
  const feats = contours?.features || [];
  if (!feats.length) return { spots: [], cells: 0 };
  const firstLine = lines(feats[0].geometry)[0] || [[0, 45]];
  const lat0 = firstLine[0][1];
  const kx = M_PER_DEG * Math.cos((lat0 * Math.PI) / 180);
  const dLat = cellM / M_PER_DEG;
  const dLon = cellM / kx;

  const cells = new Map();
  let sx = 0; let sy = 0; let sn = 0;
  for (const f of feats) {
    const depth = f.properties.depth;
    if (!Number.isFinite(depth) || depth <= 0) continue;
    for (const line of lines(f.geometry)) {
      for (const [x, y] of densify(line, cellM / 3, lat0)) {
        if (!inside([x, y])) continue;
        const key = `${Math.floor(x / dLon)}:${Math.floor(y / dLat)}`;
        let c = cells.get(key);
        if (!c) { c = { min: depth, max: depth, x: 0, y: 0, n: 0, depths: new Set() }; cells.set(key, c); }
        c.min = Math.min(c.min, depth); c.max = Math.max(c.max, depth);
        c.drop = Math.round((c.max - c.min) * 10) / 10;
        c.x += x; c.y += y; c.n++; c.depths.add(depth);
        sx += x; sy += y; sn++;
      }
    }
  }
  if (!sn) return { spots: [], cells: 0 };
  const cx = sx / sn; const cy = sy / sn;

  // Wind direction is where it comes FROM; fish stack up where it blows TO.
  let wx = 0; let wy = 0; let wStrength = 0;
  if (wind && wind.speed > 5 && species.windBonus) {
    const to = ((wind.from + 180) * Math.PI) / 180;
    wx = Math.sin(to); wy = Math.cos(to);
    wStrength = Math.min(1, wind.speed / 20) * species.windBonus;
  }

  const scored = [];
  for (const c of cells.values()) {
    const x = c.x / c.n; const y = c.y / c.n;
    const fit = depthFit(c.min, c.max, profile.depth);
    if (fit <= 0) continue;
    const drop = c.drop ?? 0;
    const structure = Math.min(1, drop / 6);
    let score = fit * (0.55 + 0.45 * structure * profile.structure + 0.45 * (1 - profile.structure) * 0.5);
    let windDot = 0;
    if (wStrength) {
      const ox = (x - cx) * kx; const oy = (y - cy) * M_PER_DEG;
      const len = Math.hypot(ox, oy) || 1;
      windDot = (ox * wx + oy * wy) / len;
      score += 0.15 * wStrength * windDot;
    }
    scored.push({ lat: y, lon: x, score, fit, min: c.min, max: c.max, drop, windDot });
  }
  scored.sort((a, b) => b.score - a.score);

  const picked = [];
  for (const s of scored) {
    if (picked.length >= max) break;
    const tooClose = picked.some((p) => Math.hypot((p.lon - s.lon) * kx, (p.lat - s.lat) * M_PER_DEG) < minSepM);
    if (!tooClose) picked.push(s);
  }
  const top = picked[0]?.score || 1;
  return {
    cells: cells.size,
    spots: picked.map((s, i) => ({ ...s, rank: i + 1, rating: Math.round((s.score / top) * 100), reasons: reasons(s, profile, species, wind) })),
  };
}

function reasons(s, profile, species, wind) {
  const r = [];
  const [a, b] = profile.depth;
  const range = s.min === s.max ? `${s.min} m` : `${s.min}–${s.max} m`;
  const who = `${species.name.toLowerCase()} use this season`;
  if (s.min >= a && s.max <= b) r.push(`Depth ${range} is inside the ${a}–${b} m range ${who}`);
  else if (s.fit === 1) r.push(`Depth ${range} crosses the ${a}–${b} m range ${who} — fish the part in range`);
  else r.push(`Depth ${range} is near the ${a}–${b} m target range`);
  if (s.drop >= 3) r.push(`Sharp drop-off: ${s.drop.toFixed(1)} m change within about 120 m — a breakline fish follow`);
  else if (s.drop >= 1) r.push(`Gradual slope (${s.drop.toFixed(1)} m change) — a transition edge`);
  if (wind && s.windDot > 0.4 && species.windBonus >= 0.5) r.push(`On the wind-blown side (wind from ${Math.round(wind.from)}°) — baitfish and ${species.name.toLowerCase()} push in here`);
  return r;
}
