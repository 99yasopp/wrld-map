# Atlas

A 3D globe you can turn, click and search. Pick a country and read its basic facts,
World Bank economy figures, and neighbours. Four historical snapshots show the world
as a set of powers. Everything is a static site.

## Run

```bash
npm install
npm run dev        # local dev server
npm run build      # static build into dist/
npm run preview    # serve the build
```

## Refresh the data

Data is fetched once at build time, never in the browser:

```bash
node scripts/fetch-data.mjs
```

Writes `src/data/borders-110m.geo.json`, `countries.json` and
`generated/worldbank.json`.

- Borders: Natural Earth, public domain.
- Country facts: [mledoze/countries](https://github.com/mledoze/countries) (open data, derived from REST Countries).
- Economy: World Bank API, latest available year per country.
- Flags: flagcdn.com.

Each country panel states its source. Figures are the latest the World Bank has and
may lag a year or two.

## Display policy

`scripts/fetch-data.mjs` keeps every source record and marks entries that should not
be drawn or searchable with `display: false`. Currently Israel is hidden; the source
data still contains it, and the globe shows an empty space where its polygons were.
This is an explicit display choice, not an edit to the underlying geography. To
reverse it, remove the ISO3 code from `HIDDEN` in the fetch script and rerun it.

Historical snapshots are schematic: coloured circles around a centre of power, not
border surveys. They live in `src/data/history.json`.

## Settings

Theme, name language (English or native), labels, choropleth layer (population,
GDP per person, area), motion and interface language. State is mirrored in the URL,
so any view is shareable, e.g. `?c=JPN&t=light&ly=population`.

Keys: `/` focuses search, `Esc` closes the panel or settings.
