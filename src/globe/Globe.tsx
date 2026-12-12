import { useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import { MeshBasicMaterial } from 'three';
import type { BorderFeature, Country, Polity, Settings, Snapshot } from '../types';
import { byIso3, displayName, wb } from '../lib/data';
import { compact } from '../lib/format';
import { strings } from '../lib/i18n';
import { palette, scaleColor } from './colors';

type CountryPoly = { kind: 'country'; feature: BorderFeature };
type PolityPoly = { kind: 'polity'; polity: Polity };
type Poly = CountryPoly | PolityPoly;

type Props = {
  features: BorderFeature[];
  countries: Country[];
  focus: Country | null;
  selectedIso3: string | null;
  snapshot: Snapshot | null;
  settings: Settings;
  onSelect: (iso3: string | null) => void;
};

function useContainerSize() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: Math.max(320, width), h: Math.max(320, height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

function circle(center: [number, number], radiusKm: number, steps = 64) {
  const R = 6371;
  const d = radiusKm / R;
  const rad = Math.PI / 180;
  const [lat1, lon1] = [center[0] * rad, center[1] * rad];
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const brng = (i / steps) * Math.PI * 2;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng));
    const lon2 =
      lon1 +
      Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
    ring.push([lon2 / rad, lat2 / rad]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}

export default function WorldGlobe({
  features,
  countries,
  focus,
  selectedIso3,
  snapshot,
  settings,
  onSelect,
}: Props) {
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const { ref, w, h } = useContainerSize();
  const [hovered, setHovered] = useState<string | null>(null);
  const material = useMemo(() => new MeshBasicMaterial({ color: '#0e2029' }), []);
  const t = strings(settings.lang);
  const colors = palette(settings.theme);

  const values = useMemo(() => {
    const v = new Map<string, number>();
    for (const c of countries) {
      const w = wb[c.iso3];
      const n =
        settings.layer === 'population'
          ? (w?.population?.value ?? null)
          : settings.layer === 'gdpPerCapita'
            ? (w?.gdpPerCapita?.value ?? null)
            : settings.layer === 'area'
              ? c.area
              : null;
      if (n != null) v.set(c.iso3, n);
    }
    const list = [...v.values()];
    return { v, min: Math.min(...list), max: Math.max(...list) };
  }, [countries, settings.layer]);

  const data = useMemo<Poly[]>(() => {
    if (snapshot) {
      const base: Poly[] = features.map((feature) => ({ kind: 'country', feature }));
      return [...base, ...snapshot.polities.map((polity): Poly => ({ kind: 'polity', polity }))];
    }
    return features.map((feature) => ({ kind: 'country', feature }));
  }, [features, snapshot]);

  useEffect(() => {
    globeRef.current?.pointOfView({ lat: 18, lng: 12, altitude: 1.8 }, 0);
  }, []);

  useEffect(() => {
    if (!focus || snapshot) return;
    globeRef.current?.pointOfView(
      { lat: focus.latlng?.[0] ?? 0, lng: focus.latlng?.[1] ?? 0, altitude: 1.6 },
      settings.motion ? 900 : 0,
    );
  }, [focus, snapshot, settings.motion]);

  useEffect(() => {
    material.color.set(colors.sea);
  }, [material, colors.sea]);

  const capColor = (o: object) => {
    const p = o as Poly;
    if (p.kind === 'polity') {
      return hovered === p.polity.name ? palette(settings.theme).sandHi : `${p.polity.color}a8`;
    }
    const iso = p.feature.properties.iso3;
    if (snapshot) return colors.landEmpty;
    const id = iso ?? p.feature.properties.name;
    if (id === selectedIso3) return colors.accent;
    if (id === hovered) return colors.sandHi;
    if (settings.layer !== 'none' && iso) {
      const v = values.v.get(iso);
      if (v != null) return scaleColor(v, values.min, values.max, colors.scaleLow, colors.scaleHigh);
    }
    return colors.sand;
  };

  const altitude = (o: object) => {
    const p = o as Poly;
    if (p.kind === 'polity') return hovered === p.polity.name ? 0.03 : 0.012;
    if (snapshot) return 0.004;
    const iso = p.feature.properties.iso3;
    const id = iso ?? p.feature.properties.name;
    if (id === selectedIso3) return 0.04;
    if (id === hovered) return 0.02;
    return 0.006;
  };

  const label = (o: object) => {
    if (settings.labels === 'off') return '';
    const p = o as Poly;
    if (p.kind === 'polity') {
      return `<div class="globe-tip"><strong>${p.polity.name}</strong><span>${p.polity.capital}</span><em>${p.polity.summary}</em></div>`;
    }
    if (snapshot) return '';
    const iso = p.feature.properties.iso3;
    const c = iso ? byIso3.get(iso) : null;
    if (!c) return `<div class="globe-tip"><strong>${p.feature.properties.name}</strong></div>`;
    const w = wb[c.iso3];
    const extra =
      settings.layer === 'gdpPerCapita' && w?.gdpPerCapita
        ? `<span>${t.layerGdp}: $${compact(w.gdpPerCapita.value)}</span>`
        : settings.layer === 'population' && w?.population
          ? `<span>${t.population}: ${compact(w.population.value)}</span>`
          : '';
    return `<div class="globe-tip"><strong>${displayName(c, settings.names)}</strong>${extra}<em>${c.region ?? ''}</em></div>`;
  };

  const onClick = (o: object) => {
    const p = o as Poly;
    if (p.kind === 'polity' || snapshot) return;
    onSelect(p.feature.properties.iso3 ?? null);
  };

  return (
    <div ref={ref} className="globe-host" aria-label="Interactive globe">
      <Globe
        ref={globeRef}
        width={w}
        height={h}
        backgroundColor={colors.sea}
        globeImageUrl={undefined}
        globeMaterial={material}
        showAtmosphere
        atmosphereColor={colors.atmosphere}
        atmosphereAltitude={0.12}
        showGraticules
        polygonsData={data}
        polygonGeoJsonGeometry={(o) =>
          (o as Poly).kind === 'country'
            ? ((o as CountryPoly).feature.geometry as never)
            : (circle((o as PolityPoly).polity.center, (o as PolityPoly).polity.radiusKm) as never)
        }
        polygonCapColor={capColor}
        polygonSideColor={() => 'rgba(0,0,0,0.12)'}
        polygonStrokeColor={() => colors.stroke}
        polygonAltitude={altitude}
        polygonLabel={label}
        onPolygonClick={onClick}
        onPolygonHover={(o) => {
          const p = o as Poly | null;
          if (snapshot && p?.kind === 'country') return setHovered(null);
          setHovered(!p ? null : p.kind === 'polity' ? p.polity.name : (p.feature.properties.iso3 ?? p.feature.properties.name));
        }}
        polygonsTransitionDuration={settings.motion ? 300 : 0}
      />
    </div>
  );
}
