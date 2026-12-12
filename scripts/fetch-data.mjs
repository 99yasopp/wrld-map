// Pulls open datasets into src/data. Run: node scripts/fetch-data.mjs
import { writeFile, mkdir } from 'node:fs/promises';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
const ML = 'https://raw.githubusercontent.com/mledoze/countries/master/dist/countries.json';
const WB = 'https://api.worldbank.org/v2/country/all/indicator';
const HIST = 'https://raw.githubusercontent.com/aourednik/historical-basemaps/master/geojson/world_';

// Natural Earth uses a few non-ISO codes for disputed or partially recognised units.
const ALIAS = { PSX: 'PSE', SDS: 'SSD', SAH: 'ESH', KOS: 'UNK' };

// Display policy. Source data stays intact; hidden entries are not drawn or searchable.
const HIDDEN = new Set(['ISR']);

// Site policy: the source lists Ramallah. This is a display override, not a source edit.
const CAPITAL_OVERRIDES = { PSE: ['Al Quds'] };

const INDICATORS = {
  population: 'SP.POP.TOTL',
  gdp: 'NY.GDP.MKTP.CD',
  gdpPerCapita: 'NY.GDP.PCAP.CD',
  lifeExpectancy: 'SP.DYN.LE00.IN',
};

const HISTORY_YEARS = [1000, 1500, 1815, 1914];

const out = new URL('../src/data/', import.meta.url);
await mkdir(new URL('generated/', out), { recursive: true });
await mkdir(new URL('history/', out), { recursive: true });

const get = async (url) => {
  const res = await fetch(url, { headers: { 'user-agent': 'wrld-map/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

// Four decimals is ~11 m: invisible at globe scale, roughly a fifth off the file size.
const round = (value, digits) => {
  if (Array.isArray(value)) return value.map((v) => round(v, digits));
  return typeof value === 'number' ? Number(value.toFixed(digits)) : value;
};
const roundGeometry = (geometry, digits) => ({ ...geometry, coordinates: round(geometry.coordinates, digits) });

// Three.js triangulates by spherical winding: one counter-clockwise exterior ring fills the
// rest of the globe. The source mixes both, so normalise exteriors clockwise and holes counter-clockwise.
const signedArea = (ring) => {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return area / 2;
};
const orientRing = (ring, clockwise) => {
  const isClockwise = signedArea(ring) < 0;
  return isClockwise === clockwise ? ring : [...ring].reverse();
};
const orientGeometry = (geometry) => {
  if (geometry.type === 'Polygon') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map((ring, i) => orientRing(ring, i === 0)),
    };
  }
  if (geometry.type === 'MultiPolygon') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map((polygon) => polygon.map((ring, i) => orientRing(ring, i === 0))),
    };
  }
  return geometry;
};

console.log('natural earth 50m');
const ne = await get(NE);
const borders = {
  type: 'FeatureCollection',
  features: ne.features.map((f) => {
    const p = f.properties;
    const iso2 = p.ISO_A2 && p.ISO_A2 !== '-99' ? p.ISO_A2 : null;
    return {
      type: 'Feature',
      properties: { iso2, iso3: ALIAS[p.ADM0_A3] ?? p.ADM0_A3 ?? p.ISO_A3, name: p.NAME || p.ADMIN },
      geometry: orientGeometry(roundGeometry(f.geometry, 4)),
    };
  }),
};
await writeFile(new URL('borders-50m.geo.json', out), JSON.stringify(borders));
console.log(`  ${borders.features.length} features`);

console.log('countries');
const ml = await get(ML);
const countries = ml.map((c) => ({
  iso2: c.cca2,
  iso3: c.cca3,
  numeric: c.ccn3,
  name: c.name.common,
  official: c.name.official,
  native: Object.values(c.name.native ?? {})[0]?.common ?? null,
  capital: CAPITAL_OVERRIDES[c.cca3] ?? c.capital ?? [],
  region: c.region ?? null,
  subregion: c.subregion ?? null,
  area: c.area ?? null,
  currencies: Object.entries(c.currencies ?? {}).map(([code, v]) => ({ code, name: v.name, symbol: v.symbol ?? null })),
  languages: Object.values(c.languages ?? {}),
  latlng: c.latlng ?? null,
  borders: c.borders ?? [],
  flag: `https://flagcdn.com/${c.cca2.toLowerCase()}.svg`,
  unMember: c.unMember ?? false,
  display: !HIDDEN.has(c.cca3),
}));
await writeFile(new URL('countries.json', out), JSON.stringify(countries.sort((a, b) => a.name.localeCompare(b.name))));
console.log(`  ${countries.length} countries, ${countries.filter((c) => !c.display).length} hidden`);

// Self-check: every border feature should join a country record, or the globe draws a stray shape.
const known = new Set(countries.map((c) => c.iso3));
const orphans = [...new Set(borders.features.map((f) => f.properties.iso3).filter((i) => !known.has(i)))];
if (orphans.length) console.warn(`  borders without a country record: ${orphans.join(', ')}`);

console.log('world bank');
const wb = {};
for (const [key, id] of Object.entries(INDICATORS)) {
  const json = await get(`${WB}/${id}?format=json&mrnev=1&per_page=400`);
  for (const row of json[1] ?? []) {
    if (row.value == null) continue;
    wb[row.countryiso3code] ??= {};
    wb[row.countryiso3code][key] = { value: row.value, year: Number(row.date) };
  }
  console.log(`  ${key}: ${json[1]?.length ?? 0}`);
}
await writeFile(new URL('generated/worldbank.json', out), JSON.stringify(wb));

// Historical borders: aourednik/historical-basemaps, GPL-3.0. See LICENSE-history.txt.
console.log('historical borders');
const lngSpan = (geometry) => {
  let min = 180;
  let max = -180;
  const walk = (coords) => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === 'number') {
      min = Math.min(min, coords[0]);
      max = Math.max(max, coords[0]);
      return;
    }
    for (const c of coords) walk(c);
  };
  walk(geometry.coordinates);
  return max - min;
};
for (const year of HISTORY_YEARS) {
  const json = await get(`${HIST}${year}.geojson`);
  // Rings that wrap the whole globe are triangulated as their complement and flood the map.
  const usable = json.features.filter((f) => lngSpan(f.geometry) <= 350);
  const features = usable.map((f) => ({
    type: 'Feature',
    properties: {
      name: (f.properties.NAME ?? '').trim(),
      subject: (f.properties.SUBJECTO ?? '').trim() || null,
    },
    geometry: orientGeometry(roundGeometry(f.geometry, 3)),
  }));
  await writeFile(new URL(`history/${year}.geo.json`, out), JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(
    `  ${year}: ${features.length} features, ${new Set(features.map((f) => f.properties.name).filter(Boolean)).size} named, ${json.features.length - usable.length} wrapped dropped`,
  );
}

console.log('done');
