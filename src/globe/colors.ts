import type { Theme } from '../types';

export type Palette = {
  sea: string;
  sand: string;
  sandHi: string;
  accent: string;
  landEmpty: string;
  stroke: string;
  atmosphere: string;
  scaleLow: string;
  scaleHigh: string;
};

export function palette(theme: Theme): Palette {
  return theme === 'light'
    ? {
        sea: '#dfe6e2',
        sand: '#bcb39a',
        sandHi: '#d6ccb2',
        accent: '#a8482c',
        landEmpty: '#d5d0c1',
        stroke: '#8b928a',
        atmosphere: '#dfe6e2',
        scaleLow: '#e4ddc9',
        scaleHigh: '#8f3d24',
      }
    : {
        sea: '#0e2029',
        sand: '#c9bd9f',
        sandHi: '#e3d6b6',
        accent: '#cf5a38',
        landEmpty: '#6f776f',
        stroke: '#54707a',
        atmosphere: '#3e6b78',
        scaleLow: '#6d6a58',
        scaleHigh: '#e07a4e',
      };
}

// Historical polities need stable, distinguishable fills that read on both themes.
const HISTORY_COLORS: Record<Theme, string[]> = {
  sea: ['#c1865a', '#7fa8a0', '#b7a06d', '#9384b5', '#c07a74', '#7d9c78', '#b38a5e', '#8098b8', '#ab84a0', '#9aa66a'],
  light: ['#a46b3f', '#5d837b', '#917a48', '#6f6190', '#9a5551', '#5b7857', '#8d6a40', '#5f7694', '#855f7a', '#74803f'],
};

export function polityColor(name: string, theme: Theme): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const list = HISTORY_COLORS[theme];
  return list[hash % list.length];
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function scaleColor(value: number, min: number, max: number, low: string, high: string): string {
  const t = max === min ? 0.5 : (value - min) / (max - min);
  // log-ish spread so small countries are not all one shade
  const k = Math.pow(Math.max(0, Math.min(1, t)), 0.45);
  const a = hexToRgb(low);
  const b = hexToRgb(high);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
