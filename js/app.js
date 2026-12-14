import { SPECIES, SEASONS, speciesById, guessSeason } from './species.js';
import { loadRegulations, seasonStatus, summarizeLimits, zoneUrl } from './regs.js';
import {
  LIO, BATHY_SERVICE, getZone, getLake, getContours, getStocking, getCatchReports,
  getWeather, searchPlace, WEATHER_CODES, compass,
} from './services.js';
import { findSpots } from './spots.js';
import { loadZoneExceptions, matchEntries, evaluate, areaEntries } from './exceptions.js';
import { solunar, phaseEmoji, rateConditions } from './solunar.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const time = (d) => d ? d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }) : '—';
const num = (n, d = 0) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString('en-CA', { maximumFractionDigits: d }));

const state = {
  species: speciesById[localStorage.getItem('ff.species')] || SPECIES[0],
  seasonMode: 'auto',
  waterTemp: null,
  loc: null,
  zone: null,
  lake: null,
  weather: null,
  sol: null,
  loadId: 0,
};

// ---------- Map ----------
const map = L.map('map', { zoomControl: true }).setView([45.2, -79.0], 6);
const base = {
  'Street map': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }),
  Satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery © Esri' }),
  Topographic: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '© Esri' }),
};
base['Street map'].addTo(map);

const overlays = {
  'Lake depth contours (MNR)': L.esri.dynamicMapLayer({ url: BATHY_SERVICE, layers: [30], opacity: 0.9, attribution: 'Bathymetry © Ontario MNR (OGL-Ontario)' }),
  'Fisheries Management Zones': L.esri.dynamicMapLayer({ url: `${LIO}/LIO_Open07/MapServer`, layers: [14], opacity: 0.8, attribution: 'FMZ © Ontario MNR' }),
  'Great Lakes depth (CHS NONNA)': L.tileLayer.wms('https://nonna-geoserver.data.chs-shc.ca/geoserver/wms', { layers: 'nonna:NONNA 100', format: 'image/png', transparent: true, opacity: 0.7, attribution: 'CHS NONNA — not for navigation' }),
  'Navigation marks (OpenSeaMap)': L.tileLayer('https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenSeaMap' }),
};
const spotsLayer = L.layerGroup().addTo(map);
const stockLayer = L.layerGroup().addTo(map);
const reportsLayer = L.layerGroup().addTo(map);
overlays['Lake depth contours (MNR)'].addTo(map);
overlays['Fisheries Management Zones'].addTo(map);
L.control.layers(base, { ...overlays, 'Best spots': spotsLayer, 'Stocked lakes': stockLayer, 'Catch reports': reportsLayer }, { collapsed: true }).addTo(map);
L.control.scale({ metric: true, imperial: false }).addTo(map);
let youMarker = null;
// Keep Leaflet in sync when the layout changes size (header wrapping, rotation, panels).
new ResizeObserver(() => map.invalidateSize()).observe($('map'));

map.on('click', (e) => setLocation(e.latlng.lat, e.latlng.lng, { zoom: false }));

// ---------- Controls ----------
function fillSelects() {
  $('species').innerHTML = SPECIES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  $('species').value = state.species.id;
  renderSeasonSelect();
}

function currentSeason() {
  if (state.seasonMode !== 'auto') return state.seasonMode;
  // Ice forms after a stretch of sub-zero days; use the past week's average air temperature.
  const iceLikely = state.weather ? (state.weather.weekAvgTemp < -3 && [11, 0, 1, 2].includes(new Date().getMonth())) : null;
  return guessSeason(new Date(), state.waterTemp, iceLikely);
}

