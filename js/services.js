// Live data sources. All are public, keyless and allow browser (CORS) requests.
//  - Ontario LIO open data (Fisheries Management Zones, Aquatic Resource Areas, Bathymetry)
//  - Ontario MNR fish stocking data (ArcGIS Online)
//  - iNaturalist (community fish observations / catches)
//  - Open-Meteo (weather)
//  - OpenStreetMap Nominatim (place search)

export const LIO = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA';
export const FMZ_LAYER = `${LIO}/LIO_Open07/MapServer/14`;
export const ARA_LAYER = `${LIO}/LIO_Open07/MapServer/2`;
export const BATHY_SERVICE = `${LIO}/LIO_Open01/MapServer`;
export const BATHY_LAYER = `${BATHY_SERVICE}/30`;
export const STOCKING_LAYER = 'https://services1.arcgis.com/TJH5KDher0W13Kgo/arcgis/rest/services/FishStockingDataForRecreationalPurposes/FeatureServer/0';

async function getJSON(url, params, { timeout = 20000 } = {}) {
  const u = new URL(url);
  if (params) for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(u, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`${u.host} answered ${res.status}`);
    const data = await res.json();
    if (data && data.error) throw new Error(data.error.message || 'Service error');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

const pointQuery = (lat, lon) => ({
  geometry: `${lon},${lat}`,
  geometryType: 'esriGeometryPoint',
  inSR: 4326,
  spatialRel: 'esriSpatialRelIntersects',
  returnGeometry: false,
  f: 'json',
});

/** Fisheries Management Zone number at a point, or null if outside Ontario. */
export async function getZone(lat, lon) {
  const d = await getJSON(`${FMZ_LAYER}/query`, { ...pointQuery(lat, lon), outFields: 'FISHERIES_MANAGEMENT_ZONE_ID' });
  return d.features?.[0]?.attributes?.FISHERIES_MANAGEMENT_ZONE_ID ?? null;
}

/** Ontario's Aquatic Resource Area record for the lake at (or near) a point. */
export async function getLake(lat, lon) {
  const fields = 'OFFICIAL_WATERBODY_NAME,CORPORATE_WATERBODY_NAME,WATERBODY_ALIAS_NAME1,WATERBODY_ALIAS_NAME2,WATERBODY_TYPE,THERMAL_REGIME,FISH_SPECIES_SUMMARY,MAXIMUM_DEPTH,MEAN_DEPTH,SURFACE_AREA,SECCHI_DEPTH,WATERBODY_LID,FISHERIES_MANAGEMENT_ZONE_ID';
  let d = await getJSON(`${ARA_LAYER}/query`, { ...pointQuery(lat, lon), outFields: fields });
  if (!d.features?.length) {
    // Standing on shore? Look within 300 m.
    d = await getJSON(`${ARA_LAYER}/query`, { ...pointQuery(lat, lon), distance: 300, units: 'esriSRUnit_Meter', outFields: fields });
  }
  const a = d.features?.[0]?.attributes;
  if (!a) return null;
  return {
    name: a.OFFICIAL_WATERBODY_NAME || a.WATERBODY_ALIAS_NAME1 || 'Unnamed waterbody',
    names: [...new Set([a.OFFICIAL_WATERBODY_NAME, a.CORPORATE_WATERBODY_NAME, a.WATERBODY_ALIAS_NAME1, a.WATERBODY_ALIAS_NAME2].filter(Boolean))],
    type: a.WATERBODY_TYPE,
    thermal: a.THERMAL_REGIME,
    species: (a.FISH_SPECIES_SUMMARY || '').split(',').map((s) => s.trim()).filter(Boolean),
    maxDepth: a.MAXIMUM_DEPTH,
    meanDepth: a.MEAN_DEPTH,
    areaHa: a.SURFACE_AREA,
    secchi: a.SECCHI_DEPTH,
    lid: a.WATERBODY_LID,
    zone: a.FISHERIES_MANAGEMENT_ZONE_ID,
  };
}

/** Depth contour lines (GeoJSON, depth in metres as positive numbers) inside a bounding box. */
export async function getContours(bounds) {
  const [w, s, e, n] = bounds;
  const d = await getJSON(`${BATHY_LAYER}/query`, {
    geometry: `${w},${s},${e},${n}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: 4326,
    outSR: 4326,
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'DEPTH',
    returnGeometry: true,
    maxAllowableOffset: 0.00005,
    geometryPrecision: 6,
    resultRecordCount: 2000,
    f: 'geojson',
  }, { timeout: 30000 });
  for (const f of d.features || []) f.properties.depth = Math.round(Math.abs(Number(f.properties.DEPTH)) * 10) / 10;
  return d;
}

const sqlStr = (s) => `'${String(s).replace(/'/g, "''")}'`;

/**
 * Recreational stocking events (latest first), either for one waterbody (lid)
 * or within radiusKm of a point, optionally filtered to species names.
 */
export async function getStocking({ lat, lon, radiusKm = 3, lid = null, speciesNames = null }) {
  const where = [];
  if (lid) where.push(`Waterbody_Location_Identifier = ${sqlStr(lid)}`);
  if (speciesNames?.length) where.push(`Species IN (${speciesNames.map(sqlStr).join(',')})`);
  const params = {
    outFields: 'Stocking_Year,Species,Official_Waterbody_Name,Unoffcial_Waterbody_Name,Waterbody_Location_Identifier,Developmental_Stage,Number_of_Fish_Stocked,MNRF_District,Latitude,Longitude',
    orderByFields: 'Stocking_Year DESC',
    returnGeometry: false,
    resultRecordCount: 1000,
    f: 'json',
    where: where.join(' AND ') || '1=1',
  };
  if (!lid) {
    Object.assign(params, pointQuery(lat, lon), { distance: radiusKm * 1000, units: 'esriSRUnit_Meter' });
  }
  const d = await getJSON(`${STOCKING_LAYER}/query`, params);
  return (d.features || []).map(({ attributes: a }) => ({
    year: a.Stocking_Year,
    species: a.Species,
    lake: a.Official_Waterbody_Name || a.Unoffcial_Waterbody_Name,
    lid: a.Waterbody_Location_Identifier,
    stage: a.Developmental_Stage,
    count: a.Number_of_Fish_Stocked,
    district: a.MNRF_District,
    lat: a.Latitude,
    lon: a.Longitude,
  }));
}

/**
 * Community observations (many are angler catches) from iNaturalist near a point.
 * Widens the search radius until something turns up.
 */
export async function getCatchReports(lat, lon, taxonId) {
  if (!taxonId) return { radiusKm: 0, total: 0, results: [] };
  for (const radiusKm of [5, 15, 40]) {
    const d = await getJSON('https://api.inaturalist.org/v1/observations', {
      lat, lng: lon, radius: radiusKm, taxon_id: taxonId,
      per_page: 20, order_by: 'observed_on', order: 'desc', photos: 'true',
    });
    if (d.total_results > 0 || radiusKm === 40) {
      return {
        radiusKm,
        total: d.total_results,
        results: d.results.map((o) => ({
          id: o.id,
          date: o.observed_on,
          place: o.place_guess,
          photo: o.photos?.[0]?.url?.replace('square', 'small'),
          url: o.uri,
          lat: o.geojson?.coordinates?.[1],
          lon: o.geojson?.coordinates?.[0],
          quality: o.quality_grade,
        })),
      };
    }
  }
  return { radiusKm: 40, total: 0, results: [] };
}

/** Current weather, pressure trend and short forecast from Open-Meteo. */
export async function getWeather(lat, lon) {
  const d = await getJSON('https://api.open-meteo.com/v1/forecast', {
    latitude: lat, longitude: lon,
    current: 'temperature_2m,apparent_temperature,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    hourly: 'temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m,precipitation_probability,cloud_cover',
    daily: 'sunrise,sunset,temperature_2m_max,temperature_2m_min',
    past_days: 7, forecast_days: 3, timezone: 'auto', wind_speed_unit: 'kmh',
  });
  // Pressure trend over the last 3 hours
  const now = Date.now();
  const times = d.hourly.time.map((t) => new Date(t).getTime());
  let idx = times.findIndex((t) => t > now) - 1;
  if (idx < 3) idx = 3;
  const trend = d.hourly.pressure_msl[idx] - d.hourly.pressure_msl[idx - 3];
  // Average air temperature over the past week (rough proxy for water temperature/season)
  const pastWeek = d.daily.temperature_2m_max.slice(0, 7).map((mx, i) => (mx + d.daily.temperature_2m_min[i]) / 2);
  const weekAvg = pastWeek.reduce((a, b) => a + b, 0) / pastWeek.length;
  return { ...d, pressureTrend: trend, weekAvgTemp: weekAvg, nowIndex: idx };
}

/** Place / lake search limited to Ontario. */
export async function searchPlace(q) {
  return getJSON('https://nominatim.openstreetmap.org/search', {
    q, format: 'jsonv2', countrycodes: 'ca', limit: 6,
    viewbox: '-95.2,56.9,-74.3,41.6', bounded: 1,
  });
}

export const WEATHER_CODES = {
  0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Rain showers', 81: 'Rain showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail',
};

export function compass(deg) {
  return ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(deg / 22.5) % 16];
}
