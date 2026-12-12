export type Obs = { value: number; year: number };

export type Country = {
  iso2: string;
  iso3: string;
  numeric: string;
  name: string;
  official: string;
  native: string | null;
  capital: string[];
  region: string | null;
  subregion: string | null;
  area: number | null;
  currencies: { code: string; name: string; symbol: string | null }[];
  languages: string[];
  latlng: [number, number] | null;
  borders: string[];
  flag: string;
  unMember: boolean;
  display: boolean;
};

export type BorderFeature = {
  type: 'Feature';
  properties: { iso2: string | null; iso3: string | null; name: string };
  geometry: { type: string; coordinates: unknown };
};

export type WB = Partial<Record<'population' | 'gdp' | 'gdpPerCapita' | 'lifeExpectancy', Obs>>;

export type Layer = 'none' | 'population' | 'gdpPerCapita' | 'area';

export type Theme = 'sea' | 'light';

export type Lang = 'en' | 'fr';

export type Settings = {
  theme: Theme;
  names: 'en' | 'native';
  labels: 'off' | 'hover';
  layer: Layer;
  motion: boolean;
  lang: Lang;
};

export type Polity = {
  name: string;
  capital: string;
  summary: string;
  center: [number, number];
  radiusKm: number;
  color: string;
};

export type Snapshot = {
  year: number;
  label: string;
  polities: Polity[];
};
