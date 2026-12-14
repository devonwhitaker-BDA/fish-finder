// English / French interface text. Regulation wording stays as published (English),
// with links to the official French version of each page.
//
// t('key', { var }) -> string with {var} filled in. Falls back to English, then the key.
// Safe to import in Node (tests): nothing touches the browser until initLang().

let lang = 'en';
const listeners = new Set();

export const getLang = () => lang;
export const locale = () => (lang === 'fr' ? 'fr-CA' : 'en-CA');
export const onLangChange = (fn) => listeners.add(fn);

/** Pick the starting language: ?/#lang=, then the saved choice, then the browser. */
export function initLang() {
  try {
    const fromHash = new URLSearchParams(location.hash.slice(1)).get('lang');
    const saved = localStorage.getItem('ff.lang');
    const browser = (navigator.languages?.[0] || navigator.language || '').toLowerCase().startsWith('fr') ? 'fr' : 'en';
    lang = ['en', 'fr'].includes(fromHash) ? fromHash : ['en', 'fr'].includes(saved) ? saved : browser;
  } catch { lang = 'en'; }
  return lang;
}

export function setLang(l) {
  if (!['en', 'fr'].includes(l) || l === lang) return;
  lang = l;
  try { localStorage.setItem('ff.lang', l); } catch { /* private mode */ }
  listeners.forEach((fn) => fn(l));
}

