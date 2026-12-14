# 🎣 Fish Finder Ontario

Pick the fish you want to catch, then use your GPS, search for a lake or tap the map. The app shows you:

| Panel | What you get | Source (live) |
|---|---|---|
| 📍 **Location** | Lake name and **Fisheries Management Zone** (FMZ 1–20) | Ontario LIO open data |
| 🇨🇦 **English and French** | Switch language with the button beside the title (also follows your browser, and `#lang=fr` in a link). Interface, fishing tips, weather and outlook are translated; regulation text is shown as published in the English summary, with links to the official French zone pages | — |
| 📜 **Regulations** | Season status today (open, closed until a date, or catch-and-release only), Sport and Conservation licence limits, size and slot rules — plus **lake-specific rules**: waterbody exceptions, species exceptions, fish sanctuaries and bait restrictions (e.g. no live baitfish) for the lake you're on, with closures checked against today's date | 2026 Ontario Fishing Regulations Summary (bundled) |
| 🏞️ **Lake info & stocking** | Area, max/mean depth, water clarity, cold/cool/warm type, whether MNR has recorded your fish in the lake, the lake's **stocking history**, and **nearby lakes stocked** with your fish | MNR Aquatic Resource Areas and MNR fish stocking data |
| 🌤️ **Weather & feeding times** | Temperature, wind, barometric pressure and its trend, sunrise/sunset, moon phase, solunar major/minor periods and a 1–5★ fishing outlook | Open-Meteo, SunCalc |
| 🎯 **Best spots** | Ranked spots on the depth chart, chosen by depth match for the season, drop-off steepness and wind direction | MNR bathymetry contours |
| 🪝 **Lures & techniques** | Target depth, where to look, lures and bait, techniques, plus adjustments for today's conditions and water clarity | Built-in species guide |
| 📸 **Catch reports** | Recent photo records of your fish nearby (many are anglers' catches), plus links to web, video and Reddit reports | iNaturalist |

The map layers include street, satellite and topo base maps, MNR lake depth contours, FMZ boundaries, Great Lakes depth (CHS NONNA), Québec lake depths and OpenSeaMap navigation marks.

**Québec lakes:** depth lines for 2,210 surveyed Québec lakes come from the Géobase des bathymétries de lac du Québec (MELCCFP, CC-BY 4.0). They are pre-cut into small tiles in `data/qc-depth/` by `tools/build-qc.mjs` (see the comment at its top to rebuild), and best spots are scored on them.

**Québec fishing rules:** all 29 Québec zones (34 with sub-zones) and 1,813 waterbody exceptions, in English and French, copied from Québec's official *Pêche sportive au Québec — Périodes, limites et exceptions* into `data/qc-regs/` by `tools/scrape-qc-regs.mjs` and `tools/merge-qc-regs.mjs`. The zone and any waterbody exception at a tapped point come live from Québec's own map services. The app shows today's status, every period with its catch limit, length limit and gear, and lists each section when a lake or river is split into sections with different rules. Rules for wildlife reserves, ZECs, parks and outfitters can differ and are given on site. Stocking and species records still cover Ontario only.

**Rivers:** no Ontario, Québec or federal open data has depth surveys for rivers such as the Ottawa, Rideau or Trent-Severn, so the app says so and gives river tactics instead.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer. There are no dependencies to install.

```powershell
npm start
```

Then open http://localhost:8000. GPS works on `localhost` or over HTTPS.

Any static web host will also work (GitHub Pages, Netlify and so on). All the data APIs allow browser requests, so the app needs no backend.

```powershell
npm test
```

The tests check that every season string in the regulations data parses, the 2026 calendar dates, and the spot scoring.

## Project layout

```
index.html            page shell (Leaflet, esri-leaflet and SunCalc come from a CDN)
css/styles.css        dark, mobile-friendly UI
js/app.js             UI and map wiring
js/services.js        live data: zones, lakes, contours, stocking, iNaturalist, weather, search
js/regs.js            regulations loader and season-date parser ("Friday before third Saturday in May")
js/exceptions.js      lake-specific rules: name matching, sanctuary and season checks
js/spots.js           best-spot scoring from depth contours
js/solunar.js         solunar periods and conditions rating
js/species.js         species profiles: seasonal depths, lures, techniques
data/regulations.json zone-wide rules for all 20 FMZs, transcribed from the 2026 summary
data/exceptions/      fmz-1.json … fmz-20.json: species exceptions, waterbody exceptions and fish sanctuaries
tests/                node:test unit tests
```

## Updating the regulations each year

`data/regulations.json` holds the **zone-wide** seasons and limits for each FMZ, copied word for word from
`https://www.ontario.ca/document/ontario-fishing-regulations-summary/fisheries-management-zone-N`.
Lake-specific rules are in `data/exceptions/fmz-N.json`: each entry has the verbatim waterbody text, the `names` used to match a lake, and its rules (`text`, `species`, `type`, `dates`).
When the new summary comes out (usually in December), update the text, bump `year`, and run `npm test`. It checks that every zone-wide season and every exception/sanctuary date still parses.

## Important limitations

- **Lake rules are matched by lake name, and by distance when the rule gives coordinates** (so one of Ontario's many "Long Lake"s doesn't pick up another's rules). A lake that goes by another name, or a river where only one stretch has a rule, may need a manual check — the app shows the full official description of each matching rule so you can confirm it covers where you're standing. Rules for areas (counties, townships, "all waters of FMZ 19") are listed separately under *Area-wide rules*.
- In-season changes published as **fishing notices** are not tracked. Check https://www.ontario.ca/page/fishing-notices-and-updates.
- Best spots is a heuristic built from MNR fish-habitat contours. It tells you where to start looking; it does not guarantee fish. Many inland lakes have no survey contours.
- **Never use the depth data for navigation.**
- Stocking data covers recreational stocking for roughly the last 10 years.

## Data licences

Ontario data: [Open Government Licence – Ontario](https://www.ontario.ca/page/open-government-licence-ontario).
Weather: [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Observations: [iNaturalist](https://www.inaturalist.org).
Base maps: © OpenStreetMap contributors and © Esri. Charts: CHS NONNA (not for navigation) and © OpenSeaMap. Québec lake depths: © MELCCFP, Géobase des bathymétries de lac du Québec, CC-BY 4.0.
