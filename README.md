# Wrld/Map

**Live: https://99yasopp.github.io/wrld-map/**

A flat, pannable world map you can click and search. Pick a country for its facts,
World Bank figures and neighbours, or step back to 1000, 1500, 1815 and 1914 and see
the world as real historical polygons rather than modern borders.

Static site, no backend, no API calls in the browser.

## Run

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Refresh the data

```bash
node scripts/fetch-data.mjs
```

Writes `public/borders.json`, `public/history/<year>.json`, `countries.json` and
`generated/worldbank.json`. Geometry is simplified (RDP) and quantized to three
decimals, so the whole map is fetched as plain JSON instead of bundling a map library.

- **Borders**: Natural Earth 1:50m admin-0 countries, public domain. Covers 242
  units, including Malta, Cape Verde, Andorra, Monaco, Vatican City, San Marino.
  0.9 MB raw / ~320 KB gzip.
- **Country facts**: [mledoze/countries](https://github.com/mledoze/countries).
- **Economy**: World Bank API, latest available year per country.
- **Flags**: flagcdn.com.
- **Historical borders**: [aourednik/historical-basemaps](https://github.com/aourednik/historical-basemaps), GPL-3.0. See `LICENSE-history.txt`. Hand-traced, schematic, not a survey. One year at a time, 85–130 KB gzip.

Countries with no separate polygon at 1:50m, plus every state under 1,000 km²,
also get a clickable dot on the map so they stay findable: Vatican, Monaco,
San Marino, Malta, Singapore, the Caribbean and Pacific microstates, and units
merged into a parent (French Guiana, Réunion, Gibraltar, Kosovo, and similar).

## Display policy

The source data keeps every record. The fetch script marks entries that should not
be drawn or searched with `display: false`; Israel is currently hidden, and the map
shows an empty space where its polygons were. Removing the code from `HIDDEN` and
rerunning the script reverses it.

Palestine's capital is displayed as **Al Quds**, via an explicit override in the
fetch script. The underlying dataset lists Ramallah; the panel source line still
names the dataset.

## Design notes

- Printed-atlas palette, one serif for place names, one sans for data.
- SVG + `d3-geo` (Natural Earth projection); drag, wheel, pinch and +/−/reset
  controls; no WebGL, so it runs on a phone without a 3D engine.
- Settings: theme, English/native names, labels, choropleth (population, GDP per
  person, area), motion, interface language (English/French).
- State is mirrored in the URL (`?c=JPN&t=light&ly=population&y=1914`) so any view
  is shareable.
- Palestine is the only country with its own treatment: copper-gold gradient and a
  soft pulsing halo. Reduced motion turns the pulse off; the effect does not exist
  in historical mode.
- `Esc` closes panels, `/` focuses search.

## Licences

- Application code: MIT (`LICENSE`).
- Historical geometry: GPL-3.0 (`LICENSE-history.txt`).
- Natural Earth: public domain. World Bank: open data. mledoze/countries: open data.
