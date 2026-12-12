import type { HistoryFeature, HistoryYear } from '../types';

export const HISTORY_YEARS: HistoryYear[] = [
  { year: 1000, label: 'The world around the year 1000' },
  { year: 1500, label: 'The world on the eve of the Atlantic empires' },
  { year: 1815, label: 'The world after Vienna' },
  { year: 1914, label: 'The world before the Great War' },
];

const loaders: Record<number, () => Promise<unknown>> = {
  1000: () => import('../data/history/1000.geo.json'),
  1500: () => import('../data/history/1500.geo.json'),
  1815: () => import('../data/history/1815.geo.json'),
  1914: () => import('../data/history/1914.geo.json'),
};

export async function loadHistory(year: number): Promise<HistoryFeature[]> {
  const mod = (await loaders[year]()) as { default: { features: HistoryFeature[] } };
  return mod.default.features;
}

export type PolityEntry = { name: string; subject: string | null };

// Named polities of a year, unique and alphabetical. Unlabelled shapes are drawn but not listed.
export function polityIndex(features: HistoryFeature[]): PolityEntry[] {
  const map = new Map<string, PolityEntry>();
  for (const f of features) {
    const name = f.properties.name;
    if (!name || map.has(name)) continue;
    const subject = f.properties.subject && f.properties.subject.toLowerCase() !== name.toLowerCase()
      ? f.properties.subject
      : null;
    map.set(name, { name, subject });
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Centre of a feature's bounding box, good enough to aim the camera.
export function featureCenter(feature: HistoryFeature): [number, number] {
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  const walk = (coords: unknown) => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [lng, lat] = coords as [number, number];
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
      return;
    }
    for (const c of coords) walk(c);
  };
  walk(feature.geometry.coordinates);
  if (minLat > maxLat) return [0, 0];
  return [(minLat + maxLat) / 2, (minLng + maxLng) / 2];
}
