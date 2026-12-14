// Convert Quebec's lake isobaths (GBLQ, EPSG:32198) into small lon/lat tiles for the app.
// Source: https://stqc380donopppdtce01.blob.core.windows.net/donnees-ouvertes/Bathymetrie/Lacs/DQ/GBLQ_json.zip
// Usage: unzip -p GBLQ_json.zip isobathes_l.geojson | node build-qc.mjs <outDir>
import { createInterface } from 'node:readline';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';

const OUT = process.argv[2];
const TILE = 0.2;          // degrees per tile side
const TOL_M = 3;           // Douglas–Peucker tolerance, metres (projected)

// ---- EPSG:32198 NAD83 / Quebec Lambert: LCC 2SP, GRS80 ----
const a = 6378137, f = 1 / 298.257222101, e2 = 2 * f - f * f, e = Math.sqrt(e2);
const rad = Math.PI / 180;
const lat1 = 60 * rad, lat2 = 46 * rad, lat0 = 44 * rad, lon0 = -68.5 * rad;
const m = (p) => Math.cos(p) / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
const tt = (p) => Math.tan(Math.PI / 4 - p / 2) / ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2);
const n = (Math.log(m(lat1)) - Math.log(m(lat2))) / (Math.log(tt(lat1)) - Math.log(tt(lat2)));
const F = m(lat1) / (n * tt(lat1) ** n);
const r0 = a * F * tt(lat0) ** n;
function inv(x, y) {
  const dy = r0 - y;
  const r = Math.sign(n) * Math.sqrt(x * x + dy * dy);
  const t = (r / (a * F)) ** (1 / n);
  const theta = Math.atan2(x, dy);
  let p = Math.PI / 2 - 2 * Math.atan(t);
  for (let i = 0; i < 8; i++) {
    const es = e * Math.sin(p);
    p = Math.PI / 2 - 2 * Math.atan(t * ((1 - es) / (1 + es)) ** (e / 2));
  }
  return [(theta / n + lon0) / rad, p / rad];
}

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, eI] = stack.pop();
    const [x1, y1] = pts[s], [x2, y2] = pts[eI];
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    let md = 0, mi = -1;
    for (let i = s + 1; i < eI; i++) {
      // Closed rings start and end on the same point: measure from that point instead of a zero-length base.
      const d = L < 1e-6 ? Math.hypot(pts[i][0] - x1, pts[i][1] - y1) : Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = 1; stack.push([s, mi], [mi, eI]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const tiles = new Map();   // "tx_ty" -> [[depth, lakeIdx, flatDeltaInts]]
const lakes = [];          // [name, producer, year, lceId, maxDepth]
const lakeIdx = new Map();
let feats = 0, ptsIn = 0, ptsOut = 0, skipped = 0;

function add(props, coords) {
  feats++;
  const depth = Number(props.PROFONDEUR_M);
  if (!Number.isFinite(depth) || coords.length < 2) { skipped++; return; }
  ptsIn += coords.length;
  const simp = simplify(coords.map((c) => [c[0], c[1]]), TOL_M);
  ptsOut += simp.length;
  const ll = simp.map(([x, y]) => inv(x, y).map((v) => Math.round(v * 1e5)));
  const key = props.NO_LCE_L || props.HYDRONYME || '?';
  if (!lakeIdx.has(key)) { lakeIdx.set(key, lakes.length); lakes.push([props.HYDRONYME || '', props.PRODUCTEUR || '', props.ANNEE || null, props.NO_LCE_L || '']); }
  // Delta-encode [lon, lat] ints
  const flat = []; let px = 0, py = 0;
  for (const [x, y] of ll) { flat.push(x - px, y - py); px = x; py = y; }
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const [x, y] of ll) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  const T = TILE * 1e5;
  for (let tx = Math.floor(minx / T); tx <= Math.floor(maxx / T); tx++) {
    for (let ty = Math.floor(miny / T); ty <= Math.floor(maxy / T); ty++) {
      const k = `${tx}_${ty}`;
      if (!tiles.has(k)) tiles.set(k, []);
      tiles.get(k).push([Math.round(Math.abs(depth) * 10) / 10, lakeIdx.get(key), flat]);
    }
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
let buf = null;
for await (const line of rl) {
  if (buf === null) { if (line === '\t\t{') buf = ['{']; continue; }
  if (/^\t\t\},?$/.test(line)) {
    buf.push('}');
    try { const ft = JSON.parse(buf.join('')); const g = ft.geometry; if (g?.type === 'LineString') add(ft.properties, g.coordinates); else if (g?.type === 'MultiLineString') g.coordinates.forEach((c) => add(ft.properties, c)); else skipped++; } catch { skipped++; }
    buf = null;
    if (feats % 20000 === 0) process.stderr.write(`${feats} lines, ${tiles.size} tiles\n`);
    continue;
  }
  buf.push(line.trim());
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/t`, { recursive: true });
let bytes = 0;
const index = [];
for (const [k, list] of tiles) {
  const s = JSON.stringify(list);
  writeFileSync(`${OUT}/t/${k}.json`, s); bytes += s.length; index.push(k);
}
for (const list of tiles.values()) for (const [d, li] of list) lakes[li][4] = Math.max(lakes[li][4] || 0, d);
const meta = { source: 'Géobase des bathymétries de lac du Québec (GBLQ), MELCCFP, CC-BY 4.0', tile: TILE, scale: 1e5, lakes, tiles: index.sort() };
writeFileSync(`${OUT}/index.json`, JSON.stringify(meta));
console.log(JSON.stringify({ feats, skipped, ptsIn, ptsOut, tiles: tiles.size, lakes: lakes.length, tileMB: +(bytes / 1e6).toFixed(1) }));
