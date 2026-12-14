import { SPECIES, SEASONS, speciesById, guessSeason } from './species.js';
import { loadRegulations, seasonStatus, summarizeLimits, zoneUrl } from './regs.js';
import {
  LIO, BATHY_SERVICE, getZone, getLake, getContours, getStocking, getCatchReports,
  getWeather, searchPlace,
} from './services.js';
import { findSpots } from './spots.js';
import { qcDepthLayer, getQcContours, qcLakeAt } from './qc-depth.js';
import { qcZoneAt, qcExceptionsAt, loadQcZone, evaluateQc, qcLinks, zoneLabel } from './qc-regs.js';
import { loadZoneExceptions, matchEntries, evaluate, areaEntries } from './exceptions.js';
import { solunar, phaseEmoji, rateConditions } from './solunar.js';
import { t, initLang, setLang, getLang, locale, applyStatic, onLangChange, officialUrls, compassT, weatherT } from './i18n.js';
import { speciesName, seasonLabel, seasonProfile, dataSpeciesName, stageName } from './species-i18n.js';

initLang();

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const time = (d) => d ? d.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }) : '—';
const num = (n, d = 0) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString(locale(), { maximumFractionDigits: d }));

const state = {
  species: speciesById[localStorage.getItem('ff.species')] || SPECIES[0],
  seasonMode: 'auto',
  waterTemp: null,
  loc: null,
  zone: null,
  lake: null,
  qcLake: null,
  qcZone: null,
  qcExc: [],
  weather: null,
  sol: null,
  loadId: 0,
};

// ---------- Map ----------
const map = L.map('map', { zoomControl: false }).setView([45.2, -79.0], 6);
let zoomCtl = null;
function buildZoomControl() {
  if (zoomCtl) zoomCtl.remove();
  zoomCtl = L.control.zoom({ zoomInTitle: t('map.zoomIn'), zoomOutTitle: t('map.zoomOut') }).addTo(map);
}
buildZoomControl();
const base = {
  street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }),
  sat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery © Esri' }),
  topo: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '© Esri' }),
};
base.street.addTo(map);

const overlays = {
  contours: L.esri.dynamicMapLayer({ url: BATHY_SERVICE, layers: [30], opacity: 0.9, attribution: 'Bathymetry © Ontario MNR (OGL-Ontario)' }),
  fmz: L.esri.dynamicMapLayer({ url: `${LIO}/LIO_Open07/MapServer`, layers: [14], opacity: 0.8, attribution: 'FMZ © Ontario MNR' }),
  nonna: L.tileLayer.wms('https://nonna-geoserver.data.chs-shc.ca/geoserver/wms', { layers: 'nonna:NONNA 100', format: 'image/png', transparent: true, opacity: 0.7, attribution: 'CHS NONNA — not for navigation' }),
  seamarks: L.tileLayer('https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenSeaMap' }),
  qcDepth: qcDepthLayer(L),
};
const spotsLayer = L.layerGroup().addTo(map);
const stockLayer = L.layerGroup().addTo(map);
const reportsLayer = L.layerGroup().addTo(map);
overlays.contours.addTo(map);
overlays.fmz.addTo(map);
overlays.qcDepth.addTo(map);
let layerCtl = null;
function buildLayerControl() {
  if (layerCtl) layerCtl.remove();
  const named = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [t(`map.${k}`), v]));
  layerCtl = L.control.layers(named(base), named({ ...overlays, spots: spotsLayer, stocked: stockLayer, reports: reportsLayer }), { collapsed: true }).addTo(map);
}
buildLayerControl();
L.control.scale({ metric: true, imperial: false }).addTo(map);
let youMarker = null;
// Keep Leaflet in sync when the layout changes size (header wrapping, rotation, panels).
new ResizeObserver(() => map.invalidateSize()).observe($('map'));

map.on('click', (e) => setLocation(e.latlng.lat, e.latlng.lng, { zoom: false }));

// ---------- Controls ----------
function fillSelects() {
  $('species').innerHTML = SPECIES.map((s) => `<option value="${s.id}">${esc(speciesName(s))}</option>`).join('');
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
  $('season').innerHTML = `<option value="auto">${esc(t('ctl.auto', { season: auto }))}</option>` +
    Object.keys(SEASONS).map((k) => `<option value="${k}">${esc(seasonLabel(k))}</option>`).join('');
  $('season').value = state.seasonMode;
}
function guessSeasonLabel() {
  const mode = state.seasonMode; state.seasonMode = 'auto';
  const s = currentSeason(); state.seasonMode = mode;
  return seasonLabel(s);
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
  if (!navigator.geolocation) return toast(t('gps.none'));
  $('gpsBtn').disabled = true;
  navigator.geolocation.getCurrentPosition(
    (p) => { $('gpsBtn').disabled = false; setLocation(p.coords.latitude, p.coords.longitude, { zoom: true, accuracy: p.coords.accuracy }); },
    (err) => { $('gpsBtn').disabled = false; toast(t('gps.fail', { msg: err.message })); },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
});