export function t(key, vars = {}) {
  const s = (DICT[lang] && DICT[lang][key]) ?? DICT.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

/** Apply text to elements marked data-i18n / data-i18n-html / data-i18n-ph / data-i18n-title / data-i18n-aria. */
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

/** Official page links in the current language. */
export const officialUrls = () => (lang === 'fr'
  ? {
    summary: 'https://www.ontario.ca/fr/document/resume-des-reglements-de-la-peche',
    zone: (z) => `https://www.ontario.ca/fr/document/resume-des-reglements-de-la-peche/zone-de-gestion-des-peches-${z}`,
    notices: 'https://www.ontario.ca/fr/page/avis-et-mises-jour-concernant-la-peche',
    ogl: 'https://www.ontario.ca/fr/page/licence-du-gouvernement-ouvert-ontario',
  }
  : {
    summary: 'https://www.ontario.ca/document/ontario-fishing-regulations-summary',
    zone: (z) => `https://www.ontario.ca/document/ontario-fishing-regulations-summary/fisheries-management-zone-${z}`,
    notices: 'https://www.ontario.ca/page/fishing-notices-and-updates',
    ogl: 'https://www.ontario.ca/page/open-government-licence-ontario',
  });

const COMPASS = {
  en: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  fr: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'],
};
export const compassT = (deg) => COMPASS[lang][Math.round(deg / 22.5) % 16];

const WEATHER = {
  en: {
    0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Rain showers', 81: 'Rain showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail',
  },
  fr: {
    0: 'Dégagé', 1: 'Généralement dégagé', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard givrant',
    51: 'Faible bruine', 53: 'Bruine', 55: 'Forte bruine', 61: 'Faible pluie', 63: 'Pluie', 65: 'Forte pluie',
    66: 'Pluie verglaçante', 67: 'Pluie verglaçante', 71: 'Faible neige', 73: 'Neige', 75: 'Forte neige', 77: 'Neige en grains',
    80: 'Averses de pluie', 81: 'Averses de pluie', 82: 'Averses violentes', 85: 'Averses de neige', 86: 'Averses de neige',
    95: 'Orage', 96: 'Orage, grêle', 99: 'Orage, grêle',
  },
};
export const weatherT = (code) => WEATHER[lang][code] || '';

const PHASES = {
  en: ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'],
  fr: ['Nouvelle lune', 'Premier croissant', 'Premier quartier', 'Gibbeuse croissante', 'Pleine lune', 'Gibbeuse décroissante', 'Dernier quartier', 'Dernier croissant'],
};
export function phaseT(p) {
  const i = p < 0.03 || p > 0.97 ? 0 : p < 0.22 ? 1 : p < 0.28 ? 2 : p < 0.47 ? 3 : p < 0.53 ? 4 : p < 0.72 ? 5 : p < 0.78 ? 6 : 7;
  return PHASES[lang][i];
}

const DICT = {
  en: {
    'lang.switch': 'Français',
    'lang.switchTitle': 'Afficher en français',
    'brand.region': 'Ontario · Québec',
    'meta.description': 'Pick a fish: get your Ontario zone regulations, lake stocking history, catch reports, weather, solunar times, depth charts, best spots, lures and techniques.',
    'ctl.fish': 'Target fish',
    'ctl.season': 'Season',
    'ctl.water': 'Water °C',
    'ctl.optional': '(optional)',
    'ctl.place': 'Lake or place',
    'ctl.searchPh': 'e.g. Lake Simcoe, Rice Lake, Kawartha…',
    'ctl.search': 'Search',
    'ctl.gps': '📍 My location',
    'ctl.gpsTitle': 'Use my GPS location',
    'ctl.auto': 'Auto — {season}',
    'map.label': 'Fishing chart',
    'map.spotsBtn': '🎯 Find best spots in view',
    'map.hintStart': 'Tap the map, search a lake or use GPS to start.',
    'map.hintMore': 'Tap anywhere on the water to check another spot.',
    'map.street': 'Street map', 'map.sat': 'Satellite', 'map.topo': 'Topographic',
    'map.contours': 'Lake depth contours (MNR)', 'map.fmz': 'Fisheries Management Zones',
    'map.nonna': 'Great Lakes depth (CHS NONNA)', 'map.seamarks': 'Navigation marks (OpenSeaMap)',
    'map.spots': 'Best spots', 'map.stocked': 'Stocked lakes', 'map.reports': 'Catch reports',
    'map.qcDepth': "Québec lake depths (MELCCFP)",
    'regs.quebec': "This lake is in Québec. Fishing rules here cover Ontario only — Québec has its own zones, seasons and limits.",
    'regs.qcLink': "Québec sport fishing rules ↗",
    'regs.qcUrl': "https://www.quebec.ca/en/tourism-and-recreation/sporting-and-outdoor-activities/sport-fishing",
    'lake.qcDeepest': "Deepest surveyed",
    'lake.qcSurvey': "Depth survey",
    'lake.qcNote': "Depth lines: Géobase des bathymétries de lac du Québec (MELCCFP, CC-BY 4.0). Stocking and species records are Ontario-only.",
    'spots.river': "No depth survey exists for this river in Ontario, Québec or federal open data. In rivers, look for current seams, deeper outside bends, pools below rapids and the mouths of tributaries.",
    'qc.zoneRule': "Québec zone {zone} rule",
    'qc.lakeRule': "Rule for this waterbody (Québec exception)",
    'qc.season': "2026–27 Québec rules",
    'qc.periods': "Periods and limits",
    'qc.now': "Now",
    'qc.mixed': "Rules differ by section",
    'qc.splitSame': "The status above applies to every section today; limits and dates still differ.",
    'qc.mixedHelp': "This waterbody is split into {n} sections with different rules — find the one you’re fishing",
    'qc.allSections': "Same rule in all {n} sections of this waterbody.",
    'qc.sameAsZone': "This waterbody has its own rules, but for {fish} they are the same as zone {zone}:",
    'qc.species': "Species",
    'qc.limit': "Daily catch limit",
    'qc.length': "Length limit",
    'qc.gear': "Gear",
    'qc.note': "Note",
    'qc.otherSpecies': "Québec doesn’t list {fish} by name here, so the “other species” rule applies.",
    'qc.noEntry': "No rule for {fish} is listed in Québec zone {zone}.",
    'qc.moreExc': "Other waterbodies with their own rules touch this spot — check which one you are on:",
    'qc.noExc': "This spot isn’t one of the {n} waterbodies with their own rules in zone {zone}, so the zone rules apply.",
    'qc.territories': "Wildlife reserves, ZECs, national parks and outfitters can set different limits and dates — you’re told on site.",
    'qc.linkRules': "Official periods & exceptions, zone {zone} ↗",
    'qc.linkZone': "Zone {zone}: lengths, bait, winter lines ↗",
    'qc.noData': "Québec {zone}: rules not loaded. Use the official link below.",
    'map.you': 'Selected location', 'map.zoomIn': 'Zoom in', 'map.zoomOut': 'Zoom out',
    'welcome.title': 'How it works',
    'welcome.1': 'Choose the fish you want to catch.',
    'welcome.2': 'Use <b>📍 My location</b>, search a lake, or tap the map.',
    'welcome.3': "Get the rules for that Fisheries Management Zone, the lake's stocking history and confirmed species, nearby catch reports, weather &amp; feeding times — then tap <b>🎯 Find best spots</b> to score the depth chart.",
    'card.loc': '📍 Location', 'card.regs': '📜 Regulations', 'card.lake': '🏞️ Lake info &amp; stocking',
    'card.wx': '🌤️ Weather &amp; feeding times', 'card.spots': '🎯 Best spots', 'card.tactics': '🪝 Lures &amp; techniques',
    'card.reports': '📸 Catch reports nearby',
    'footer': 'Regulations (zone-wide rules, plus lake exceptions, sanctuaries and bait restrictions matched by lake name) are transcribed from the <a href="{summary}" target="_blank" rel="noopener">2026 Ontario Fishing Regulations Summary</a>. In-season changes are not tracked — always confirm on the official page and <a href="{notices}" target="_blank" rel="noopener">notices</a> before you keep a fish. Depth contours are MNR fish-habitat data and must never be used for navigation. Contains information licensed under the <a href="{ogl}" target="_blank" rel="noopener">Open Government Licence – Ontario</a>.',

    'gps.none': 'GPS is not available in this browser.',
    'gps.fail': 'Could not get your location: {msg}',
    'search.busy': 'Searching…', 'search.none': 'No matches in Ontario.', 'search.fail': 'Search failed: {msg}',

    'load.lookup': 'Looking up zone and lake…', 'load.regs': 'Loading regulations…',
    'load.lake': 'Checking Ontario lake records and stocking…', 'load.wx': 'Getting weather…',
    'load.reports': 'Searching catch reports…', 'load.stock': 'Loading stocking records…',
    'load.nearby': 'Searching within 30 km…', 'load.spots': 'Reading MNR depth contours and scoring the bottom…',

    'loc.coords': 'Coordinates', 'loc.water': 'Waterbody', 'loc.zone': 'Fishing zone',
    'loc.noLake': 'No lake record at this point — tap on the water', 'loc.noZone': 'Outside Ontario and Québec zones',

    'regs.outside': 'This point is not inside an Ontario Fisheries Management Zone. Pick a spot in Ontario.',
    'regs.fullZone': 'Full FMZ {zone} rules ↗',
    'regs.lakeRule': 'Lake-specific rule for {lake}', 'regs.zoneRule': 'FMZ {zone} zone-wide rule',
    'regs.noFishing': 'No fishing today — closure or sanctuary',
    'regs.appliesWhole': 'A closure or sanctuary covers this water today — see the rules below',
    'regs.partClosed': '⚠️ No fishing today in part of this lake:',
    'regs.year': '{year} rules',
    'regs.ambiguous': '⚠️ Different sections of this water have different rules. Check which description below matches where you are fishing.',
    'regs.zoneOverridden': 'Zone-wide rules (lake rules below replace these where they differ)',
    'regs.seasonLimits': 'Season & limits',
    'regs.season': 'Season', 'regs.zoneWide': '(zone-wide)', 'regs.sport': 'Sport licence', 'regs.cons': 'Conservation',
    'regs.perDay': 'per day', 'regs.size': 'Size rules', 'regs.noSize': 'No zone-wide size limit',
    'regs.fullLimit': 'Full limit text:', 'regs.closedNoHarvest': 'Closed — no harvest',
    'regs.aggregate': 'Trout &amp; salmon combined: {text}',
    'regs.noEntry': '<b>{fish}</b> has no zone-wide entry for FMZ {zone}, which usually means it is not present in this zone and closed to fishing{except}.',
    'regs.noEntryExcept': ' — except where a lake rule below opens it',
    'regs.excMissing': "⚠️ Lake-specific rules for FMZ {zone} aren't loaded. Search <b>{lake}</b> on the official FMZ page before keeping fish.",
    'regs.lakeRules': 'Lake-specific rules for {lake}',
    'regs.noLakeRules': '✓ No lake-specific rules for {fish} found for <b>{lake}</b> in FMZ {zone} — zone-wide rules apply. Matching is by lake name, so double-check if the lake goes by another name.',
    'regs.areaRules': 'Area-wide rules in FMZ {zone} that may apply ({n})',
    'regs.englishNote': '',
    'sec.sanctuary': 'Fish sanctuary', 'sec.species': 'Species exception', 'sec.bait': 'Bait restriction', 'sec.waterbody': 'Waterbody exception',

    'st.noSeason': 'No zone-wide season listed', 'st.openYear': 'Open all year', 'st.closedYear': 'Closed all year',
    'st.release': 'Catch-and-release only today', 'st.openPart': 'Open ({part})', 'st.closedOpens': 'Closed — opens {date}',
    'st.closed': 'Closed', 'st.check': 'Check season dates below', 'st.openUntil': 'Open until {date}',
    'st.noFishingToday': 'No fishing today', 'st.sanctOff': 'Sanctuary period not in effect today', 'st.sanctCheck': 'Check sanctuary dates',

    'lake.none': 'No Ontario Aquatic Resource Area record here. Tap directly on a lake or river to see its depth, confirmed fish species and stocking history.',
    'lake.area': 'Area', 'lake.depth': 'Max / mean depth', 'lake.clarity': 'Water clarity', 'lake.secchi': '{m} m Secchi',
    'lake.thermal': 'Thermal type', 'lake.present': '✓ Recorded in this lake by MNR', 'lake.absent': 'Not in MNR species records for this lake',
    'lake.warm': 'This is a warm-water lake. {fish} need cold, oxygenated water and are unlikely here unless stocked.',
    'lake.stockHist': 'Stocking history', 'lake.nearbyStocked': 'Nearby lakes stocked with {fish}',
    'lake.speciesRec': 'Species recorded ({n})', 'lake.noneListed': 'None listed',
    'lake.source': 'Source: Ontario MNR Aquatic Resource Area data. Lists may include historical records.',
    'lake.type.Lake or Pond': 'Lake or pond', 'lake.therm.Warm': 'Warm', 'lake.therm.Cool': 'Cool', 'lake.therm.Cold': 'Cold',
    'stock.none': 'No recreational stocking recorded for this lake in the last 10 years — fish here are wild/natural reproduction.',
    'stock.yes': '✓ {fish} stocked {n}× — most recently {year}', 'stock.no': '{fish} not stocked here recently',
    'stock.year': 'Year', 'stock.species': 'Species', 'stock.stage': 'Stage', 'stock.fish': 'Fish',
    'stock.summary': '{n} events across {y} years. Source: MNR recreational fish stocking data.',
    'stock.fail': 'Stocking data unavailable: {msg}', 'stock.noneNear': 'No {fish} stocking within 30 km.',
    'stock.popup': '{fish} stocked {n}× (last {year})<br>{total} fish total', 'stock.lake': 'Lake', 'stock.last': 'Last',
    'unavailable': 'Unavailable: {msg}',

    'wx.none': 'Weather unavailable{err}.', 'wx.feels': '(feels {t}°)', 'wx.wind': 'Wind',
    'wx.windText': '{speed} km/h from {dir} (gusts {gust})', 'wx.pressure': 'Pressure',
    'wx.falling': '↓ falling', 'wx.rising': '↑ rising', 'wx.steady': '→ steady', 'wx.in3h': 'in 3 h',
    'wx.cloud': 'Cloud', 'wx.sun': 'Sun', 'wx.sunText': 'Rise {rise} · Set {set}', 'wx.moon': 'Moon', 'wx.lit': '{n}% lit',
    'wx.sparkNote': 'Pressure: past 24 h → next 24 h (dot = now)', 'wx.sparkAria': 'Pressure trend',
    'wx.major': 'Major feed', 'wx.minor': 'Minor feed', 'wx.outlook': 'Fishing outlook for {fish}', 'wx.stars': '{n} out of 5',
    'rate.falling': 'Falling barometer — fish often feed hard before a front',
    'rate.rising': 'Rising barometer after a front — expect a tougher bite; slow down and fish tighter to cover',
    'rate.steady': 'Steady barometer',
    'rate.wind': 'Light to moderate wind breaks the surface — good for low-light feeders',
    'rate.strongWind': 'Strong wind — be careful on open water',
    'rate.overcast': 'Overcast skies help {fish} feed shallower and longer',
    'rate.moon': 'Near new or full moon — stronger solunar periods',
    'rate.light': 'Within 90 minutes of sunrise/sunset — prime time',
    'rate.major': 'Inside a solunar major period right now',

    'tac.depth': 'Target depth', 'tac.ideal': 'Ideal water', 'tac.where': 'Where:', 'tac.lures': 'Lures &amp; bait',
    'tac.techniques': 'Techniques', 'tac.today': "Today's adjustments",
    'tac.baitNote': 'Check bait rules: live baitfish use and transport are restricted by Bait Management Zone.',
    'tip.postFront': 'Post-front: downsize lures, slow down and fish tighter to cover or deeper.',
    'tip.preFront': 'Pre-front: fish are active — cover water with faster, reaction baits.',
    'tip.sun': 'Bright sun: go deeper or fish shade, weeds and stained water; best bite at dawn/dusk.',
    'tip.wind': 'Windy: start on wind-blown points and shorelines.',
    'tip.clear': 'Clear water ({m} m visibility): natural colours, lighter line, fish deeper.',
    'tip.stained': 'Stained water ({m} m visibility): bright/contrasting colours, vibration and rattles.',

    'spots.zoom': 'Zoom in on a lake (zoom 12+) so the depth chart can be scored.',
    'spots.none': 'No surveyed depth contours in this view{match}.', 'spots.noneMatch': ' match the {a}–{b} m range',
    'spots.noneHelp': 'MNR contours exist for many, but not all, inland lakes. For the Great Lakes turn on the "Great Lakes depth (CHS NONNA)" layer and look for {a}–{b} m drop-offs.',
    'spots.match': '{n}% match', 'spots.target': 'target {a}–{b} m', 'spots.cells': '{n} chart cells scored',
    'spots.zoomMore': 'zoom in for full detail', 'spots.widened': 'Nothing in the original view matched, so the search was widened.',
    'spots.foot': 'Scored from MNR fish-habitat contours: depth match, drop-off steepness and wind. Not for navigation.',
    'spots.fail': 'Could not load depth data: {msg}',
    'why.inside': 'Depth {range} is inside the {a}–{b} m range {fish} use this season',
    'why.crosses': 'Depth {range} crosses the {a}–{b} m range {fish} use this season — fish the part in range',
    'why.near': 'Depth {range} is near the {a}–{b} m target range',
    'why.sharp': 'Sharp drop-off: {d} m change within about 120 m — a breakline fish follow',
    'why.gradual': 'Gradual slope ({d} m change) — a transition edge',
    'why.wind': 'On the wind-blown side (wind from {deg}°) — baitfish and {fish} push in here',

    'rep.web': 'Web fishing reports ↗', 'rep.videos': 'Videos ↗', 'rep.inat': 'iNaturalist map ↗',
    'rep.noTaxon': 'No community records for this species.', 'rep.query': 'fishing report',
    'rep.count': '<b>{n}</b> {fish} records within {km} km', 'rep.none': 'No community records within {km} km',
    'rep.note': "(iNaturalist — many are anglers' catches)", 'rep.undated': 'Undated', 'rep.photo': '{fish} photo',
    'rep.view': 'View record ↗', 'rep.fail': 'Catch reports unavailable: {msg}',
  },

  fr: {
    'lang.switch': 'English',
    'lang.switchTitle': 'Show in English',
    'brand.region': 'Ontario · Québec',
    'meta.description': 'Choisissez un poisson : règlements de votre zone en Ontario, historique d’ensemencement des lacs, observations de prises, météo, périodes solunaires, cartes bathymétriques, meilleurs endroits, leurres et techniques.',
    'ctl.fish': 'Poisson visé',
    'ctl.season': 'Saison',
    'ctl.water': 'Eau °C',
    'ctl.optional': '(facultatif)',
    'ctl.place': 'Lac ou lieu',
    'ctl.searchPh': 'p. ex. lac Simcoe, lac Rice, Kawartha…',
    'ctl.search': 'Rechercher',
    'ctl.gps': '📍 Ma position',
    'ctl.gpsTitle': 'Utiliser ma position GPS',
    'ctl.auto': 'Auto — {season}',
    'map.label': 'Carte de pêche',
    'map.spotsBtn': '🎯 Trouver les meilleurs endroits',
    'map.hintStart': 'Touchez la carte, cherchez un lac ou utilisez le GPS pour commencer.',
    'map.hintMore': 'Touchez l’eau n’importe où pour vérifier un autre endroit.',
    'map.street': 'Plan', 'map.sat': 'Satellite', 'map.topo': 'Topographique',
    'map.contours': 'Courbes bathymétriques (MRN)', 'map.fmz': 'Zones de gestion des pêches',
    'map.nonna': 'Profondeurs des Grands Lacs (SHC NONNA)', 'map.seamarks': 'Aides à la navigation (OpenSeaMap)',
    'map.spots': 'Meilleurs endroits', 'map.stocked': 'Lacs ensemencés', 'map.reports': 'Observations de prises',
    'map.qcDepth': "Profondeurs des lacs du Québec (MELCCFP)",
    'regs.quebec': "Ce lac est au Québec. Les règles affichées ici visent seulement l’Ontario — le Québec a ses propres zones, saisons et limites.",
    'regs.qcLink': "Règlements de pêche sportive du Québec ↗",
    'regs.qcUrl': "https://www.quebec.ca/tourisme-et-loisirs/activites-sportives-et-de-plein-air/peche-sportive",
    'lake.qcDeepest': "Profondeur max. relevée",
    'lake.qcSurvey': "Relevé bathymétrique",
    'lake.qcNote': "Isobathes : Géobase des bathymétries de lac du Québec (MELCCFP, CC-BY 4.0). L’ensemencement et les relevés d’espèces visent seulement l’Ontario.",
    'spots.river': "Aucun relevé de profondeur n’existe pour cette rivière dans les données ouvertes de l’Ontario, du Québec ou du fédéral. En rivière, cherchez les lignes de courant, l’extérieur des courbes plus creuses, les fosses sous les rapides et l’embouchure des tributaires.",
    'qc.zoneRule': "Règle de la zone {zone} (Québec)",
    'qc.lakeRule': "Règle propre à ce plan d’eau (exception du Québec)",
    'qc.season': "Règles du Québec 2026-2027",
    'qc.periods': "Périodes et limites",
    'qc.now': "En cours",
    'qc.mixed': "Règles différentes selon le secteur",
    'qc.splitSame': "Le statut ci-dessus vaut pour tous les secteurs aujourd’hui; les limites et les dates diffèrent toutefois.",
    'qc.mixedHelp': "Ce plan d’eau est divisé en {n} secteurs aux règles différentes — trouvez le vôtre",
    'qc.allSections': "Même règle dans les {n} secteurs de ce plan d’eau.",
    'qc.sameAsZone': "Ce plan d’eau a ses propres règles, mais pour le {fish} ce sont les mêmes que dans la zone {zone} :",
    'qc.species': "Espèce",
    'qc.limit': "Limite de prise quotidienne",
    'qc.length': "Limite de longueur",
    'qc.gear': "Engin de pêche",
    'qc.note': "Note",
    'qc.otherSpecies': "Le Québec ne nomme pas le {fish} ici : la règle « autres espèces » s’applique.",
    'qc.noEntry': "Aucune règle pour {fish} dans la zone {zone} du Québec.",
    'qc.moreExc': "D’autres plans d’eau ayant leurs propres règles touchent cet endroit — vérifiez lequel est le vôtre :",
    'qc.noExc': "Cet endroit ne fait pas partie des {n} plans d’eau avec exceptions de la zone {zone} : les règles de la zone s’appliquent.",
    'qc.territories': "Réserves fauniques, zecs, parcs nationaux et pourvoiries peuvent avoir d’autres limites et dates — on vous en informe sur place.",
    'qc.linkRules': "Périodes et exceptions officielles, zone {zone} ↗",
    'qc.linkZone': "Zone {zone} : longueurs, appâts, lignes en hiver ↗",
    'qc.noData': "Québec {zone} : règles non chargées. Consultez le lien officiel ci-dessous.",
    'map.you': 'Position choisie', 'map.zoomIn': 'Zoom avant', 'map.zoomOut': 'Zoom arrière',
    'welcome.title': 'Comment ça marche',
    'welcome.1': 'Choisissez le poisson que vous voulez prendre.',
    'welcome.2': 'Utilisez <b>📍 Ma position</b>, cherchez un lac ou touchez la carte.',
    'welcome.3': 'Obtenez les règles de cette zone de gestion des pêches, l’historique d’ensemencement et les espèces confirmées du lac, les prises signalées à proximité, la météo et les périodes d’alimentation — puis touchez <b>🎯 Trouver les meilleurs endroits</b> pour analyser la carte bathymétrique.',
    'card.loc': '📍 Position', 'card.regs': '📜 Règlements', 'card.lake': '🏞️ Lac et ensemencement',
    'card.wx': '🌤️ Météo et périodes d’alimentation', 'card.spots': '🎯 Meilleurs endroits', 'card.tactics': '🪝 Leurres et techniques',
    'card.reports': '📸 Prises signalées à proximité',
    'footer': 'Les règlements (règles de la zone, plus les exceptions par plan d’eau, les réserves de poissons et les restrictions sur les appâts, associées par nom de lac) sont transcrits du <a href="{summary}" target="_blank" rel="noopener">Résumé des règlements de la pêche en Ontario 2026</a>. Le texte des règles est affiché dans sa version anglaise officielle; consultez la version française officielle par le lien de chaque zone. Les modifications en cours de saison ne sont pas suivies — vérifiez toujours la page officielle et les <a href="{notices}" target="_blank" rel="noopener">avis</a> avant de garder un poisson. Les courbes de profondeur sont des données d’habitat du MRN et ne doivent jamais servir à la navigation. Contient des renseignements utilisés sous licence en vertu de la <a href="{ogl}" target="_blank" rel="noopener">Licence du gouvernement ouvert – Ontario</a>.',

    'gps.none': 'Le GPS n’est pas disponible dans ce navigateur.',
    'gps.fail': 'Impossible d’obtenir votre position : {msg}',
    'search.busy': 'Recherche…', 'search.none': 'Aucun résultat en Ontario.', 'search.fail': 'La recherche a échoué : {msg}',

    'load.lookup': 'Recherche de la zone et du lac…', 'load.regs': 'Chargement des règlements…',
    'load.lake': 'Vérification des fiches de lacs et de l’ensemencement…', 'load.wx': 'Obtention de la météo…',
    'load.reports': 'Recherche des prises signalées…', 'load.stock': 'Chargement de l’ensemencement…',
    'load.nearby': 'Recherche dans un rayon de 30 km…', 'load.spots': 'Lecture des courbes du MRN et analyse du fond…',

    'loc.coords': 'Coordonnées', 'loc.water': 'Plan d’eau', 'loc.zone': 'Zone de pêche',
    'loc.noLake': 'Aucune fiche de lac à cet endroit — touchez l’eau', 'loc.noZone': 'Hors des zones de l’Ontario et du Québec',

    'regs.outside': 'Ce point ne se trouve pas dans une zone de gestion des pêches de l’Ontario. Choisissez un endroit en Ontario.',
    'regs.fullZone': 'Règles complètes de la ZGP {zone} ↗',
    'regs.lakeRule': 'Règle propre à {lake}', 'regs.zoneRule': 'Règle générale de la ZGP {zone}',
    'regs.noFishing': 'Pêche interdite aujourd’hui — fermeture ou réserve',
    'regs.appliesWhole': 'Une fermeture ou une réserve s’applique à ce plan d’eau aujourd’hui — voir les règles ci-dessous',
    'regs.partClosed': '⚠️ Pêche interdite aujourd’hui dans une partie de ce lac :',
    'regs.year': 'Règles {year}',
    'regs.ambiguous': '⚠️ Différentes parties de ce plan d’eau ont des règles différentes. Vérifiez quelle description ci-dessous correspond à l’endroit où vous pêchez.',
    'regs.zoneOverridden': 'Règles de la zone (les règles du lac ci-dessous les remplacent là où elles diffèrent)',
    'regs.seasonLimits': 'Saison et limites',
    'regs.season': 'Saison', 'regs.zoneWide': '(toute la zone)', 'regs.sport': 'Permis sportif', 'regs.cons': 'Permis de conservation',
    'regs.perDay': 'par jour', 'regs.size': 'Tailles', 'regs.noSize': 'Aucune limite de taille dans la zone',
    'regs.fullLimit': 'Texte complet des limites :', 'regs.closedNoHarvest': 'Fermé — aucune récolte',
    'regs.aggregate': 'Truites et saumons combinés : {text}',
    'regs.noEntry': '<b>{fish}</b> n’a pas de règle générale dans la ZGP {zone}, ce qui signifie habituellement que l’espèce est absente de la zone et que sa pêche est fermée{except}.',
    'regs.noEntryExcept': ' — sauf là où une règle de lac ci-dessous l’ouvre',
    'regs.excMissing': '⚠️ Les règles propres aux lacs de la ZGP {zone} ne sont pas chargées. Cherchez <b>{lake}</b> sur la page officielle de la zone avant de garder un poisson.',
    'regs.lakeRules': 'Règles propres à {lake}',
    'regs.noLakeRules': '✓ Aucune règle propre au lac pour {fish} trouvée pour <b>{lake}</b> dans la ZGP {zone} — les règles de la zone s’appliquent. L’association se fait par le nom du lac; vérifiez si le lac porte un autre nom.',
    'regs.areaRules': 'Règles régionales de la ZGP {zone} qui peuvent s’appliquer ({n})',
    'regs.englishNote': 'Texte réglementaire officiel en anglais. Version française officielle : lien « Règles complètes » ci-dessous.',
    'sec.sanctuary': 'Réserve de poissons', 'sec.species': 'Exception par espèce', 'sec.bait': 'Restriction sur les appâts', 'sec.waterbody': 'Exception par plan d’eau',

    'st.noSeason': 'Aucune saison générale indiquée', 'st.openYear': 'Ouvert toute l’année', 'st.closedYear': 'Fermé toute l’année',
    'st.release': 'Remise à l’eau obligatoire aujourd’hui', 'st.openPart': 'Ouvert ({part})', 'st.closedOpens': 'Fermé — ouvre le {date}',
    'st.closed': 'Fermé', 'st.check': 'Vérifiez les dates de saison ci-dessous', 'st.openUntil': 'Ouvert jusqu’au {date}',
    'st.noFishingToday': 'Pêche interdite aujourd’hui', 'st.sanctOff': 'Période de réserve non en vigueur aujourd’hui', 'st.sanctCheck': 'Vérifiez les dates de la réserve',

    'lake.none': 'Aucune fiche de zone de ressources aquatiques de l’Ontario ici. Touchez directement un lac ou une rivière pour voir sa profondeur, les espèces confirmées et l’historique d’ensemencement.',
    'lake.area': 'Superficie', 'lake.depth': 'Profondeur max. / moyenne', 'lake.clarity': 'Transparence', 'lake.secchi': '{m} m (disque de Secchi)',
    'lake.thermal': 'Régime thermique', 'lake.present': '✓ Présence consignée par le MRN', 'lake.absent': 'Absent des relevés d’espèces du MRN pour ce lac',
    'lake.warm': 'Ce lac est un lac d’eau chaude. L’espèce {fish} a besoin d’eau froide et bien oxygénée et y est peu probable sauf ensemencement.',
    'lake.stockHist': 'Historique d’ensemencement', 'lake.nearbyStocked': 'Lacs à proximité ensemencés — {fish}',
    'lake.speciesRec': 'Espèces consignées ({n})', 'lake.noneListed': 'Aucune',
    'lake.source': 'Source : données des zones de ressources aquatiques du MRN de l’Ontario. Les listes peuvent inclure des relevés anciens.',
    'lake.type.Lake or Pond': 'Lac ou étang', 'lake.therm.Warm': 'Eau chaude', 'lake.therm.Cool': 'Eau tempérée', 'lake.therm.Cold': 'Eau froide',
    'stock.none': 'Aucun ensemencement récréatif consigné pour ce lac depuis 10 ans — les poissons y sont sauvages (reproduction naturelle).',
    'stock.yes': '✓ {fish} : ensemencé {n} fois — la dernière en {year}', 'stock.no': '{fish} : pas ensemencé ici récemment',
    'stock.year': 'Année', 'stock.species': 'Espèce', 'stock.stage': 'Stade', 'stock.fish': 'Poissons',
    'stock.summary': '{n} ensemencements sur {y} ans. Source : données d’ensemencement récréatif du MRN.',
    'stock.fail': 'Données d’ensemencement non disponibles : {msg}', 'stock.noneNear': 'Aucun ensemencement ({fish}) dans un rayon de 30 km.',
    'stock.popup': '{fish} : ensemencé {n} fois (dernier : {year})<br>{total} poissons au total', 'stock.lake': 'Lac', 'stock.last': 'Dernier',
    'unavailable': 'Non disponible : {msg}',

    'wx.none': 'Météo non disponible{err}.', 'wx.feels': '(ressenti {t}°)', 'wx.wind': 'Vent',
    'wx.windText': '{speed} km/h du {dir} (rafales {gust})', 'wx.pressure': 'Pression',
    'wx.falling': '↓ en baisse', 'wx.rising': '↑ en hausse', 'wx.steady': '→ stable', 'wx.in3h': 'en 3 h',
    'wx.cloud': 'Nuages', 'wx.sun': 'Soleil', 'wx.sunText': 'Lever {rise} · Coucher {set}', 'wx.moon': 'Lune', 'wx.lit': '{n} % éclairée',
    'wx.sparkNote': 'Pression : 24 h passées → 24 h à venir (point = maintenant)', 'wx.sparkAria': 'Tendance de la pression',
    'wx.major': 'Période majeure', 'wx.minor': 'Période mineure', 'wx.outlook': 'Perspectives de pêche — {fish}', 'wx.stars': '{n} sur 5',
    'rate.falling': 'Baromètre en baisse — le poisson s’alimente souvent activement avant un front',
    'rate.rising': 'Baromètre en hausse après un front — touches plus difficiles; ralentissez et pêchez plus près des abris',
    'rate.steady': 'Baromètre stable',
    'rate.wind': 'Vent léger à modéré qui ride la surface — bon pour les poissons qui chassent en faible luminosité',
    'rate.strongWind': 'Vent fort — prudence en eau libre',
    'rate.overcast': 'Le ciel couvert aide l’espèce ({fish}) à s’alimenter moins creux et plus longtemps',
    'rate.moon': 'Près de la nouvelle ou de la pleine lune — périodes solunaires plus fortes',
    'rate.light': 'Moins de 90 minutes du lever ou du coucher du soleil — moment idéal',
    'rate.major': 'En pleine période solunaire majeure',

    'tac.depth': 'Profondeur visée', 'tac.ideal': 'Eau idéale', 'tac.where': 'Où :', 'tac.lures': 'Leurres et appâts',
    'tac.techniques': 'Techniques', 'tac.today': 'Ajustements du jour',
    'tac.baitNote': 'Vérifiez les règles sur les appâts : l’utilisation et le transport des poissons-appâts vivants sont restreints selon la zone de gestion des appâts.',
    'tip.postFront': 'Après un front : leurres plus petits, présentation plus lente, plus près des abris ou plus creux.',
    'tip.preFront': 'Avant un front : le poisson est actif — couvrez du terrain avec des leurres plus rapides.',
    'tip.sun': 'Plein soleil : pêchez plus creux ou à l’ombre, dans les herbiers ou l’eau teintée; meilleures touches à l’aube et au crépuscule.',
    'tip.wind': 'Venteux : commencez par les pointes et les rives frappées par le vent.',
    'tip.clear': 'Eau claire (visibilité {m} m) : couleurs naturelles, ligne plus fine, pêchez plus creux.',
    'tip.stained': 'Eau teintée (visibilité {m} m) : couleurs vives ou contrastées, vibrations et billes bruyantes.',

    'spots.zoom': 'Zoomez sur un lac (niveau 12 ou plus) pour que la carte bathymétrique puisse être analysée.',
    'spots.none': 'Aucune courbe de profondeur relevée dans cette vue{match}.', 'spots.noneMatch': ' ne correspond à la plage de {a} à {b} m',
    'spots.noneHelp': 'Les courbes du MRN existent pour beaucoup de lacs intérieurs, mais pas tous. Pour les Grands Lacs, activez la couche « Profondeurs des Grands Lacs (SHC NONNA) » et cherchez les cassures de {a} à {b} m.',
    'spots.match': 'Correspondance {n} %', 'spots.target': 'cible {a}–{b} m', 'spots.cells': '{n} cellules analysées',
    'spots.zoomMore': 'zoomez pour plus de détails', 'spots.widened': 'Rien ne correspondait dans la vue d’origine; la recherche a été élargie.',
    'spots.foot': 'Calculé à partir des courbes d’habitat du MRN : profondeur, pente de la cassure et vent. Ne pas utiliser pour la navigation.',
    'spots.fail': 'Impossible de charger les profondeurs : {msg}',
    'why.inside': 'Profondeur de {range}, dans la plage de {a} à {b} m fréquentée en cette saison ({fish})',
    'why.crosses': 'Profondeur de {range}, qui chevauche la plage de {a} à {b} m fréquentée en cette saison ({fish}) — pêchez la partie dans la plage',
    'why.near': 'Profondeur de {range}, près de la plage visée de {a} à {b} m',
    'why.sharp': 'Cassure prononcée : {d} m de dénivelé sur environ 120 m — une ligne que le poisson suit',
    'why.gradual': 'Pente douce ({d} m de dénivelé) — une zone de transition',
    'why.wind': 'Du côté exposé au vent (vent de {deg}°) — les poissons-fourrage et l’espèce visée ({fish}) s’y regroupent',

    'rep.web': 'Rapports de pêche sur le Web ↗', 'rep.videos': 'Vidéos ↗', 'rep.inat': 'Carte iNaturalist ↗',
    'rep.noTaxon': 'Aucune observation communautaire pour cette espèce.', 'rep.query': 'rapport de pêche',
    'rep.count': '<b>{n}</b> observations ({fish}) dans un rayon de {km} km', 'rep.none': 'Aucune observation dans un rayon de {km} km',
    'rep.note': '(iNaturalist — beaucoup sont des prises de pêcheurs)', 'rep.undated': 'Sans date', 'rep.photo': 'Photo — {fish}',
    'rep.view': 'Voir l’observation ↗', 'rep.fail': 'Observations non disponibles : {msg}',
  },
};

export const _DICT_FOR_TESTS = DICT;
