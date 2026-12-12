export const nf = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
export const nf1 = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });

export function compact(n: number | null | undefined): string {
  if (n == null) return '—';
  if (Math.abs(n) >= 1e12) return `${nf1.format(n / 1e12)}T`;
  if (Math.abs(n) >= 1e9) return `${nf1.format(n / 1e9)}B`;
  if (Math.abs(n) >= 1e6) return `${nf1.format(n / 1e6)}M`;
  if (Math.abs(n) >= 1e4) return `${nf1.format(n / 1e3)}k`;
  return nf.format(n);
}

export function full(n: number | null | undefined): string {
  return n == null ? '—' : nf.format(n);
}

export function km2(n: number | null | undefined): string {
  return n == null ? '—' : `${nf.format(n)} km²`;
}

export function coords(latlng: [number, number] | null): string {
  if (!latlng) return '—';
  const [lat, lng] = latlng;
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${nf1.format(Math.abs(lat))}° ${ns}, ${nf1.format(Math.abs(lng))}° ${ew}`;
}
