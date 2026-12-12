import type { Lang, Layer, Settings, Theme } from '../types';

export type UrlState = { country: string | null; year: number | null; settings: Settings };

export const defaults: Settings = {
  theme: 'sea',
  names: 'en',
  labels: 'hover',
  layer: 'none',
  motion: true,
  daylight: false,
  lang: 'en',
};

const THEMES: Theme[] = ['sea', 'light'];
const LAYERS: Layer[] = ['none', 'population', 'gdpPerCapita', 'area'];

export function parseUrl(search: string): UrlState {
  const p = new URLSearchParams(search);
  const pick = <T extends string>(v: string | null, allowed: readonly T[], fallback: T): T =>
    v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

  const year = Number(p.get('y'));
  return {
    country: p.get('c')?.toUpperCase() || null,
    year: Number.isFinite(year) && year >= 1000 && year <= 2200 ? year : null,
    settings: {
      theme: pick(p.get('t'), THEMES, defaults.theme),
      names: pick(p.get('n'), ['en', 'native'] as const, defaults.names),
      labels: pick(p.get('lb'), ['off', 'hover'] as const, defaults.labels),
      layer: pick(p.get('ly'), LAYERS, defaults.layer),
      motion: p.get('m') !== '0',
      daylight: p.get('d') === '1',
      lang: pick<Lang>(p.get('lg'), ['en', 'fr'] as const, defaults.lang),
    },
  };
}

export function writeUrl(country: string | null, year: number | null, s: Settings) {
  const p = new URLSearchParams();
  if (country) p.set('c', country);
  if (year) p.set('y', String(year));
  if (s.theme !== defaults.theme) p.set('t', s.theme);
  if (s.names !== defaults.names) p.set('n', s.names);
  if (s.labels !== defaults.labels) p.set('lb', s.labels);
  if (s.layer !== defaults.layer) p.set('ly', s.layer);
  if (!s.motion) p.set('m', '0');
  if (s.daylight) p.set('d', '1');
  if (s.lang !== defaults.lang) p.set('lg', s.lang);
  const q = p.toString();
  window.history.replaceState(null, '', q ? `?${q}` : window.location.pathname);
}
