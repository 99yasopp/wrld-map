import type { HistoryFeature, HistoryYear } from '../types';

export const HISTORY_YEARS: HistoryYear[] = [
  { year: 1000, label: 'The world around the year 1000' },
  { year: 1500, label: 'The world on the eve of the Atlantic empires' },
  { year: 1815, label: 'The world after Vienna' },
  { year: 1914, label: 'The world before the Great War' },
];

// Geometry lives in public/history and is fetched on demand, never bundled.
export async function loadHistory(year: number): Promise<HistoryFeature[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}history/${year}.json`, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`${res.status} history ${year}`);
  const json = (await res.json()) as { features: HistoryFeature[] };
  return json.features;
}

export type PolityEntry = { name: string; subject: string | null };

// Named polities of a year, unique and alphabetical. Unlabelled shapes are drawn but not listed.
export function polityIndex(features: HistoryFeature[]): PolityEntry[] {
  const map = new Map<string, PolityEntry>();
  for (const f of features) {
    const name = f.properties.name;
    if (!name || map.has(name)) continue;
    const subject =
      f.properties.subject && f.properties.subject.toLowerCase() !== name.toLowerCase()
        ? f.properties.subject
        : null;
    map.set(name, { name, subject });
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
