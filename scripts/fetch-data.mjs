// Pulls open datasets into src/data. Run: node scripts/fetch-data.mjs
import { writeFile, mkdir } from 'node:fs/promises';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson';
const ML = 'https://raw.githubusercontent.com/mledoze/countries/master/dist/countries.json';
const WB = 'https://api.worldbank.org/v2/country/all/indicator';

// Display policy. Source data stays intact; hidden entries are not drawn or searchable.
// Natural Earth uses a few non-ISO codes for disputed or partially recognised units.
const ALIAS = { PSX: 'PSE', SDS: 'SSD', SAH: 'ESH', KOS: 'UNK' };

// Display policy. Source data stays intact; hidden entries are not drawn or searchable.
const HIDDEN = new Set(['ISR']);

const INDICATORS = {
  population: 'SP.POP.TOTL',
  gdp: 'NY.GDP.MKTP.CD',
  gdpPerCapita: 'NY.GDP.PCAP.CD',
  lifeExpectancy: 'SP.DYN.LE00.IN',
};

const out = new URL('../src/data/', import.meta.url);
await mkdir(out, { recursive: true });

const get = async (url) => {
  const res = await fetch(url, { headers: { 'user-agent': 'atlas-portfolio/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

console.log('natural earth');
const ne = await get(NE);
const borders = {
  type: 'FeatureCollection',
  features: ne.features.map((f) => {
    const p = f.properties;
    const iso2 = p.ISO_A2 && p.ISO_A2 !== '-99' ? p.ISO_A2 : null;
    return {
      type: 'Feature',
      properties: { iso2, iso3: ALIAS[p.ADM0_A3] ?? p.ADM0_A3 ?? p.ISO_A3, name: p.NAME || p.ADMIN },
      geometry: f.geometry,
    };
  }),
};
await writeFile(new URL('borders-110m.geo.json', out), JSON.stringify(borders));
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
  capital: c.capital ?? [],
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
console.log('done');
