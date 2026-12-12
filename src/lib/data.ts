import countries from '../data/countries.json';
import worldbank from '../data/generated/worldbank.json';
import type { BorderFeature, Country, WB } from '../types';

export const allCountries = countries as Country[];
export const byIso3 = new Map(allCountries.map((c) => [c.iso3, c]));
export const visibleCountries = allCountries.filter((c) => c.display);
export const wb = worldbank as Record<string, WB>;

// A border feature is drawn only when its country is not hidden.
export function visibleBorders(features: BorderFeature[]): BorderFeature[] {
  return features.filter((f) => {
    const c = f.properties.iso3 ? byIso3.get(f.properties.iso3) : null;
    return !c || c.display;
  });
}

// Small states and units merged into their parent on the border set get a dot, so they stay findable.
export function markerCountries(features: BorderFeature[]): Country[] {
  const polygonIsos = new Set(features.map((f) => f.properties.iso3).filter(Boolean));
  return visibleCountries.filter(
    (c) => c.latlng && (!polygonIsos.has(c.iso3) || (c.area ?? Infinity) < 1000),
  );
}

export function findCountry(iso3: string | null | undefined): Country | null {
  const c = iso3 ? (byIso3.get(iso3) ?? null) : null;
  return c?.display ? c : null;
}

export function displayName(c: Country, names: 'en' | 'native'): string {
  return names === 'native' && c.native ? c.native : c.name;
}
