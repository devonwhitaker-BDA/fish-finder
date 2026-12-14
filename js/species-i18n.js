// Species names, season labels and fishing tips in the current language.
import { SEASONS, SPECIES } from './species.js';
import { SEASONS_FR, SPECIES_FR } from './species-fr.js';
import { getLang } from './i18n.js';

const fr = () => getLang() === 'fr';

export const speciesName = (sp) => (fr() && SPECIES_FR[sp.id]?.name) || sp.name;
export const seasonLabel = (key) => (fr() && SEASONS_FR[key]) || SEASONS[key];

/** The season profile with text swapped for French; depths and scores stay from species.js. */
export function seasonProfile(sp, key) {
  const p = sp.seasons[key];
  const f = fr() && SPECIES_FR[sp.id]?.seasons?.[key];
  return f ? { ...p, where: f.where || p.where, lures: f.lures || p.lures, techniques: f.techniques || p.techniques } : p;
}

// Government data uses English common names; show ours in French where we know the species.
const byDataName = new Map();
for (const sp of SPECIES) for (const n of [...sp.araNames, ...sp.stockNames]) if (!byDataName.has(n)) byDataName.set(n, sp);
const EXTRA_FR = {
  'Atlantic Salmon': 'Saumon atlantique', 'Coho Salmon': 'Saumon coho', 'Chinook Salmon': 'Saumon chinook', 'Rock Bass': 'Crapet de roche',
  'Pumpkinseed': 'Crapet-soleil', 'Bluegill': 'Crapet arlequin', 'White Sucker': 'Meunier noir', 'Cisco (Lake Herring)': 'Cisco de lac',
  'Burbot': 'Lotte', 'Brown Bullhead': 'Barbotte brune', 'Lake Sturgeon': 'Esturgeon jaune', 'Rainbow Smelt': 'Éperlan arc-en-ciel',
  'Black Crappie': 'Marigane noire', 'Common Carp': 'Carpe commune', 'Freshwater Drum': 'Malachigan', 'Bowfin': 'Poisson-castor',
  'Longnose Gar': 'Lépisosté osseux', 'Golden Shiner': 'Méné jaune', 'Fathead Minnow': 'Tête-de-boule', 'Sauger': 'Doré noir',
};
export function dataSpeciesName(n) {
  if (!fr()) return n;
  if (EXTRA_FR[n]) return EXTRA_FR[n];
  const sp = byDataName.get(n);
  return sp ? speciesName(sp) : n;
}
const STAGE_FR = { Fry: 'Alevins', Fingerlings: 'Alevins d’automne', 'Fall Fingerlings': 'Alevins d’automne', 'Summer Fingerlings': 'Estivaux', 'Spring Fingerlings': 'Alevins de printemps', Yearlings: 'Poissons d’un an', Adults: 'Adultes', Eggs: 'Œufs', 'Sub-Adults': 'Subadultes' };
export const stageName = (s) => (fr() && STAGE_FR[s]) || s;
