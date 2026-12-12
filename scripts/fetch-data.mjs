// Pulls open datasets into src/data and public. Run: node scripts/fetch-data.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { geoArea } from 'd3-geo';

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

// Three decimals is ~110 m; ring simplification is what actually shrinks the files.
const DIGITS = 3;
const BORDER_TOLERANCE = 0.02; // ~2 km, smooth at the closest zoom this interface uses
const HISTORY_TOLERANCE = 0.05; // ~5 km, the source is schematic anyway

const out = new URL('../src/data/', import.meta.url);
const pub = new URL('../public/', import.meta.url);
await mkdir(new URL('generated/', out), { recursive: true });
await mkdir(new URL('history/', pub), { recursive: true });

const get = async (url) => {
  const res = await fetch(url, { headers: { 'user-agent': 'wrld-map/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

/* ---------- geometry slimming ---------- */

// Ramer-Douglas-Peucker on a small ring. Closed rings are split at the midpoint,
// because a closed ring has identical end points and no useful baseline.
const rdp = (points, tolerance) => {
  if (points.length < 3) return points;
  let max = 0;
  let index = 0;
  const [x1, y1] = points[0];
  const [x2, y2] = points[points.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const distance = Math.abs(dy * x - dx * y + x2 * y1 - y2 * x1) / length;
    if (distance > max) {
      max = distance;
      index = i;
    }
  }
  if (max <= tolerance) return [points[0], points[points.length - 1]];
  const left = rdp(points.slice(0, index + 1), tolerance);
  const right = rdp(points.slice(index), tolerance);
  return left.slice(0, -1).concat(right);
};

const ringSpan = (ring) => {
  let minX = 180;
  let maxX = -180;
  let minY = 90;
  let maxY = -90;
  for (const [x, y] of ring) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return Math.hypot(maxX - minX, maxY - minY);
};

const simplifyRing = (ring, tolerance) => {
  if (ring.length < 5) return ring;
  // Microstates and islets are the point of the map: keep their survey outline.
  if (ringSpan(ring) < 0.25) return ring;
  const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const points = closed ? ring.slice(0, -1) : ring;
  if (points.length < 4) return ring;
  const middle = Math.floor(points.length / 2);
  const head = rdp(points.slice(0, middle + 1), tolerance);
  const tail = rdp(points.slice(middle).concat([points[0]]), tolerance);
  let result = head.slice(0, -1).concat(tail);
  const first = result[0];
  const last = result[result.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) result = result.concat([first]);
  return result;
};

// Quantize and drop repeated points; a ring needs four points to be a polygon.
const cleanRing = (ring) => {
  const scale = 10 ** DIGITS;
  const cleaned = [];
  for (const [x, y] of ring) {
    const point = [Math.round(x * scale) / scale, Math.round(y * scale) / scale];
    const last = cleaned[cleaned.length - 1];
    if (!last || last[0] !== point[0] || last[1] !== point[1]) cleaned.push(point);
  }
  const first = cleaned[0];
  const last = cleaned[cleaned.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) cleaned.push([first[0], first[1]]);
  return cleaned;
};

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

// d3-geo reads a ring wound the wrong way as the rest of the sphere.
const enclosesMap = (ring) => geoArea({ type: 'Polygon', coordinates: [ring] }) > 2 * Math.PI;

const orientGeometry = (geometry) => {
  // d3-geo reads spherical polygons: exterior rings clockwise, holes counterclockwise,
  // or the path paints the whole map minus the region.
  if (geometry.type === 'Polygon') {
    return { ...geometry, coordinates: geometry.coordinates.map((ring, i) => orientRing(ring, i === 0)) };
  }
  if (geometry.type === 'MultiPolygon') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map((polygon) => polygon.map((ring, i) => orientRing(ring, i === 0))),
    };
  }
  return geometry;
};

// Three.js is gone; this normalisation is what makes d3-geo fill the right side.
const simplifyGeometry = (geometry, tolerance) => {
  const oriented = orientGeometry(geometry);
  const polygons = oriented.type === 'MultiPolygon' ? oriented.coordinates : [oriented.coordinates];
  const simplified = polygons
    .map((polygon) =>
      polygon
        .map((ring, i) => {
          const slim = cleanRing(simplifyRing(ring, tolerance));
          if (i > 0) return slim;
          // RDP can flatten a thin sliver to a line. d3-geo then reads it as the
          // complement and floods the map, so fall back to the survey ring or drop it.
          if (!enclosesMap(slim)) return slim;
          const tidy = cleanRing(ring);
          return !enclosesMap(tidy) ? tidy : [];
        })
        .filter((ring) => ring.length >= 4),
    )
    .filter((polygon) => polygon.length > 0 && polygon[0].length >= 4);
  return oriented.type === 'MultiPolygon'
    ? { type: 'MultiPolygon', coordinates: simplified }
    : { type: 'Polygon', coordinates: simplified[0] ?? [] };
};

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

/* ---------- borders ---------- */

console.log('natural earth 50m');
const ne = await get(NE);
const borders = {
  type: 'FeatureCollection',
  features: ne.features
    .map((f) => {
      const p = f.properties;
      return {
        type: 'Feature',
        properties: { iso3: ALIAS[p.ADM0_A3] ?? p.ADM0_A3 ?? p.ISO_A3, name: p.NAME || p.ADMIN },
        geometry: simplifyGeometry(f.geometry, BORDER_TOLERANCE),
      };
    })
    .filter((f) => f.geometry.coordinates.length > 0),
};
await writeFile(new URL('borders.json', pub), JSON.stringify(borders));
console.log(`  ${borders.features.length} features`);

/* ---------- countries ---------- */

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

// Self-check: every border feature should join a country record, or the map draws a stray shape.
const known = new Set(countries.map((c) => c.iso3));
const orphans = [...new Set(borders.features.map((f) => f.properties.iso3).filter((i) => !known.has(i)))];
if (orphans.length) console.warn(`  borders without a country record: ${orphans.join(', ')}`);

/* ---------- world bank ---------- */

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

/* ---------- historical borders ---------- */

// Historical borders: aourednik/historical-basemaps, GPL-3.0. See LICENSE-history.txt.
console.log('historical borders');
for (const year of HISTORY_YEARS) {
  const json = await get(`${HIST}${year}.geojson`);
  // Rings that wrap the whole globe are triangulated as their complement and flood the map.
  const usable = json.features.filter((f) => lngSpan(f.geometry) <= 350);
  const features = usable
    .map((f) => ({
      type: 'Feature',
      properties: {
        name: (f.properties.NAME ?? '').trim(),
        subject: (f.properties.SUBJECTO ?? '').trim() || null,
      },
      geometry: simplifyGeometry(f.geometry, HISTORY_TOLERANCE),
    }))
    .filter((f) => f.geometry.coordinates.length > 0);
  await writeFile(new URL(`history/${year}.json`, pub), JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(
    `  ${year}: ${features.length} features, ${new Set(features.map((f) => f.properties.name).filter(Boolean)).size} named, ${json.features.length - usable.length} wrapped dropped`,
  );
}

console.log('done');