function renderSeasonSelect() {
  const auto = guessSeasonLabel();
  $('season').innerHTML = `<option value="auto">Auto — ${esc(auto)}</option>` +
    Object.entries(SEASONS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('season').value = state.seasonMode;
}
function guessSeasonLabel() {
  const mode = state.seasonMode; state.seasonMode = 'auto';
  const s = currentSeason(); state.seasonMode = mode;
  return SEASONS[s];
}

$('species').addEventListener('change', (e) => {
  state.species = speciesById[e.target.value];
  localStorage.setItem('ff.species', state.species.id);
  spotsLayer.clearLayers();
  if (state.loc) refreshSpeciesViews();
  updateHash();
});
$('season').addEventListener('change', (e) => { state.seasonMode = e.target.value; refreshSpeciesViews(); });
$('waterTemp').addEventListener('change', (e) => {
  state.waterTemp = e.target.value === '' ? null : Number(e.target.value);
  renderSeasonSelect(); refreshSpeciesViews();
});

$('gpsBtn').addEventListener('click', () => {
  if (!navigator.geolocation) return toast('GPS is not available in this browser.');
  $('gpsBtn').disabled = true;
  navigator.geolocation.getCurrentPosition(
    (p) => { $('gpsBtn').disabled = false; setLocation(p.coords.latitude, p.coords.longitude, { zoom: true, accuracy: p.coords.accuracy }); },
    (err) => { $('gpsBtn').disabled = false; toast(`Could not get your location: ${err.message}`); },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
});

$('searchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('search').value.trim();
  if (!q) return;
  const list = $('searchResults');
  list.hidden = false; list.innerHTML = '<li class="loading">Searching…</li>';
  try {
    const results = await searchPlace(q);
    if (!results.length) { list.innerHTML = '<li class="loading">No matches in Ontario.</li>'; return; }
    list.innerHTML = results.map((r, i) => `<li tabindex="0" data-i="${i}">${esc(r.display_name)}</li>`).join('');
    list.querySelectorAll('li').forEach((li) => {
      const go = () => {
        const r = results[li.dataset.i];
        list.hidden = true;
        setLocation(Number(r.lat), Number(r.lon), { zoom: true });
      };
      li.addEventListener('click', go);
      li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
    });
  } catch (err) {
    list.innerHTML = `<li class="loading">Search failed: ${esc(err.message)}</li>`;
  }
});
document.addEventListener('click', (e) => { if (!$('searchForm').contains(e.target)) $('searchResults').hidden = true; });

$('spotsBtn').addEventListener('click', () => runSpots());

// ---------- Flow ----------
function show(id, html) { $(id + 'Card').hidden = false; $(id + 'Body').innerHTML = html; }
const loading = (msg) => `<p class="loading">${esc(msg)}</p>`;

async function setLocation(lat, lon, { zoom = true, accuracy = null } = {}) {
  state.loc = { lat, lon };
  const id = ++state.loadId;
  $('welcome').hidden = true;
  spotsLayer.clearLayers(); stockLayer.clearLayers(); reportsLayer.clearLayers();
  if (youMarker) youMarker.remove();
  youMarker = L.marker([lat, lon], { title: 'Selected location' }).addTo(map);
  if (accuracy) L.circle([lat, lon], { radius: accuracy, weight: 1, fillOpacity: 0.08 }).addTo(spotsLayer);
  if (zoom) map.setView([lat, lon], Math.max(map.getZoom(), 13));
  updateHash();
  $('mapHint').textContent = 'Tap anywhere on the water to check another spot.';

  show('loc', `<p>${lat.toFixed(5)}, ${lon.toFixed(5)}</p>${loading('Looking up zone and lake…')}`);
  show('regs', loading('Loading regulations…'));
  show('lake', loading('Checking Ontario lake records and stocking…'));
  show('wx', loading('Getting weather…'));
  show('reports', loading('Searching catch reports…'));
  $('spotsCard').hidden = true;
  renderTactics();

  const lakeP = getLake(lat, lon).catch(() => null);
  const zoneP = getZone(lat, lon).catch(() => null);
  const wxP = getWeather(lat, lon).catch((e) => ({ error: e.message }));

  const [lake, zone] = await Promise.all([lakeP, zoneP]);
  if (id !== state.loadId) return;
  state.lake = lake;
  state.zone = zone ?? lake?.zone ?? null;
  renderLocation();
  renderRegs();
  renderLake();
  loadStocking(id);
  loadReports(id);

  const wx = await wxP;
  if (id !== state.loadId) return;
  state.weather = wx.error ? null : wx;
  renderSeasonSelect();
  renderWeather(wx.error);
  renderTactics();

  if (lake && map.getZoom() >= 12) runSpots({ quiet: true });
}

function refreshSpeciesViews() {
  if (!state.loc) { renderTactics(); return; }
  renderRegs(); renderLake(); renderTactics();
  if (state.weather) renderWeather();
  loadStocking(state.loadId, { nearbyOnly: false });
  loadReports(state.loadId);
  if (!$('spotsCard').hidden) runSpots({ quiet: true });
}

// ---------- Location ----------
function renderLocation() {
  const { lat, lon } = state.loc;
  const lake = state.lake;
  show('loc', `
    <dl class="kv">
      <dt>Coordinates</dt><dd>${lat.toFixed(5)}, ${lon.toFixed(5)}</dd>
      <dt>Waterbody</dt><dd>${lake ? `<b>${esc(lake.name)}</b>` : '<span class="muted">No lake record at this point — tap on the water</span>'}</dd>
      <dt>Fishing zone</dt><dd>${state.zone ? `<b>FMZ ${state.zone}</b>` : '<span class="muted">Outside Ontario zones</span>'}</dd>
    </dl>`);
}

// ---------- Regulations ----------
const statusIcon = (st) => (st === 'open' ? '✅' : st === 'closed' ? '⛔' : st === 'release' ? '↩️' : 'ℹ️');
const statusPill = (st) => `<span class="status ${st.status}">${statusIcon(st.status)} ${esc(st.label)}</span>`;

async function renderRegs() {
  const sp = state.species;
  const zone = state.zone;
  if (!zone) {
    show('regs', '<p>This point is not inside an Ontario Fisheries Management Zone. Pick a spot in Ontario.</p>');
    return;
  }
  let regs; let exc;
  try { [regs, exc] = await Promise.all([loadRegulations(), loadZoneExceptions(zone)]); } catch (e) { show('regs', `<p>${esc(e.message)}</p>`); return; }
  if (zone !== state.zone || sp !== state.species) return; // a newer request replaced this one
  const z = regs.zones[String(zone)];
  const r = z?.species?.[sp.regKey];
  const lake = state.lake;
  // Distance check only when we know the lake's size (a real lake record), so rivers still match by name.
  const where = lake?.areaHa && state.loc ? { ...state.loc, areaHa: lake.areaHa } : null;
  const ev = lake ? evaluate(matchEntries(exc, lake.names || [lake.name], where), sp.regKey) : null;
  const link = `<div class="links"><a href="${zoneUrl(zone)}" target="_blank" rel="noopener">Full FMZ ${zone} rules ↗</a><a href="https://www.lioapplications.lrc.gov.on.ca/fishonline/Index.html?viewer=FishONLine.FishONLine&locale=en-US" target="_blank" rel="noopener">Fish ON-Line ↗</a></div>`;

  // Headline status: a lake rule beats the zone-wide rule; an active sanctuary beats both.
  const zoneSt = r ? seasonStatus(r.season) : null;
  let headline = ev?.season || zoneSt;
  let source = ev?.season ? `Lake-specific rule for ${lake.name}` : `FMZ ${zone} zone-wide rule`;
  if (ev?.sanctuaryNow.length) {
    headline = { status: 'closed', label: 'No fishing today — closure or sanctuary' };
    source = 'Applies to part or all of this water — see the rules below';
  }

  const parts = [];
  if (headline) parts.push(`<p>${statusPill(headline)}</p><p class="muted">${esc(source)} · ${regs.year} rules</p>`);
  if (ev?.ambiguous) parts.push('<div class="warn-box">⚠️ Different sections of this water have different rules. Check which description below matches where you are fishing.</div>');

  if (r) {
    const lim = summarizeLimits(r.limits);
    const trout = ['lake_trout', 'brook_trout', 'rainbow_trout', 'brown_trout', 'splake', 'pacific_salmon', 'atlantic_salmon'].includes(sp.regKey);
    const overridden = ev?.limits.length > 0 || !!ev?.season;
    parts.push(`
      <h3>${overridden ? 'Zone-wide rules (lake rules below replace these where they differ)' : 'Season & limits'}</h3>
      <dl class="kv">
        <dt>Season</dt><dd>${esc(r.season)}${ev?.season ? ' <span class="muted">(zone-wide)</span>' : ''}</dd>
        <dt>Sport licence</dt><dd>${lim.sport != null ? `<span class="big">${lim.sport}</span> per day` : '—'}</dd>
        <dt>Conservation</dt><dd>${lim.conservation != null ? `<span class="big">${lim.conservation}</span> per day` : '—'}</dd>
        <dt>Size rules</dt><dd>${lim.notes.length ? lim.notes.map(esc).join('<br>') : 'No zone-wide size limit'}</dd>
      </dl>
      <p><b>Full limit text:</b> ${esc(r.limits || 'Closed — no harvest')}</p>
      ${trout && z.aggregateTroutSalmon ? `<p class="muted">Trout &amp; salmon combined: ${esc(z.aggregateTroutSalmon)}</p>` : ''}`);
  } else {
    parts.push(`<p><b>${esc(sp.name)}</b> has no zone-wide entry for FMZ ${zone}, which usually means it is not present in this zone and closed to fishing${ev?.entries.length ? ' — except where a lake rule below opens it' : ''}.</p>`);
  }

  if (lake) {
    if (!exc) {
      parts.push(`<div class="warn-box">⚠️ Lake-specific rules for FMZ ${zone} aren't loaded. Search <b>${esc(lake.name)}</b> on the official FMZ page before keeping fish.</div>`);
    } else if (ev.entries.length) {
      parts.push(`<h3>Lake-specific rules for ${esc(lake.name)}</h3>` + ev.entries.map((e) => `
        <div class="exc">
          <p class="exc-where"><span class="chip">${e.section === 'sanctuary' ? 'Fish sanctuary' : e.section === 'species' ? 'Species exception' : e.section === 'bait' ? 'Bait restriction' : 'Waterbody exception'}</span> ${esc(e.waterbody)}</p>
          <ul class="tight">${e.rules.map((ru) => `<li>${esc(ru.text)}${ru.status ? ` <span class="status ${ru.status.status} mini">${esc(ru.status.label)}</span>` : ''}</li>`).join('')}</ul>
        </div>`).join(''));
    } else {
      parts.push(`<p class="muted">✓ No lake-specific rules for ${esc(sp.name.toLowerCase())} found for <b>${esc(lake.name)}</b> in FMZ ${zone} — zone-wide rules apply. Matching is by lake name, so double-check if the lake goes by another name.</p>`);
    }
  }
  const areas = areaEntries(exc, sp.regKey);
  if (areas.length) {
    parts.push(`<details class="area-rules"><summary>Area-wide rules in FMZ ${zone} that may apply (${areas.length})</summary>` +
      areas.map((e) => `<div class="exc"><p class="exc-where">${esc(e.waterbody)}</p><ul class="tight">${e.rules.map((ru) => `<li>${esc(ru.text)}</li>`).join('')}</ul></div>`).join('') +
      '</details>');
  }
  parts.push(link);
  show('regs', parts.join(''));
}

// ---------- Lake & stocking ----------
function renderLake() {
  const lake = state.lake;
  const sp = state.species;
  if (!lake) {
    show('lake', `<p>No Ontario Aquatic Resource Area record here. Tap directly on a lake or river to see its depth, confirmed fish species and stocking history.</p><div id="nearbyStock"></div>`);
    return;
  }
  const present = sp.araNames.some((n) => lake.species.includes(n));
  const coldWarn = sp.coldWater && lake.thermal === 'Warm';
  const chips = lake.species.filter((n) => !/unidentif|carps and minnows/i.test(n)).map((n) => `<span class="chip ${sp.araNames.includes(n) ? 'hit' : ''}">${esc(n)}</span>`).join('');
  show('lake', `
    <p><b>${esc(lake.name)}</b> <span class="muted">· ${esc(lake.type || '')}</span></p>
    <dl class="kv">
      <dt>Area</dt><dd>${lake.areaHa ? `${num(lake.areaHa)} ha` : '—'}</dd>
      <dt>Max / mean depth</dt><dd>${num(lake.maxDepth, 1)} m / ${num(lake.meanDepth, 1)} m</dd>
      <dt>Water clarity</dt><dd>${lake.secchi ? `${num(lake.secchi, 1)} m Secchi` : '—'}</dd>
      <dt>Thermal type</dt><dd>${esc(lake.thermal || '—')}</dd>
      <dt>${esc(sp.name)}</dt><dd>${present ? '<span class="badge-yes">✓ Recorded in this lake by MNR</span>' : '<span class="badge-no">Not in MNR species records for this lake</span>'}</dd>
    </dl>
    ${coldWarn ? `<div class="warn-box">This is a warm-water lake. ${esc(sp.name)} need cold, oxygenated water and are unlikely here unless stocked.</div>` : ''}
    <h3>Stocking history</h3>
    <div id="stockBody">${loading('Loading stocking records…')}</div>
    <h3>Nearby lakes stocked with ${esc(sp.name.toLowerCase())}</h3>
    <div id="nearbyStock">${loading('Searching within 30 km…')}</div>
    <h3>Species recorded (${lake.species.length})</h3>
    <div class="chips">${chips || '<span class="muted">None listed</span>'}</div>
    <p class="muted">Source: Ontario MNR Aquatic Resource Area data. Lists may include historical records.</p>`);
}

async function loadStocking(id) {
  const sp = state.species;
  const { lat, lon } = state.loc;
  const lake = state.lake;
  // This lake's stocking history
  if (lake && $('stockBody')) {
    try {
      const rows = await getStocking({ lid: lake.lid });
      if (id !== state.loadId || !$('stockBody')) return;
      if (!rows.length) {
        $('stockBody').innerHTML = '<p class="muted">No recreational stocking recorded for this lake in the last 10 years — fish here are wild/natural reproduction.</p>';
      } else {
        const years = [...new Set(rows.map((r) => r.year))];
        const targetRows = rows.filter((r) => sp.stockNames.includes(r.species));
        $('stockBody').innerHTML = `
          <p>${targetRows.length ? `<span class="badge-yes">✓ ${esc(sp.name)} stocked ${targetRows.length}× — most recently ${targetRows[0].year}</span>` : `<span class="badge-no">${esc(sp.name)} not stocked here recently</span>`}</p>
          <table><thead><tr><th>Year</th><th>Species</th><th>Stage</th><th class="num">Fish</th></tr></thead><tbody>
          ${rows.slice(0, 15).map((r) => `<tr class="${sp.stockNames.includes(r.species) ? 'hl' : ''}"><td>${r.year}</td><td>${esc(r.species)}</td><td>${esc(r.stage)}</td><td class="num">${num(r.count)}</td></tr>`).join('')}
          </tbody></table>
          <p class="muted">${rows.length} events across ${years.length} years. Source: MNR recreational fish stocking data.</p>`;
      }
    } catch (e) {
      if ($('stockBody')) $('stockBody').innerHTML = `<p class="muted">Stocking data unavailable: ${esc(e.message)}</p>`;
    }
  }
  // Nearby stocked lakes for the target species
  try {
    const rows = await getStocking({ lat, lon, radiusKm: 30, speciesNames: sp.stockNames });
    if (id !== state.loadId || !$('nearbyStock')) return;
    stockLayer.clearLayers();
    const byLake = new Map();
    for (const r of rows) {
      const k = r.lid || r.lake;
      if (!byLake.has(k)) byLake.set(k, { ...r, total: 0, events: 0 });
      const g = byLake.get(k); g.total += r.count || 0; g.events++;
    }
    const lakes = [...byLake.values()].map((g) => ({ ...g, dist: distKm(lat, lon, g.lat, g.lon) })).sort((a, b) => a.dist - b.dist);
    if (!lakes.length) { $('nearbyStock').innerHTML = `<p class="muted">No ${esc(sp.name.toLowerCase())} stocking within 30 km.</p>`; return; }
    for (const g of lakes) {
      if (g.lat == null) continue;
      L.marker([g.lat, g.lon], { icon: L.divIcon({ className: 'stock-marker', html: '🐟', iconSize: [20, 20] }), title: g.lake })
        .bindPopup(`<b>${esc(g.lake)}</b><br>${esc(sp.name)} stocked ${g.events}× (last ${g.year})<br>${num(g.total)} fish total`)
        .addTo(stockLayer);
    }
    $('nearbyStock').innerHTML = `<table><thead><tr><th>Lake</th><th>Last</th><th class="num">km</th></tr></thead><tbody>
      ${lakes.slice(0, 10).map((g) => `<tr><td><a href="#" data-lat="${g.lat}" data-lon="${g.lon}">${esc(g.lake)}</a></td><td>${g.year}</td><td class="num">${num(g.dist, 1)}</td></tr>`).join('')}
      </tbody></table>`;
    $('nearbyStock').querySelectorAll('a[data-lat]').forEach((a) => a.addEventListener('click', (ev) => {
      ev.preventDefault(); setLocation(Number(a.dataset.lat), Number(a.dataset.lon), { zoom: true });
    }));
  } catch (e) {
    if ($('nearbyStock')) $('nearbyStock').innerHTML = `<p class="muted">Unavailable: ${esc(e.message)}</p>`;
  }
}

function distKm(a, b, c, d) {
  if (c == null) return Infinity;
  const R = 6371; const toR = Math.PI / 180;
  const x = Math.sin(((c - a) * toR) / 2) ** 2 + Math.cos(a * toR) * Math.cos(c * toR) * Math.sin(((d - b) * toR) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// ---------- Weather & solunar ----------
function renderWeather(error) {
  const w = state.weather;
  if (!w) { show('wx', `<p>Weather unavailable${error ? `: ${esc(error)}` : ''}.</p>`); return; }
  const c = w.current;
  const { lat, lon } = state.loc;
  const now = new Date();
  const sol = solunar(now, lat, lon);
  state.sol = sol;
  const todayIdx = 7; // past_days = 7
  const sunrise = new Date(w.daily.sunrise[todayIdx]);
  const sunset = new Date(w.daily.sunset[todayIdx]);
  const trend = w.pressureTrend;
  const arrow = trend <= -1 ? '↓ falling' : trend >= 1 ? '↑ rising' : '→ steady';
  const rating = rateConditions({ pressureTrend: trend, wind: c.wind_speed_10m, cloud: c.cloud_cover, moonPhase: sol?.phase ?? 0.25, species: state.species, now, sunrise, sunset, sol });
  const pSeries = w.hourly.pressure_msl.slice(Math.max(0, w.nowIndex - 24), w.nowIndex + 25);
  show('wx', `
    <p><span class="big">${num(c.temperature_2m, 0)}°C</span> ${esc(WEATHER_CODES[c.weather_code] || '')} <span class="muted">(feels ${num(c.apparent_temperature, 0)}°)</span></p>
    <dl class="kv">
      <dt>Wind</dt><dd>${num(c.wind_speed_10m)} km/h from ${compass(c.wind_direction_10m)} (gusts ${num(c.wind_gusts_10m)})</dd>
      <dt>Pressure</dt><dd>${num(c.pressure_msl, 1)} hPa — ${arrow} (${trend > 0 ? '+' : ''}${num(trend, 1)} in 3 h)</dd>
      <dt>Cloud</dt><dd>${num(c.cloud_cover)}%</dd>
      <dt>Sun</dt><dd>Rise ${time(sunrise)} · Set ${time(sunset)}</dd>
      <dt>Moon</dt><dd>${sol ? `${phaseEmoji(sol.phase)} ${esc(sol.phaseName)} (${Math.round(sol.fraction * 100)}% lit)` : '—'}</dd>
    </dl>
    ${sparkline(pSeries, 24)}
    <p class="muted" style="font-size:.75rem;margin-top:0">Pressure: past 24 h → next 24 h (dot = now)</p>
    ${sol ? `<div class="periods">
      ${sol.majors.map((p) => `<div class="period"><b>Major feed</b>${time(p.start)} – ${time(p.end)}</div>`).join('')}
      ${sol.minors.map((p) => `<div class="period"><b>Minor feed</b>${time(p.start)} – ${time(p.end)}</div>`).join('')}
    </div>` : ''}
    <h3>Fishing outlook for ${esc(state.species.name.toLowerCase())}</h3>
    <p class="stars" aria-label="${rating.stars} out of 5">${'★'.repeat(rating.stars)}${'☆'.repeat(5 - rating.stars)}</p>
    <ul class="tight">${rating.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`);
}

function sparkline(values, nowAt) {
  if (!values?.length) return '';
  const min = Math.min(...values); const max = Math.max(...values);
  const W = 300; const H = 46; const pad = 4;
  const x = (i) => pad + (i / (values.length - 1)) * (W - 2 * pad);
  const y = (v) => H - pad - ((v - min) / (max - min || 1)) * (H - 2 * pad);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ni = Math.min(nowAt, values.length - 1);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Pressure trend">
    <path d="${d}" fill="none" stroke="#2fb5a5" stroke-width="2"/>
    <circle cx="${x(ni)}" cy="${y(values[ni])}" r="3.5" fill="#f2a541"/></svg>`;
}

// ---------- Lures & techniques ----------
function renderTactics() {
  const sp = state.species;
  const season = currentSeason();
  const p = sp.seasons[season];
  const w = state.weather?.current;
  const tips = [];
  if (w) {
    if (state.weather.pressureTrend >= 1.5) tips.push('Post-front: downsize lures, slow down and fish tighter to cover or deeper.');
    if (state.weather.pressureTrend <= -1.5) tips.push('Pre-front: fish are active — cover water with faster, reaction baits.');
    if (w.cloud_cover < 25 && sp.lowLight) tips.push('Bright sun: go deeper or fish shade, weeds and stained water; best bite at dawn/dusk.');
    if (w.wind_speed_10m > 12 && sp.windBonus >= 0.5) tips.push('Windy: start on wind-blown points and shorelines.');
  }
  if (state.lake?.secchi) {
    tips.push(state.lake.secchi >= 4
      ? `Clear water (${num(state.lake.secchi, 1)} m visibility): natural colours, lighter line, fish deeper.`
      : `Stained water (${num(state.lake.secchi, 1)} m visibility): bright/contrasting colours, vibration and rattles.`);
  }
  show('tactics', `
    <p class="muted">${esc(sp.name)} · ${esc(SEASONS[season])}</p>
    <dl class="kv">
      <dt>Target depth</dt><dd><b>${p.depth[0]}–${p.depth[1]} m</b></dd>
      <dt>Ideal water</dt><dd>${sp.tempC[0]}–${sp.tempC[1]} °C</dd>
    </dl>
    <p><b>Where:</b> ${esc(p.where)}</p>
    <h3>Lures &amp; bait</h3>
    <ul class="tight">${p.lures.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <h3>Techniques</h3>
    <ul class="tight">${p.techniques.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    ${tips.length ? `<h3>Today's adjustments</h3><ul class="tight">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <p class="muted">Check bait rules: live baitfish use and transport are restricted by Bait Management Zone.</p>`);
}

// ---------- Best spots ----------
async function runSpots({ quiet = false } = {}) {
  if (map.getZoom() < 12) {
    if (!quiet) toast('Zoom in on a lake (zoom 12+) so the depth chart can be scored.');
    return;
  }
  const sp = state.species;
  const season = currentSeason();
  const profile = sp.seasons[season];
  const b = map.getBounds();
  const view = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  $('spotsBtn').disabled = true;
  show('spots', loading('Reading MNR depth contours and scoring the bottom…'));
  try {
    const w = state.weather?.current;
    const wind = w ? { speed: w.wind_speed_10m, from: w.wind_direction_10m } : null;
    // Score the visible area; if nothing fits, widen the search around the centre (up to ~4x).
    let contours; let spots = []; let cells = 0; let widened = false;
    for (const factor of [1, 2.5]) {
      const cx = (view[0] + view[2]) / 2; const cy = (view[1] + view[3]) / 2;
      const hw = ((view[2] - view[0]) / 2) * factor; const hh = ((view[3] - view[1]) / 2) * factor;
      const bbox = [cx - hw, cy - hh, cx + hw, cy + hh];
      contours = await getContours(bbox);
      ({ spots, cells } = findSpots(contours, profile, sp, wind, { bbox }));
      if (spots.length && spots[0].fit === 1) { widened = factor > 1; break; }
    }
    spotsLayer.clearLayers();
    if (widened) map.fitBounds(L.latLngBounds(spots.map((s) => [s.lat, s.lon])).pad(0.2));
    if (!spots.length) {
      show('spots', `<p>No surveyed depth contours in this view${contours.features?.length ? ` match the ${profile.depth[0]}–${profile.depth[1]} m range` : ''}.</p>
        <p class="muted">MNR contours exist for many, but not all, inland lakes. For the Great Lakes turn on the "Great Lakes depth (CHS NONNA)" layer and look for ${profile.depth[0]}–${profile.depth[1]} m drop-offs.</p>`);
      return;
    }
    for (const s of spots) {
      L.marker([s.lat, s.lon], { icon: L.divIcon({ className: 'spot-marker', html: String(s.rank), iconSize: [28, 28] }), zIndexOffset: 1000 })
        .bindPopup(`<b>#${s.rank} — ${s.rating}% match</b><br>${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}<ul>${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`)
        .addTo(spotsLayer);
    }
    show('spots', `
      <p class="muted">${esc(sp.name)} · ${esc(SEASONS[season])} · target ${profile.depth[0]}–${profile.depth[1]} m · ${cells} chart cells scored${contours.features.length >= 2000 ? ' · zoom in for full detail' : ''}</p>
      ${widened ? '<p class="muted">Nothing in the original view matched, so the search was widened.</p>' : ''}
      ${spots.map((s) => `<div class="spot" data-lat="${s.lat}" data-lon="${s.lon}">
        <div class="spot-num">${s.rank}</div>
        <div><b>${s.rating}% match</b> <span class="muted">· ${s.min === s.max ? s.min : `${s.min}–${s.max}`} m · ${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}</span>
        <ul>${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div></div>`).join('')}
      <p class="muted">Scored from MNR fish-habitat contours: depth match, drop-off steepness and wind. Not for navigation.</p>`);
    $('spotsBody').querySelectorAll('.spot').forEach((el) => el.addEventListener('click', () => map.setView([Number(el.dataset.lat), Number(el.dataset.lon)], Math.max(map.getZoom(), 15))));
  } catch (e) {
    show('spots', `<p>Could not load depth data: ${esc(e.message)}</p>`);
  } finally {
    $('spotsBtn').disabled = false;
  }
}

// ---------- Catch reports ----------
async function loadReports(id) {
  const sp = state.species;
  const { lat, lon } = state.loc;
  const lakeName = state.lake?.name;
  const where = lakeName || 'Ontario';
  const q = encodeURIComponent(`${where} ${sp.name} fishing report`);
  const links = `<div class="links">
    <a href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">Web fishing reports ↗</a>
    <a href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">Videos ↗</a>
    <a href="https://www.google.com/search?q=${encodeURIComponent(`${where} ${sp.name} site:reddit.com`)}" target="_blank" rel="noopener">Reddit ↗</a>
    <a href="https://www.inaturalist.org/observations?lat=${lat}&lng=${lon}&radius=15&taxon_id=${sp.inatTaxonId || ''}" target="_blank" rel="noopener">iNaturalist map ↗</a>
  </div>`;
  if (!sp.inatTaxonId) { show('reports', `<p class="muted">No community records for this species.</p>${links}`); return; }
  try {
    const r = await getCatchReports(lat, lon, sp.inatTaxonId);
    if (id !== state.loadId) return;
    reportsLayer.clearLayers();
    for (const o of r.results) {
      if (o.lat == null) continue;
      L.circleMarker([o.lat, o.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: '#e05fa0', fillOpacity: 0.9 })
        .bindPopup(`<b>${esc(sp.name)}</b> · ${esc(o.date || '')}<br>${esc(o.place || '')}${o.photo ? `<br><img src="${esc(o.photo)}" alt="" style="width:180px;margin-top:4px;border-radius:6px">` : ''}<br><a href="${esc(o.url)}" target="_blank" rel="noopener">View record ↗</a>`)
        .addTo(reportsLayer);
    }
    show('reports', `
      <p>${r.total ? `<b>${num(r.total)}</b> ${esc(sp.name.toLowerCase())} records within ${r.radiusKm} km` : `No community records within ${r.radiusKm} km`}
      <span class="muted">(iNaturalist — many are anglers' catches)</span></p>
      <div class="reports">${r.results.slice(0, 12).map((o) => `
        <a class="report" href="${esc(o.url)}" target="_blank" rel="noopener">
          ${o.photo ? `<img src="${esc(o.photo)}" alt="${esc(sp.name)} photo" loading="lazy">` : ''}
          <div><b>${esc(o.date || 'Undated')}</b><br><span class="muted">${esc((o.place || '').slice(0, 40))}</span></div>
        </a>`).join('')}</div>
      ${links}`);
  } catch (e) {
    show('reports', `<p class="muted">Catch reports unavailable: ${esc(e.message)}</p>${links}`);
  }
}

// ---------- Misc ----------
let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4500);
}

function updateHash() {
  const p = new URLSearchParams();
  p.set('fish', state.species.id);
  if (state.loc) p.set('at', `${state.loc.lat.toFixed(5)},${state.loc.lon.toFixed(5)}`);
  history.replaceState(null, '', `#${p}`);
}

function restoreFromHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const fish = p.get('fish');
  if (fish && speciesById[fish]) { state.species = speciesById[fish]; $('species').value = fish; }
  const at = p.get('at')?.split(',').map(Number);
  if (at?.length === 2 && at.every(Number.isFinite)) setLocation(at[0], at[1], { zoom: true });
}

let lastHash = location.hash;
function updateHashTracked() { lastHash = location.hash; }
window.addEventListener('hashchange', () => { if (location.hash !== lastHash) { updateHashTracked(); restoreFromHash(); } });

fillSelects();
renderTactics();
restoreFromHash();
