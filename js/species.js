// Species profiles: habitat, seasonal depth ranges (metres), lures and techniques.
// This is general angling guidance for Ontario waters, not regulation data.
//
// regKey      -> key in data/regulations.json
// araNames    -> names used in Ontario's Aquatic Resource Area species lists
// stockNames  -> names used in Ontario's fish stocking dataset
// inatTaxonId -> iNaturalist taxon id (for nearby catch/observation reports)
// seasons     -> ice | spring | summer | fall
//   depth: [min, max] metres where the fish usually hold
//   structure: 0..1 how strongly the fish relate to drop-offs / breaklines
//   where: plain-language spots to look for
//   lures / techniques: what to throw and how

export const SEASONS = {
  ice: 'Ice / cold water',
  spring: 'Spring (pre & post-spawn)',
  summer: 'Summer',
  fall: 'Fall',
};

export const SPECIES = [
  {
    id: 'walleye', name: 'Walleye', sci: 'Sander vitreus', regKey: 'walleye',
    araNames: ['Walleye'], stockNames: ['Walleye'], inatTaxonId: 48154,
    tempC: [13, 21], lowLight: true, windBonus: 1,
    seasons: {
      ice: { depth: [4, 12], structure: 0.8,
        where: 'Mid-depth humps, points and the edges of basins; move shallower at dusk.',
        lures: ['Jigging spoon (Buckshot, Swedish Pimple) tipped with a minnow head', 'Jigging Rap / lipless blade baits', 'Live minnow on a tip-up or deadstick'],
        techniques: ['Jig 30–60 cm off bottom with sharp lifts and long pauses', 'Set a deadstick minnow beside your jigging hole', 'Fish hard at first and last light'] },
      spring: { depth: [1, 5], structure: 0.5,
        where: 'Rocky shoals, river mouths and gravel shorelines near spawning areas; current seams below rapids.',
        lures: ['1/8–1/4 oz jig with a minnow or 3" paddle-tail', 'Slip bobber with a leech', 'Shallow-running stickbait (Husky Jerk) at night'],
        techniques: ['Slow jig along the bottom on wind-blown shorelines', 'Cast stickbaits over shallow rock after dark', 'Drift current seams with a jig and minnow'] },
      summer: { depth: [5, 12], structure: 1,
        where: 'Main-lake points, sunken humps and the first major breakline; weed edges in stained lakes.',
        lures: ['Bottom bouncer with a spinner harness and crawler', 'Lindy rig with a leech or minnow', 'Deep-diving crankbaits trolled along breaklines'],
        techniques: ['Troll or drift breaklines at 1.5–2.5 km/h', 'Fish wind-blown points — the "walleye chop"', 'Go shallower at dawn, dusk and on cloudy days'] },
      fall: { depth: [4, 15], structure: 0.9,
        where: 'Steep drop-offs, rock piles and points near deep water; shallow rock at night as water cools.',
        lures: ['Jig and large minnow (3/8 oz)', 'Blade baits', 'Stickbaits trolled at night'],
        techniques: ['Vertical jig steep breaks', 'Slow your presentation as water cools', 'Night trolling over shallow rock'] },
    },
  },
  {
    id: 'northern_pike', name: 'Northern Pike', sci: 'Esox lucius', regKey: 'northern_pike',
    araNames: ['Northern Pike'], stockNames: ['Northern Pike'], inatTaxonId: 55387,
    tempC: [10, 20], lowLight: false, windBonus: 0.3,
    seasons: {
      ice: { depth: [1, 6], structure: 0.4,
        where: 'Shallow weedy bays and the edges of remaining green weeds.',
        lures: ['Tip-up with a large dead smelt or herring', 'Large jigging spoons', 'Live sucker under a tip-up'],
        techniques: ['Spread tip-ups along weed edges', 'Quick-strike rigs for release', 'Mid-day often best'] },
      spring: { depth: [0.5, 3], structure: 0.2,
        where: 'Shallow, dark-bottomed back bays and marsh edges that warm first.',
        lures: ['Inline spinners (Mepps, Blue Fox)', 'Spoons (Dardevle, Williams)', 'Suspending jerkbaits'],
        techniques: ['Slow-roll spinners through shallow bays', 'Pause jerkbaits for 5–10 seconds in cold water', 'Target the warmest, most sheltered water'] },
      summer: { depth: [2, 8], structure: 0.5,
        where: 'Outside weed edges, weedy points and cabbage beds; big fish go deeper and cooler.',
        lures: ['Spinnerbaits', 'Large swimbaits', 'Topwater (buzzbaits, walk-the-dog) at dawn'],
        techniques: ['Work weed edges parallel to the boat', 'Use steel or heavy fluoro leader', 'Troll big crankbaits along weedlines for trophies'] },
      fall: { depth: [2, 8], structure: 0.6,
        where: 'Remaining green weeds, points and rocky drops near weed beds.',
        lures: ['Large spoons', 'Big soft swimbaits', 'Jerkbaits'],
        techniques: ['Find the last green weeds', 'Upsize baits — pike feed heavily in fall', 'Slow down as water drops below 10 °C'] },
    },
  },
  {
    id: 'smallmouth_bass', name: 'Smallmouth Bass', sci: 'Micropterus dolomieu', regKey: 'smallmouth_bass',
    araNames: ['Smallmouth Bass'], stockNames: ['Smallmouth Bass'], inatTaxonId: 49590,
    tempC: [18, 24], lowLight: false, windBonus: 0.6,
    seasons: {
      ice: { depth: [6, 15], structure: 0.8,
        where: 'Deep rock and wintering holes; largely inactive.',
        lures: ['Small jigging spoon', 'Tube jig'],
        techniques: ['Very slow vertical presentations (catch-and-release; check season)'] },
      spring: { depth: [1, 5], structure: 0.6,
        where: 'Rocky, gravel flats and shoals near deeper water; sheltered north shores warm first.',
        lures: ['Suspending jerkbaits', 'Tube jigs', 'Ned rig'],
        techniques: ['Long pauses on jerkbaits in cold water', 'Drag tubes over rock and gravel', 'Check the bass season — many zones open late June'] },
      summer: { depth: [3, 9], structure: 1,
        where: 'Rocky points, shoals, humps and boulder fields; offshore structure on clear lakes.',
        lures: ['Drop-shot with a 3–4" minnow bait', 'Tube jigs', 'Topwater poppers/walkers at dawn', 'Crayfish-colour crankbaits'],
        techniques: ['Drop-shot over rock you see on sonar', 'Drift humps and work tubes on bottom', 'Throw topwater early on calm mornings'] },
      fall: { depth: [5, 12], structure: 1,
        where: 'Deep rock edges and steep breaks close to their wintering areas.',
        lures: ['Hair jigs', 'Blade baits', 'Large tubes'],
        techniques: ['Fish slowly along steep breaks', 'Schools tighten up — when you catch one, stay'] },
    },
  },
  {
    id: 'largemouth_bass', name: 'Largemouth Bass', sci: 'Micropterus salmoides', regKey: 'largemouth_bass',
    araNames: ['Largemouth Bass'], stockNames: ['Largemouth Bass'], inatTaxonId: 49587,
    tempC: [20, 27], lowLight: false, windBonus: 0.3,
    seasons: {
      ice: { depth: [3, 8], structure: 0.5,
        where: 'Deeper edges of weedy bays.',
        lures: ['Small spoon', 'Jigging minnow'],
        techniques: ['Slow vertical jigging (check season / release rules)'] },
      spring: { depth: [0.5, 3], structure: 0.3,
        where: 'Shallow, warm, protected bays with emerging weeds, docks and wood.',
        lures: ['Wacky-rigged stickworm (Senko)', 'Lipless crankbait', 'Spinnerbait'],
        techniques: ['Fish the warmest bays first', 'Slow, weightless plastics around cover', 'Check the bass season — many zones open late June'] },
      summer: { depth: [1, 5], structure: 0.5,
        where: 'Thick weeds, lily pads, docks, fallen trees and weed edges.',
        lures: ['Hollow-body frog', 'Texas-rigged creature bait', 'Jig with craw trailer', 'Chatterbait'],
        techniques: ['Frog over pads and slop', 'Punch heavy mats with a heavy weight', 'Flip docks and wood in the heat of the day'] },
      fall: { depth: [1, 6], structure: 0.5,
        where: 'Remaining green weeds and transition areas into deeper water.',
        lures: ['Lipless crankbait', 'Spinnerbait', 'Swim jig'],
        techniques: ['Cover water to find baitfish schools', 'Rip lipless baits out of the weeds'] },
    },
  },
  {
    id: 'muskellunge', name: 'Muskellunge', sci: 'Esox masquinongy', regKey: 'muskellunge',
    araNames: ['Muskellunge'], stockNames: ['Muskellunge'], inatTaxonId: 100429,
    tempC: [15, 24], lowLight: false, windBonus: 0.6,
    seasons: {
      ice: { depth: [3, 10], structure: 0.6,
        where: 'Mostly closed in winter in Ontario — check your zone season.',
        lures: ['—'], techniques: ['Season is usually closed; check regulations'] },
      spring: { depth: [1, 4], structure: 0.3,
        where: 'Shallow bays warming first (season usually closed until June).',
        lures: ['Smaller bucktails', 'Jerkbaits'], techniques: ['Check the opener — most zones open in June'] },
      summer: { depth: [2, 8], structure: 0.6,
        where: 'Weedy points, cabbage beds, rock reefs and open water over basins (suspended).',
        lures: ['Bucktails (double #10 blades)', 'Topwater (Pacemaker, Top Raider)', 'Large glide baits and soft swimbaits'],
        techniques: ['Figure-eight at the boat on every cast', 'Troll big crankbaits along breaklines', 'Use a 130 lb+ leader and large landing net'] },
      fall: { depth: [3, 12], structure: 0.8,
        where: 'Steep breaks near weed beds; follow schools of cisco/whitefish.',
        lures: ['Large rubber baits (Bulldawg)', 'Big jerkbaits', 'Trolled big crankbaits'],
        techniques: ['Fish slow with big baits — fall is trophy season', 'Fish fronts and falling barometer days'] },
    },
  },
  {
    id: 'lake_trout', name: 'Lake Trout', sci: 'Salvelinus namaycush', regKey: 'lake_trout',
    araNames: ['Lake Trout'], stockNames: ['Lake Trout'], inatTaxonId: 111991,
    tempC: [8, 12], lowLight: false, windBonus: 0, coldWater: true,
    seasons: {
      ice: { depth: [5, 25], structure: 0.7,
        where: 'Points and humps near deep water; often roam high in the water column.',
        lures: ['White tube jigs (3–4")', 'Jigging spoons', 'Bucktail jigs', 'Dead cisco/smelt on a tip-up'],
        techniques: ['Watch flasher and reel up away from marked fish to trigger chases', 'Fish the whole water column, not just bottom'] },
      spring: { depth: [1, 10], structure: 0.5,
        where: 'Shallow rocky shorelines right after ice-out while water is cold.',
        lures: ['Spoons', 'Stickbaits (long casts or flatline trolling)'],
        techniques: ['Flatline troll shorelines after ice-out', 'Cast spoons off points'] },
      summer: { depth: [15, 35], structure: 0.8,
        where: 'Deep, cold water below the thermocline over deep basins and steep breaks.',
        lures: ['Spoons behind downriggers', 'Williams Wabler', 'Tubes and heavy jigs vertically'],
        techniques: ['Downrigger or wire-line troll at 15–30 m', 'Vertical jig fish marked on sonar'] },
      fall: { depth: [3, 15], structure: 0.8,
        where: 'Rocky spawning shoals — but lake trout season usually closes Sept 30 or Labour Day.',
        lures: ['Spoons', 'Jigs'],
        techniques: ['Check closing date — many zones close at Labour Day'] },
    },
  },
  {
    id: 'brook_trout', name: 'Brook Trout', sci: 'Salvelinus fontinalis', regKey: 'brook_trout',
    araNames: ['Brook Trout'], stockNames: ['Brook Trout'], inatTaxonId: 49596,
    tempC: [11, 16], lowLight: true, windBonus: 0, coldWater: true,
    seasons: {
      ice: { depth: [1, 5], structure: 0.3,
        where: 'Shallow shoreline areas and inflows in stocked lakes; brookies cruise shallow under ice.',
        lures: ['Small spoons', 'Worm or wax worm on a small hook', 'Small jigging minnows'],
        techniques: ['Fish 1–3 m of water near shore', 'Use light line (2–4 lb)'] },
      spring: { depth: [0.5, 3], structure: 0.3,
        where: 'Shorelines, inlets and spring-fed areas after ice-out.',
        lures: ['Small inline spinners', 'Small spoons', 'Worms', 'Flies (streamers)'],
        techniques: ['Cast along shorelines and inlets', 'Light tackle and stealthy approach'] },
      summer: { depth: [3, 10], structure: 0.4,
        where: 'Cold springs, deeper water and stream mouths; streams with cover and undercut banks.',
        lures: ['Small spoons', 'Worms', 'Dry flies at dusk'],
        techniques: ['Fish early and late', 'Find cold groundwater inflows'] },
      fall: { depth: [1, 5], structure: 0.3,
        where: 'Shallow gravel near springs (spawning — season often closed).',
        lures: ['Spinners', 'Spoons'], techniques: ['Check season — many zones close Sept 30 or Labour Day'] },
    },
  },
  {
    id: 'rainbow_trout', name: 'Rainbow Trout / Steelhead', sci: 'Oncorhynchus mykiss', regKey: 'rainbow_trout',
    araNames: ['Rainbow Trout'], stockNames: ['Rainbow Trout'], inatTaxonId: 47516,
    tempC: [10, 16], lowLight: false, windBonus: 0, coldWater: true,
    seasons: {
      ice: { depth: [1, 6], structure: 0.3,
        where: 'Shallow to mid-depth in stocked lakes.',
        lures: ['Small spoons', 'Wax worms', 'Powerbait'], techniques: ['Fish near the top of the water column'] },
      spring: { depth: [0.5, 4], structure: 0.3,
        where: 'Tributary rivers for steelhead runs; shorelines in inland lakes.',
        lures: ['Spawn sacs', 'Float rig with roe or beads', 'Small spinners'],
        techniques: ['Float-fish (centrepin) river runs and pools', 'Drift naturally with current'] },
      summer: { depth: [5, 20], structure: 0.3,
        where: 'Cool water near the thermocline; suspended over deep water in the Great Lakes.',
        lures: ['Trolled spoons', 'Stickbaits', 'Worms under a float in small lakes'],
        techniques: ['Troll with downriggers to the thermocline', 'Fish early and late in small lakes'] },
      fall: { depth: [0.5, 5], structure: 0.3,
        where: 'River mouths and tributaries as steelhead run.',
        lures: ['Spawn sacs', 'Beads', 'Spinners'], techniques: ['Float-fish deep runs', 'Fish river mouths at first light'] },
    },
  },
  {
    id: 'brown_trout', name: 'Brown Trout', sci: 'Salmo trutta', regKey: 'brown_trout',
    araNames: ['Brown Trout'], stockNames: ['Brown Trout'], inatTaxonId: 47518,
    tempC: [12, 19], lowLight: true, windBonus: 0, coldWater: true,
    seasons: {
      ice: { depth: [1, 6], structure: 0.3, where: 'Near shore in lakes where open.', lures: ['Small spoons', 'Minnows'], techniques: ['Fish low light'] },
      spring: { depth: [0.5, 4], structure: 0.3, where: 'Warm shallow shorelines of the Great Lakes; river pools.', lures: ['Stickbaits', 'Spoons', 'Streamers'], techniques: ['Flatline troll shallow shorelines', 'Swing streamers in rivers'] },
      summer: { depth: [5, 20], structure: 0.4, where: 'Cool deep water; rivers at night.', lures: ['Trolled spoons', 'Mouse flies at night'], techniques: ['Fish at night in rivers', 'Troll near thermocline in lakes'] },
      fall: { depth: [0.5, 5], structure: 0.3, where: 'River mouths and tributaries during spawning runs.', lures: ['Spawn sacs', 'Spinners', 'Streamers'], techniques: ['Float-fish runs'] },
    },
  },
  {
    id: 'yellow_perch', name: 'Yellow Perch', sci: 'Perca flavescens', regKey: 'yellow_perch',
    araNames: ['Yellow Perch'], stockNames: ['Yellow Perch'], inatTaxonId: 58627,
    tempC: [18, 24], lowLight: false, windBonus: 0.3,
    seasons: {
      ice: { depth: [3, 10], structure: 0.5,
        where: 'Mud flats and basin edges adjacent to weeds; schools roam.',
        lures: ['Small jigging spoon tipped with a minnow head or perch eye', 'Tungsten jig with a wax worm or plastic', 'Small minnow on a dropper'],
        techniques: ['Drill lots of holes and move to find schools', 'Pound bottom to stir up mud, then hold still'] },
      spring: { depth: [1, 4], structure: 0.3,
        where: 'Shallow weedy bays and harbours.',
        lures: ['Small minnow under a float', 'Worm on a small hook', '1/16 oz jig and plastic'],
        techniques: ['Fish near emerging weeds', 'Light line and small hooks'] },
      summer: { depth: [3, 8], structure: 0.5,
        where: 'Weed edges and sand/rock transitions; deeper flats on big lakes.',
        lures: ['Worm on a drop-shot or crawler harness', 'Small jigs', 'Perch spreader with minnows'],
        techniques: ['Drift until you hit a school, then anchor', 'Fish just off bottom'] },
      fall: { depth: [4, 10], structure: 0.5,
        where: 'Deeper weed edges and basin flats.',
        lures: ['Minnows', 'Small jigs'], techniques: ['Follow schools out to deeper flats'] },
    },
  },
  {
    id: 'crappie', name: 'Crappie', sci: 'Pomoxis nigromaculatus', regKey: 'crappie',
    araNames: ['Black Crappie', 'White Crappie'], stockNames: ['Black Crappie'], inatTaxonId: 49594,
    tempC: [18, 24], lowLight: true, windBonus: 0,
    seasons: {
      ice: { depth: [4, 10], structure: 0.5, where: 'Suspended over the deepest basins of weedy bays.', lures: ['Small minnow', 'Tiny jigs with plastics'], techniques: ['Watch electronics — crappie suspend', 'Best at dusk'] },
      spring: { depth: [0.5, 3], structure: 0.3, where: 'Shallow bays with wood, reeds and docks.', lures: ['Small tube jig under a float', 'Minnow under a float'], techniques: ['Slow and shallow', 'Fish docks and fallen trees'] },
      summer: { depth: [3, 8], structure: 0.5, where: 'Weed edges, brush piles and suspended near cover.', lures: ['Small curly-tail grubs', 'Minnows'], techniques: ['Fish low light', 'Count your lure down to find depth'] },
      fall: { depth: [3, 8], structure: 0.5, where: 'Deeper weed edges and basins.', lures: ['Minnows', 'Small jigs'], techniques: ['Schools up — stay on them'] },
    },
  },
  {
    id: 'lake_whitefish', name: 'Lake Whitefish', sci: 'Coregonus clupeaformis', regKey: 'lake_whitefish',
    araNames: ['Lake Whitefish'], stockNames: ['Lake Whitefish'], inatTaxonId: 98445,
    tempC: [8, 14], lowLight: false, windBonus: 0, coldWater: true,
    seasons: {
      ice: { depth: [10, 30], structure: 0.6, where: 'Edges of deep basins and humps (famous on Lake Simcoe).', lures: ['Small spoon with a teaser fly above', 'Jigging minnow'], techniques: ['Pound bottom then lift slowly', 'Tiny baits — they have small mouths'] },
      spring: { depth: [5, 20], structure: 0.5, where: 'Mid-depth flats.', lures: ['Small jigs', 'Spoons'], techniques: ['Light line and patience'] },
      summer: { depth: [20, 40], structure: 0.5, where: 'Deep, cold water.', lures: ['Small spoons', 'Jigs'], techniques: ['Fish near bottom in deep water'] },
      fall: { depth: [5, 20], structure: 0.6, where: 'Moving shallower toward shoals.', lures: ['Small spoons', 'Flies'], techniques: ['Check zone season'] },
    },
  },
  {
    id: 'channel_catfish', name: 'Channel Catfish', sci: 'Ictalurus punctatus', regKey: 'channel_catfish',
    araNames: ['Channel Catfish'], stockNames: ['Channel Catfish'], inatTaxonId: 81554,
    tempC: [21, 29], lowLight: true, windBonus: 0,
    seasons: {
      ice: { depth: [4, 10], structure: 0.6, where: 'Deep holes in rivers.', lures: ['Cut bait'], techniques: ['Slow and on bottom'] },
      spring: { depth: [1, 5], structure: 0.5, where: 'River mouths and warming backwaters.', lures: ['Worms', 'Cut bait'], techniques: ['Fish on bottom with a slip sinker'] },
      summer: { depth: [2, 8], structure: 0.6, where: 'Deep river holes, outside bends and current breaks; feed shallow at night.', lures: ['Cut bait', 'Nightcrawlers', 'Chicken liver'], techniques: ['Fish at night', 'Use a sliding sinker rig on bottom'] },
      fall: { depth: [3, 10], structure: 0.6, where: 'Deeper holes as water cools.', lures: ['Cut bait'], techniques: ['Bottom rig in holes'] },
    },
  },
  {
    id: 'splake', name: 'Splake', sci: 'Salvelinus fontinalis × namaycush', regKey: 'splake',
    araNames: ['Splake'], stockNames: ['Splake'], inatTaxonId: null,
    tempC: [8, 14], lowLight: false, windBonus: 0, coldWater: true,
    seasons: {
      ice: { depth: [2, 10], structure: 0.5, where: 'Shoreline drop-offs and points in stocked lakes.', lures: ['Small spoons', 'Tube jigs', 'Minnows'], techniques: ['Fish shallow to mid-depth', 'Popular winter target in stocked lakes'] },
      spring: { depth: [1, 6], structure: 0.4, where: 'Shorelines after ice-out.', lures: ['Spoons', 'Spinners'], techniques: ['Cast shorelines'] },
      summer: { depth: [8, 20], structure: 0.6, where: 'Cool deep water.', lures: ['Trolled spoons', 'Jigs'], techniques: ['Troll near thermocline'] },
      fall: { depth: [2, 10], structure: 0.5, where: 'Shoals and shorelines.', lures: ['Spoons'], techniques: ['Check season'] },
    },
  },
  {
    id: 'pacific_salmon', name: 'Chinook / Coho Salmon', sci: 'Oncorhynchus tshawytscha', regKey: 'pacific_salmon',
    araNames: ['Chinook Salmon', 'Coho Salmon'], stockNames: ['Chinook Salmon', 'Coho Salmon'], inatTaxonId: 54191,
    tempC: [10, 14], lowLight: false, windBonus: 0, coldWater: true,
    seasons: {
      ice: { depth: [1, 6], structure: 0.2, where: 'Open river sections and harbours.', lures: ['Spoons'], techniques: ['Limited winter fishing'] },
      spring: { depth: [1, 15], structure: 0.2, where: 'Warmer near-shore water and river plumes in the Great Lakes.', lures: ['Small spoons', 'Stickbaits', 'Dodger & fly'], techniques: ['Troll shallow near-shore temperature breaks'] },
      summer: { depth: [15, 40], structure: 0.2, where: 'Offshore, near the thermocline over deep water.', lures: ['Flasher & fly', 'Spoons', 'Meat rigs'], techniques: ['Downrigger troll at 10–12 °C water', 'Watch for temperature breaks and baitfish'] },
      fall: { depth: [1, 8], structure: 0.2, where: 'River mouths, harbours and tributaries during runs.', lures: ['Spawn sacs', 'Large spoons', 'Glow lures at night'], techniques: ['Fish pier heads and river mouths at dawn', 'Float-fish rivers'] },
    },
  },
];

export const speciesById = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

/** Pick a season from the date (and optional water temperature in °C). */
export function guessSeason(date = new Date(), waterTempC = null, iceLikely = null) {
  const m = date.getMonth(); // 0 = Jan
  if (iceLikely === true) return 'ice';
  if (waterTempC != null && !Number.isNaN(waterTempC)) {
    if (waterTempC <= 4) return 'ice';
    if (waterTempC < 15) return m <= 6 ? 'spring' : 'fall';
    if (waterTempC < 20 && m >= 8) return 'fall';
    return 'summer';
  }
  if (iceLikely === false) {
    // Weather says no ice yet / anymore
    if (m >= 10 || m <= 0) return 'fall';
    if (m <= 3) return 'spring';
  }
  if (m <= 2 || m === 11) return 'ice';
  if (m <= 5) return 'spring';
  if (m <= 8) return 'summer';
  return 'fall';
}
