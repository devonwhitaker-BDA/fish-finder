// Quebec lake depth lines (isobaths) from the Géobase des bathymétries de lac du Québec (GBLQ),
// MELCCFP, CC-BY 4.0 — pre-cut into 0.2° tiles in data/qc-depth/ by tools/build-qc.mjs.
// Tiles hold [depth_m, lakeIndex, delta-encoded lon/lat ints (×1e5)] per line.

const BASE = 'data/qc-depth';
let indexP = null;
const tileCache = new Map();

export function loadQcIndex() {
  if (!indexP) {
    indexP = fetch(`${BASE}/index.json`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d) d.tileSet = new Set(d.tiles);
      return d;
    }).catch(() => null);
  }
  return indexP;
}

function tileKeys(idx, [w, s, e, n]) {
  const T = idx.tile;
  const keys = [];
  for (let tx = Math.floor(w / T); tx <= Math.floor(e / T); tx++) {
    for (let ty = Math.floor(s / T); ty <= Math.floor(n / T); ty++) {
      const k = `${tx}_${ty}`;
      if (idx.tileSet.has(k)) keys.push(k);
    }
  }
  return keys;
}

function loadTile(idx, k) {
  if (!tileCache.has(k)) {
    tileCache.set(k, fetch(`${BASE}/t/${k}.json`).then((r) => r.json()).then((list) => list.map(([depth, li, flat]) => {
      const coords = []; let x = 0; let y = 0;
      for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; coords.push([x / idx.scale, y / idx.scale]); }
      return { depth, lake: idx.lakes[li], coords };
    })).catch(() => []));
  }
  return tileCache.get(k);
}

/** Lines intersecting a bbox [w, s, e, n]; at most maxTiles tiles (a zoomed-out view returns []). */
export async function getQcLines(bbox, { maxTiles = 12 } = {}) {
  const idx = await loadQcIndex();
  if (!idx) return [];
  const keys = tileKeys(idx, bbox);
  if (!keys.length || keys.length > maxTiles) return [];
  const seen = new Set();
  const out = [];
  for (const list of await Promise.all(keys.map((k) => loadTile(idx, k)))) {
    for (const l of list) {
      if (seen.has(l)) continue; seen.add(l);
      const inView = l.coords.some(([x, y]) => x >= bbox[0] && x <= bbox[2] && y >= bbox[1] && y <= bbox[3]);
      if (inView) out.push(l);
    }
  }
  return out;
}

/** Same shape as services.getContours(): a GeoJSON FeatureCollection with properties.depth. */
export async function getQcContours(bbox) {
  const lines = await getQcLines(bbox, { maxTiles: 30 });
  return {
    type: 'FeatureCollection',
    features: lines.map((l) => ({ type: 'Feature', properties: { depth: l.depth, source: 'qc' }, geometry: { type: 'LineString', coordinates: l.coords } })),
  };
}

/** The surveyed Quebec lake at a point: nearest line within ~800 m. Returns { name, producer, year, maxDepth } or null. */
export async function qcLakeAt(lat, lon) {
  const d = 0.012;
  const lines = await getQcLines([lon - d, lat - d, lon + d, lat + d], { maxTiles: 4 });
  if (!lines.length) return null;
  const kx = Math.cos((lat * Math.PI) / 180);
  let best = null; let bestD = Infinity;
  for (const l of lines) {
    for (const [x, y] of l.coords) {
      const dd = Math.hypot((x - lon) * kx, y - lat);
      if (dd < bestD) { bestD = dd; best = l; }
    }
  }
  if (!best || bestD * 111320 > 800) return null;
  const [name, producer, year, , maxDepth] = best.lake;
  return { name: prettyName(name), producer, year, maxDepth };
}

// "Bob, Lac" -> "Lac Bob"; "Brome, Lac" -> "Lac Brome"; "Memphrémagog, Lac" -> "Lac Memphrémagog"
function prettyName(n) {
  const m = String(n || '').match(/^(.+?),\s*(.+)$/);
  if (!m) return n || '';
  const [, base, generic] = m;
  const sep = /['’]$/.test(generic) ? '' : ' ';
  return `${generic}${sep}${base}`;
}

/** A Leaflet layer that draws the Quebec lines in view (zoom ≥ 11). */
export function qcDepthLayer(L) {
  const renderer = L.canvas({ padding: 0.3 });
  const color = (d) => (d < 3 ? '#ffd27a' : d < 6 ? '#f7b24a' : d < 10 ? '#ef8c26' : d < 20 ? '#d9681c' : '#a84a12');
  let map = null; let req = 0; let group = null;
  async function draw() {
    if (!map) return;
    const id = ++req;
    if (map.getZoom() < 11) { group.clearLayers(); return; }
    const b = map.getBounds().pad(0.2);
    const lines = await getQcLines([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    if (id !== req || !map) return;
    group.clearLayers();
    for (const l of lines) {
      L.polyline(l.coords.map(([x, y]) => [y, x]), { renderer, color: color(l.depth), weight: l.depth % 5 === 0 ? 1.6 : 1, opacity: 0.9, interactive: false }).addTo(group);
    }
  }
  const Layer = L.LayerGroup.extend({
    getAttribution() { return 'Québec lake depths © MELCCFP (GBLQ), CC-BY 4.0'; },
    onAdd(m) { L.LayerGroup.prototype.onAdd.call(this, m); map = m; m.on('moveend', draw); draw(); },
    onRemove(m) { m.off('moveend', draw); map = null; this.clearLayers(); L.LayerGroup.prototype.onRemove.call(this, m); },
  });
  group = new Layer();
  return group;
}