$('searchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('search').value.trim();
  if (!q) return;
  const list = $('searchResults');
  list.hidden = false; list.innerHTML = `<li class="loading">${t('search.busy')}</li>`;
  try {
    const results = await searchPlace(q);
    if (!results.length) { list.innerHTML = `<li class="loading">${t('search.none')}</li>`; return; }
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
    list.innerHTML = `<li class="loading">${esc(t('search.fail', { msg: err.message }))}</li>`;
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
  youMarker = L.marker([lat, lon], { title: t('map.you') }).addTo(map);
  if (accuracy) L.circle([lat, lon], { radius: accuracy, weight: 1, fillOpacity: 0.08 }).addTo(spotsLayer);
  if (zoom) map.setView([lat, lon], Math.max(map.getZoom(), 13));
  updateHash();
  $('mapHint').dataset.i18n = 'map.hintMore'; $('mapHint').textContent = t('map.hintMore');

  show('loc', `<p>${lat.toFixed(5)}, ${lon.toFixed(5)}</p>${loading(t('load.lookup'))}`);
  show('regs', loading(t('load.regs')));
  show('lake', loading(t('load.lake')));
  show('wx', loading(t('load.wx')));
  show('reports', loading(t('load.reports')));
  $('spotsCard').hidden = true;
  renderTactics();

  const lakeP = getLake(lat, lon).catch(() => null);
  const qcP = qcLakeAt(lat, lon).catch(() => null);
  const qcZoneP = qcZoneAt(lat, lon).catch(() => null);
  const qcExcP = qcExceptionsAt(lat, lon).catch(() => []);
  const zoneP = getZone(lat, lon).catch(() => null);
  const wxP = getWeather(lat, lon).catch((e) => ({ error: e.message }));

  const [lake, zone, qcLake, qcZone, qcExc] = await Promise.all([lakeP, zoneP, qcP, qcZoneP, qcExcP]);
  if (id !== state.loadId) return;
  state.lake = lake;
  state.qcLake = lake ? null : qcLake;
  // Ontario rules win where both answer (border waters are listed in Ontario's zones too).
  state.qcZone = (zone ?? lake?.zone) ? null : qcZone;
  state.qcExc = state.qcZone ? qcExc : [];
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

  if ((lake || state.qcLake) && map.getZoom() >= 12) runSpots({ quiet: true });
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
      <dt>${t('loc.coords')}</dt><dd>${lat.toFixed(5)}, ${lon.toFixed(5)}</dd>
      <dt>${t('loc.water')}</dt><dd>${lake ? `<b>${esc(lake.name)}</b>` : state.qcLake ? `<b>${esc(state.qcLake.name)}</b> <span class="muted">(Québec)</span>` : `<span class="muted">${t('loc.noLake')}</span>`}</dd>
      <dt>${t('loc.zone')}</dt><dd>${state.zone ? `<b>${getLang() === 'fr' ? 'ZGP' : 'FMZ'} ${state.zone}</b>` : state.qcZone ? `<b>Zone ${esc(state.qcZone.name.replace(/^Zone\s*/, ''))}</b> <span class="muted">(Québec)</span>` : `<span class="muted">${t('loc.noZone')}</span>`}</dd>
    </dl>`);
}

// ---------- Regulations ----------
const statusIcon = (st) => (st === 'open' ? '✅' : st === 'closed' ? '⛔' : st === 'release' ? '↩️' : 'ℹ️');
const statusPill = (st) => `<span class="status ${st.status}">${statusIcon(st.status)} ${esc(st.label)}</span>`;

// "Big Rideau Lake - …, The Bog and Long Island" is part of a lake; "Lake Nipissing - including the
// waters of …" or "Balsam Lake - Bexley Township" is the whole lake.
function isPartialArea(waterbody) {
  const rest = String(waterbody).split(/ - | — /).slice(1).join(' - ');
  if (!rest || /^including\b/i.test(rest.trim())) return false;
  return /\b(vicinity|bay|bays|island|islands|creek|river|narrows|mouth|inlet|outlet|portion|part of|area|metres|north of|south of|east of|west of|between|upstream|downstream|arm|channel|point|shoal|dam|falls|rapids)\b/i.test(rest);
}

// The part of several section names they all share, cut at a closing bracket: "Lac X ( 45°08' N., 72°16' O. )".
function sharedName(names) {
  let p = names[0] || '';
  for (const n of names) while (!n.startsWith(p)) p = p.slice(0, -1);
  const cut = p.lastIndexOf(')');
  return (cut > 0 ? p.slice(0, cut + 1) : p).trim() || names[0];
}

// Status pill for one Québec evaluation (zone, one waterbody, or one section of it).
function qcHead(x) {
  const fmtD = (d) => d.toLocaleDateString(locale(), { month: 'long', day: 'numeric' });
  const active = x.active || [];
  const release = active.length && !active.some((r) => r.closed) && active.every((r) => /^0\b/.test(r.row[1]));
  if (x.status === 'mixed') return { status: 'check', label: t('qc.mixed') };
  const label = x.status === 'open'
    ? (release ? t('st.release') : (() => { const end = active.map((r) => r.to).sort((p, q) => p - q)[0]; return end ? t('st.openUntil', { date: fmtD(end) }) : t('st.openYear'); })())
    : x.status === 'closed' ? (x.nextOpen ? t('st.closedOpens', { date: fmtD(x.nextOpen) }) : (x.rows.length && x.rows.every((r) => r.closed) ? t('st.closedYear') : t('st.closed')))
    : t('st.check');
  return { status: release ? 'release' : x.status === 'unknown' ? 'check' : x.status, label };
}

function qcRowsHtml(rows) {
  const now = new Date();
  return rows.map((r) => {
    const [species, limit, length, gear, note] = r.row;
    const cur = r.from && r.from <= now && now <= r.to;
    return `<div class="exc${cur ? ' current' : ''}">
      <p class="exc-where"><b>${esc(r.period)}</b>${cur ? ` <span class="status ${r.closed ? 'closed' : 'open'} mini">${t('qc.now')}</span>` : ''}</p>
      <dl class="kv">
        <dt>${t('qc.species')}</dt><dd>${esc(species)}</dd>
        <dt>${t('qc.limit')}</dt><dd>${esc(limit || '—')}</dd>
        ${length ? `<dt>${t('qc.length')}</dt><dd>${esc(length)}</dd>` : ''}
        ${gear ? `<dt>${t('qc.gear')}</dt><dd>${esc(gear)}</dd>` : ''}
        ${note ? `<dt>${t('qc.note')}</dt><dd>${esc(note)}</dd>` : ''}
      </dl></div>`;
  }).join('');
}

async function renderQcRegs() {
  const sp = state.species; const qz = state.qcZone; const lang = getLang();
  const data = await loadQcZone(qz.id);
  if (qz !== state.qcZone || sp !== state.species) return;
  if (!data) {
    show('regs', `<p>${t('qc.noData', { zone: esc(qz.name) })}</p><div class="links"><a href="${t('regs.qcUrl')}" target="_blank" rel="noopener">${t('regs.qcLink')}</a></div>`);
    return;
  }
  const ev = evaluateQc(data, state.qcExc.map((e) => e.id), sp.regKey || sp.id, lang);
  const links = qcLinks(data, lang);
  const zname = zoneLabel(data, lang);
  const fish = esc(speciesName(sp).toLowerCase());
  const parts = [];
  if (ev.split) {
    // A waterbody split into sections with different rules: show each one.
    parts.push(`<p>${statusPill(qcHead(ev))}</p><p class="muted">${t('qc.mixedHelp', { n: ev.sections.length })} · ${t('qc.season')}</p>`);
    if (ev.status !== 'mixed') parts.push(`<p class="muted">${t('qc.splitSame')}</p>`);
    for (const x of ev.sections) {
      const h = qcHead(x);
      parts.push(`<details class="area-rules"><summary><span class="status ${h.status} mini">${esc(h.label)}</span> ${esc(x.exception.name[lang])}</summary>
        ${x.sameAsZone ? `<p class="muted">${t('qc.sameAsZone', { fish, zone: zname })}</p>` : ''}${qcRowsHtml(x.rows)}</details>`);
    }
  } else {
    const exName = ev.exception?.name[lang];
    parts.push(`<p>${statusPill(qcHead(ev))}</p><p class="muted">${esc(exName && !ev.sameAsZone ? t('qc.lakeRule') : t('qc.zoneRule', { zone: zname }))} · ${t('qc.season')}</p>`);
    if (exName) parts.push(`<p class="exc-where"><span class="chip">${t('sec.waterbody')}</span> ${esc(ev.allSections ? sharedName(ev.sections.map((x) => x.exception.name[lang])) : exName)}</p>`);
    if (ev.allSections) parts.push(`<p class="muted">${t('qc.allSections', { n: ev.sections.length })}</p>`);
    if (ev.sameAsZone) parts.push(`<p class="muted">${t('qc.sameAsZone', { fish, zone: zname })}</p>`);
    if (ev.rows.length && ev.rows[0].other) parts.push(`<p class="muted">${t('qc.otherSpecies', { fish })}</p>`);
    if (ev.rows.length) parts.push(`<h3>${t('qc.periods')}</h3>` + qcRowsHtml(ev.rows));
    else parts.push(`<p>${t('qc.noEntry', { fish: esc(speciesName(sp)), zone: zname })}</p>`);
  }
  const used = new Set(ev.sections.map((x) => x.exception));
  const otherExc = ev.exceptions.filter((e) => !used.has(e));
  if (otherExc.length && ev.sections.length) parts.push(`<div class="warn-box">${t('qc.moreExc')}<ul class="tight">${otherExc.map((e) => `<li>${esc(e.name[lang])}</li>`).join('')}</ul></div>`);
  if (!ev.exceptions.length) parts.push(`<p class="muted">${t('qc.noExc', { n: data.exceptions.length, zone: zname })}</p>`);
  parts.push(`<p class="muted">${t('qc.territories')}</p>`);
  parts.push(`<div class="links"><a href="${links.rules}" target="_blank" rel="noopener">${t('qc.linkRules', { zone: zname })}</a><a href="${links.zone}" target="_blank" rel="noopener">${t('qc.linkZone', { zone: zname })}</a></div>`);
  show('regs', parts.join(''));
}

async function renderRegs() {
  const sp = state.species;
  const zone = state.zone;
  if (!zone && state.qcZone) return renderQcRegs();
  if (!zone) {
    show('regs', `<p>${t(state.qcLake ? 'regs.quebec' : 'regs.outside')}</p><div class="links"><a href="${t('regs.qcUrl')}" target="_blank" rel="noopener">${t('regs.qcLink')}</a></div>`);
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
  const link = `<div class="links"><a href="${zoneUrl(zone)}" target="_blank" rel="noopener">${t('regs.fullZone', { zone })}</a><a href="https://www.lioapplications.lrc.gov.on.ca/fishonline/Index.html?viewer=FishONLine.FishONLine&locale=${getLang() === 'fr' ? 'fr-CA' : 'en-US'}" target="_blank" rel="noopener">Fish ON-Line ↗</a></div>`;

  // Headline status: a lake rule beats the zone-wide rule; an active sanctuary beats both.
  const zoneSt = r ? seasonStatus(r.season) : null;
  let headline = ev?.season || zoneSt;
  let source = ev?.season ? t('regs.lakeRule', { lake: lake.name }) : t('regs.zoneRule', { zone });
  // A closure for the whole lake sets the headline; one for a bay, island or creek is a warning.
  const closedNow = ev?.sanctuaryNow || [];
  const partial = closedNow.filter(isPartialArea);
  if (closedNow.length > partial.length) {
    headline = { status: 'closed', label: t('regs.noFishing') };
    source = t('regs.appliesWhole');
  }

  const parts = [];
  if (headline) parts.push(`<p>${statusPill(headline)}</p><p class="muted">${esc(source)} · ${t('regs.year', { year: regs.year })}</p>`);
  if (partial.length) parts.push(`<div class="warn-box">${t('regs.partClosed')}<ul class="tight">${partial.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`);
  if (ev?.ambiguous) parts.push(`<div class="warn-box">${t('regs.ambiguous')}</div>`);

  if (r) {
    const lim = summarizeLimits(r.limits);
    const trout = ['lake_trout', 'brook_trout', 'rainbow_trout', 'brown_trout', 'splake', 'pacific_salmon', 'atlantic_salmon'].includes(sp.regKey);
    const overridden = ev?.limits.length > 0 || !!ev?.season;
    parts.push(`
      <h3>${esc(overridden ? t('regs.zoneOverridden') : t('regs.seasonLimits'))}</h3>
      <dl class="kv">
        <dt>${t('regs.season')}</dt><dd>${esc(r.season)}${ev?.season ? ` <span class="muted">${t('regs.zoneWide')}</span>` : ''}</dd>
        <dt>${t('regs.sport')}</dt><dd>${lim.sport != null ? `<span class="big">${lim.sport}</span> ${t('regs.perDay')}` : '—'}</dd>
        <dt>${t('regs.cons')}</dt><dd>${lim.conservation != null ? `<span class="big">${lim.conservation}</span> ${t('regs.perDay')}` : '—'}</dd>
        <dt>${t('regs.size')}</dt><dd>${lim.notes.length ? lim.notes.map(esc).join('<br>') : t('regs.noSize')}</dd>
      </dl>
      <p><b>${t('regs.fullLimit')}</b> ${esc(r.limits || t('regs.closedNoHarvest'))}</p>
      ${trout && z.aggregateTroutSalmon ? `<p class="muted">${t('regs.aggregate', { text: esc(z.aggregateTroutSalmon) })}</p>` : ''}`);
  } else {
    parts.push(`<p>${t('regs.noEntry', { fish: esc(speciesName(sp)), zone, except: ev?.entries.length ? t('regs.noEntryExcept') : '' })}</p>`);
  }

  if (lake) {
    if (!exc) {
      parts.push(`<div class="warn-box">${t('regs.excMissing', { zone, lake: esc(lake.name) })}</div>`);
    } else if (ev.entries.length) {
      parts.push(`<h3>${t('regs.lakeRules', { lake: esc(lake.name) })}</h3>` + ev.entries.map((e) => `
        <div class="exc">
          <p class="exc-where"><span class="chip">${t(`sec.${['sanctuary', 'species', 'bait'].includes(e.section) ? e.section : 'waterbody'}`)}</span> ${esc(e.waterbody)}</p>
          <ul class="tight">${e.rules.map((ru) => `<li>${esc(ru.text)}${ru.status ? ` <span class="status ${ru.status.status} mini">${esc(ru.status.label)}</span>` : ''}</li>`).join('')}</ul>
        </div>`).join(''));
    } else {
      parts.push(`<p class="muted">${t('regs.noLakeRules', { fish: esc(speciesName(sp).toLowerCase()), lake: esc(lake.name), zone })}</p>`);
    }
  }
  const areas = areaEntries(exc, sp.regKey);
  if (areas.length) {
    parts.push(`<details class="area-rules"><summary>${t('regs.areaRules', { zone, n: areas.length })}</summary>` +
      areas.map((e) => `<div class="exc"><p class="exc-where">${esc(e.waterbody)}</p><ul class="tight">${e.rules.map((ru) => `<li>${esc(ru.text)}</li>`).join('')}</ul></div>`).join('') +
      '</details>');
  }
  if (t('regs.englishNote')) parts.push(`<p class="muted">${t('regs.englishNote')}</p>`);
  parts.push(link);
  show('regs', parts.join(''));
}

// ---------- Lake & stocking ----------
function renderLake() {
  const lake = state.lake;
  const sp = state.species;
  if (!lake && state.qcLake) {
    const q = state.qcLake;
    show('lake', `
      <p><b>${esc(q.name)}</b> <span class="muted">· Québec</span></p>
      <dl class="kv">
        <dt>${t('lake.qcDeepest')}</dt><dd>${num(q.maxDepth, 1)} m</dd>
        <dt>${t('lake.qcSurvey')}</dt><dd>${esc(q.producer || '—')}${q.year ? ` · ${q.year}` : ''}</dd>
      </dl>
      <p class="muted">${t('lake.qcNote')}</p><div id="nearbyStock"></div>`);
    return;
  }
  if (!lake) {
    show('lake', `<p>${t('lake.none')}</p><div id="nearbyStock"></div>`);
    return;
  }
  const present = sp.araNames.some((n) => lake.species.includes(n));
  const coldWarn = sp.coldWater && lake.thermal === 'Warm';
  const chips = lake.species.filter((n) => !/unidentif|carps and minnows/i.test(n)).map((n) => `<span class="chip ${sp.araNames.includes(n) ? 'hit' : ''}">${esc(dataSpeciesName(n))}</span>`).join('');
  show('lake', `
    <p><b>${esc(lake.name)}</b> <span class="muted">· ${esc(lake.type ? t(`lake.type.${lake.type}`) : '')}</span></p>
    <dl class="kv">
      <dt>${t('lake.area')}</dt><dd>${lake.areaHa ? `${num(lake.areaHa)} ha` : '—'}</dd>
      <dt>${t('lake.depth')}</dt><dd>${num(lake.maxDepth, 1)} m / ${num(lake.meanDepth, 1)} m</dd>
      <dt>${t('lake.clarity')}</dt><dd>${lake.secchi ? t('lake.secchi', { m: num(lake.secchi, 1) }) : '—'}</dd>
      <dt>${t('lake.thermal')}</dt><dd>${esc(lake.thermal ? t(`lake.therm.${lake.thermal}`) : '—')}</dd>
      <dt>${esc(speciesName(sp))}</dt><dd>${present ? `<span class="badge-yes">${t('lake.present')}</span>` : `<span class="badge-no">${t('lake.absent')}</span>`}</dd>
    </dl>
    ${coldWarn ? `<div class="warn-box">${t('lake.warm', { fish: esc(speciesName(sp)) })}</div>` : ''}
    <h3>${t('lake.stockHist')}</h3>
    <div id="stockBody">${loading(t('load.stock'))}</div>
    <h3>${t('lake.nearbyStocked', { fish: esc(speciesName(sp).toLowerCase()) })}</h3>
    <div id="nearbyStock">${loading(t('load.nearby'))}</div>
    <h3>${t('lake.speciesRec', { n: lake.species.length })}</h3>
    <div class="chips">${chips || `<span class="muted">${t('lake.noneListed')}</span>`}</div>
    <p class="muted">${t('lake.source')}</p>`);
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
        $('stockBody').innerHTML = `<p class="muted">${t('stock.none')}</p>`;
      } else {
        const years = [...new Set(rows.map((r) => r.year))];
        const targetRows = rows.filter((r) => sp.stockNames.includes(r.species));
        $('stockBody').innerHTML = `
          <p>${targetRows.length ? `<span class="badge-yes">${t('stock.yes', { fish: esc(speciesName(sp)), n: targetRows.length, year: targetRows[0].year })}</span>` : `<span class="badge-no">${t('stock.no', { fish: esc(speciesName(sp)) })}</span>`}</p>
          <table><thead><tr><th>${t('stock.year')}</th><th>${t('stock.species')}</th><th>${t('stock.stage')}</th><th class="num">${t('stock.fish')}</th></tr></thead><tbody>
          ${rows.slice(0, 15).map((r) => `<tr class="${sp.stockNames.includes(r.species) ? 'hl' : ''}"><td>${r.year}</td><td>${esc(dataSpeciesName(r.species))}</td><td>${esc(stageName(r.stage))}</td><td class="num">${num(r.count)}</td></tr>`).join('')}
          </tbody></table>
          <p class="muted">${t('stock.summary', { n: rows.length, y: years.length })}</p>`;
      }
    } catch (e) {
      if ($('stockBody')) $('stockBody').innerHTML = `<p class="muted">${esc(t('stock.fail', { msg: e.message }))}</p>`;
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
    if (!lakes.length) { $('nearbyStock').innerHTML = `<p class="muted">${t('stock.noneNear', { fish: esc(speciesName(sp).toLowerCase()) })}</p>`; return; }
    for (const g of lakes) {
      if (g.lat == null) continue;
      L.marker([g.lat, g.lon], { icon: L.divIcon({ className: 'stock-marker', html: '🐟', iconSize: [20, 20] }), title: g.lake })
        .bindPopup(`<b>${esc(g.lake)}</b><br>${t('stock.popup', { fish: esc(speciesName(sp)), n: g.events, year: g.year, total: num(g.total) })}`)
        .addTo(stockLayer);
    }
    $('nearbyStock').innerHTML = `<table><thead><tr><th>${t('stock.lake')}</th><th>${t('stock.last')}</th><th class="num">km</th></tr></thead><tbody>
      ${lakes.slice(0, 10).map((g) => `<tr><td><a href="#" data-lat="${g.lat}" data-lon="${g.lon}">${esc(g.lake)}</a></td><td>${g.year}</td><td class="num">${num(g.dist, 1)}</td></tr>`).join('')}
      </tbody></table>`;
    $('nearbyStock').querySelectorAll('a[data-lat]').forEach((a) => a.addEventListener('click', (ev) => {
      ev.preventDefault(); setLocation(Number(a.dataset.lat), Number(a.dataset.lon), { zoom: true });
    }));
  } catch (e) {
    if ($('nearbyStock')) $('nearbyStock').innerHTML = `<p class="muted">${esc(t('unavailable', { msg: e.message }))}</p>`;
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
  if (!w) { show('wx', `<p>${esc(t('wx.none', { err: error ? `: ${error}` : '' }))}</p>`); return; }
  const c = w.current;
  const { lat, lon } = state.loc;
  const now = new Date();
  const sol = solunar(now, lat, lon);
  state.sol = sol;
  const todayIdx = 7; // past_days = 7
  const sunrise = new Date(w.daily.sunrise[todayIdx]);
  const sunset = new Date(w.daily.sunset[todayIdx]);
  const trend = w.pressureTrend;
  const arrow = trend <= -1 ? t('wx.falling') : trend >= 1 ? t('wx.rising') : t('wx.steady');
  const rating = rateConditions({ pressureTrend: trend, wind: c.wind_speed_10m, cloud: c.cloud_cover, moonPhase: sol?.phase ?? 0.25, species: state.species, now, sunrise, sunset, sol });
  const pSeries = w.hourly.pressure_msl.slice(Math.max(0, w.nowIndex - 24), w.nowIndex + 25);
  show('wx', `
    <p><span class="big">${num(c.temperature_2m, 0)}°C</span> ${esc(weatherT(c.weather_code))} <span class="muted">${t('wx.feels', { t: num(c.apparent_temperature, 0) })}</span></p>
    <dl class="kv">
      <dt>${t('wx.wind')}</dt><dd>${t('wx.windText', { speed: num(c.wind_speed_10m), dir: compassT(c.wind_direction_10m), gust: num(c.wind_gusts_10m) })}</dd>
      <dt>${t('wx.pressure')}</dt><dd>${num(c.pressure_msl, 1)} hPa — ${arrow} (${trend > 0 ? '+' : ''}${num(trend, 1)} ${t('wx.in3h')})</dd>
      <dt>${t('wx.cloud')}</dt><dd>${num(c.cloud_cover)}${getLang() === 'fr' ? ' ' : ''}%</dd>
      <dt>${t('wx.sun')}</dt><dd>${t('wx.sunText', { rise: time(sunrise), set: time(sunset) })}</dd>
      <dt>${t('wx.moon')}</dt><dd>${sol ? `${phaseEmoji(sol.phase)} ${esc(sol.phaseName)} (${t('wx.lit', { n: Math.round(sol.fraction * 100) })})` : '—'}</dd>
    </dl>
    ${sparkline(pSeries, 24)}
    <p class="muted" style="font-size:.75rem;margin-top:0">${t('wx.sparkNote')}</p>
    ${sol ? `<div class="periods">
      ${sol.majors.map((p) => `<div class="period"><b>${t('wx.major')}</b>${time(p.start)} – ${time(p.end)}</div>`).join('')}
      ${sol.minors.map((p) => `<div class="period"><b>${t('wx.minor')}</b>${time(p.start)} – ${time(p.end)}</div>`).join('')}
    </div>` : ''}
    <h3>${t('wx.outlook', { fish: esc(speciesName(state.species).toLowerCase()) })}</h3>
    <p class="stars" aria-label="${t('wx.stars', { n: rating.stars })}">${'★'.repeat(rating.stars)}${'☆'.repeat(5 - rating.stars)}</p>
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
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${t('wx.sparkAria')}">
    <path d="${d}" fill="none" stroke="#2fb5a5" stroke-width="2"/>
    <circle cx="${x(ni)}" cy="${y(values[ni])}" r="3.5" fill="#f2a541"/></svg>`;
}

// ---------- Lures & techniques ----------
function renderTactics() {
  const sp = state.species;
  const season = currentSeason();
  const p = seasonProfile(sp, season);
  const w = state.weather?.current;
  const tips = [];
  if (w) {
    if (state.weather.pressureTrend >= 1.5) tips.push(t('tip.postFront'));
    if (state.weather.pressureTrend <= -1.5) tips.push(t('tip.preFront'));
    if (w.cloud_cover < 25 && sp.lowLight) tips.push(t('tip.sun'));
    if (w.wind_speed_10m > 12 && sp.windBonus >= 0.5) tips.push(t('tip.wind'));
  }
  if (state.lake?.secchi) {
    tips.push(state.lake.secchi >= 4
      ? t('tip.clear', { m: num(state.lake.secchi, 1) })
      : t('tip.stained', { m: num(state.lake.secchi, 1) }));
  }
  show('tactics', `
    <p class="muted">${esc(speciesName(sp))} · ${esc(seasonLabel(season))}</p>
    <dl class="kv">
      <dt>${t('tac.depth')}</dt><dd><b>${p.depth[0]}–${p.depth[1]} m</b></dd>
      <dt>${t('tac.ideal')}</dt><dd>${sp.tempC[0]}–${sp.tempC[1]} °C</dd>
    </dl>
    <p><b>${t('tac.where')}</b> ${esc(p.where)}</p>
    <h3>${t('tac.lures')}</h3>
    <ul class="tight">${p.lures.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <h3>${t('tac.techniques')}</h3>
    <ul class="tight">${p.techniques.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    ${tips.length ? `<h3>${t('tac.today')}</h3><ul class="tight">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <p class="muted">${t('tac.baitNote')}</p>`);
}

// ---------- Best spots ----------
async function runSpots({ quiet = false } = {}) {
  if (map.getZoom() < 12) {
    if (!quiet) toast(t('spots.zoom'));
    return;
  }
  const sp = state.species;
  const season = currentSeason();
  const profile = seasonProfile(sp, season);
  const b = map.getBounds();
  const view = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  $('spotsBtn').disabled = true;
  show('spots', loading(t('load.spots')));
  try {
    const w = state.weather?.current;
    const wind = w ? { speed: w.wind_speed_10m, from: w.wind_direction_10m } : null;
    // Score the visible area; if nothing fits, widen the search around the centre (up to ~4x).
    let contours; let spots = []; let cells = 0; let widened = false;
    for (const factor of [1, 2.5]) {
      const cx = (view[0] + view[2]) / 2; const cy = (view[1] + view[3]) / 2;
      const hw = ((view[2] - view[0]) / 2) * factor; const hh = ((view[3] - view[1]) / 2) * factor;
      const bbox = [cx - hw, cy - hh, cx + hw, cy + hh];
      const [on, qc] = await Promise.all([getContours(bbox).catch(() => ({ features: [] })), getQcContours(bbox).catch(() => ({ features: [] }))]);
      contours = { type: 'FeatureCollection', features: [...(on.features || []), ...qc.features] };
      ({ spots, cells } = findSpots(contours, profile, sp, wind, { bbox }));
      if (spots.length && spots[0].fit === 1) { widened = factor > 1; break; }
    }
    spotsLayer.clearLayers();
    if (widened) map.fitBounds(L.latLngBounds(spots.map((s) => [s.lat, s.lon])).pad(0.2));
    if (!spots.length) {
      show('spots', `<p>${esc(t('spots.none', { match: contours.features?.length ? t('spots.noneMatch', { a: profile.depth[0], b: profile.depth[1] }) : '' }))}</p>
        <p class="muted">${esc(t(/river|stream|creek|rivi/i.test(state.lake?.type || state.lake?.name || '') ? 'spots.river' : 'spots.noneHelp', { a: profile.depth[0], b: profile.depth[1] }))}</p>`);
      return;
    }
    for (const s of spots) {
      L.marker([s.lat, s.lon], { icon: L.divIcon({ className: 'spot-marker', html: String(s.rank), iconSize: [28, 28] }), zIndexOffset: 1000 })
        .bindPopup(`<b>#${s.rank} — ${t('spots.match', { n: s.rating })}</b><br>${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}<ul>${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`)
        .addTo(spotsLayer);
    }
    show('spots', `
      <p class="muted">${esc(speciesName(sp))} · ${esc(seasonLabel(season))} · ${t('spots.target', { a: profile.depth[0], b: profile.depth[1] })} · ${t('spots.cells', { n: num(cells) })}${contours.features.length >= 2000 ? ` · ${t('spots.zoomMore')}` : ''}</p>
      ${widened ? `<p class="muted">${t('spots.widened')}</p>` : ''}
      ${spots.map((s) => `<div class="spot" data-lat="${s.lat}" data-lon="${s.lon}">
        <div class="spot-num">${s.rank}</div>
        <div><b>${t('spots.match', { n: s.rating })}</b> <span class="muted">· ${s.min === s.max ? s.min : `${s.min}–${s.max}`} m · ${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}</span>
        <ul>${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div></div>`).join('')}
      <p class="muted">${t('spots.foot')}</p>`);
    $('spotsBody').querySelectorAll('.spot').forEach((el) => el.addEventListener('click', () => map.setView([Number(el.dataset.lat), Number(el.dataset.lon)], Math.max(map.getZoom(), 15))));
  } catch (e) {
    show('spots', `<p>${esc(t('spots.fail', { msg: e.message }))}</p>`);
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
  const q = encodeURIComponent(`${where} ${speciesName(sp)} ${t('rep.query')}`);
  const links = `<div class="links">
    <a href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">${t('rep.web')}</a>
    <a href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">${t('rep.videos')}</a>
    <a href="https://www.google.com/search?q=${encodeURIComponent(`${where} ${speciesName(sp)} site:reddit.com`)}" target="_blank" rel="noopener">Reddit ↗</a>
    <a href="https://www.inaturalist.org/observations?locale=${getLang()}&lat=${lat}&lng=${lon}&radius=15&taxon_id=${sp.inatTaxonId || ''}" target="_blank" rel="noopener">${t('rep.inat')}</a>
  </div>`;
  if (!sp.inatTaxonId) { show('reports', `<p class="muted">${t('rep.noTaxon')}</p>${links}`); return; }
  try {
    const r = await getCatchReports(lat, lon, sp.inatTaxonId);
    if (id !== state.loadId) return;
    reportsLayer.clearLayers();
    for (const o of r.results) {
      if (o.lat == null) continue;
      L.circleMarker([o.lat, o.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: '#e05fa0', fillOpacity: 0.9 })
        .bindPopup(`<b>${esc(speciesName(sp))}</b> · ${esc(o.date || '')}<br>${esc(o.place || '')}${o.photo ? `<br><img src="${esc(o.photo)}" alt="" style="width:180px;margin-top:4px;border-radius:6px">` : ''}<br><a href="${esc(o.url)}" target="_blank" rel="noopener">${t('rep.view')}</a>`)
        .addTo(reportsLayer);
    }
    show('reports', `
      <p>${r.total ? t('rep.count', { n: num(r.total), fish: esc(speciesName(sp).toLowerCase()), km: r.radiusKm }) : t('rep.none', { km: r.radiusKm })}
      <span class="muted">${t('rep.note')}</span></p>
      <div class="reports">${r.results.slice(0, 12).map((o) => `
        <a class="report" href="${esc(o.url)}" target="_blank" rel="noopener">
          ${o.photo ? `<img src="${esc(o.photo)}" alt="${esc(t('rep.photo', { fish: speciesName(sp) }))}" loading="lazy">` : ''}
          <div><b>${esc(o.date || t('rep.undated'))}</b><br><span class="muted">${esc((o.place || '').slice(0, 40))}</span></div>
        </a>`).join('')}</div>
      ${links}`);
  } catch (e) {
    show('reports', `<p class="muted">${esc(t('rep.fail', { msg: e.message }))}</p>${links}`);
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
  if (getLang() === 'fr') p.set('lang', 'fr');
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

// ---------- Language ----------
function renderStatic() {
  applyStatic();
  $('footer').innerHTML = t('footer', officialUrls());
  $('langBtn').lang = getLang() === 'fr' ? 'en' : 'fr';
  document.title = getLang() === 'fr' ? 'Fish Finder Ontario · Québec — pêche' : 'Fish Finder Ontario · Québec';
  document.querySelector('meta[name="description"]').content = t('meta.description');
}
$('langBtn').addEventListener('click', () => setLang(getLang() === 'fr' ? 'en' : 'fr'));
onLangChange(() => {
  renderStatic();
  fillSelects();
  buildZoomControl();
  buildLayerControl();
  updateHash();
  if (state.loc) {
    renderLocation();
    if (state.weather) renderWeather();
    refreshSpeciesViews();
  } else renderTactics();
});

renderStatic();
fillSelects();
renderTactics();
restoreFromHash();
