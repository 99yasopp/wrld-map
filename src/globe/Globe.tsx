import { useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import { MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { BorderFeature, Country, HistoryFeature, HistoryYear, Settings } from '../types';
import { byIso3, displayName, wb } from '../lib/data';
import { featureCenter } from '../lib/history';
import { compact } from '../lib/format';
import { strings } from '../lib/i18n';
import { palette, polityColor, scaleColor } from './colors';

type CountryPoly = { kind: 'country'; feature: BorderFeature };
type HistoryPoly = { kind: 'history'; feature: HistoryFeature; slot: number };
type Poly = CountryPoly | HistoryPoly;

type Props = {
  features: BorderFeature[];
  markers: Country[];
  countries: Country[];
  focus: Country | null;
  selectedIso3: string | null;
  historyYear: HistoryYear | null;
  historyFeatures: HistoryFeature[] | null;
  selectedPolity: string | null;
  settings: Settings;
  onSelect: (iso3: string | null) => void;
  onSelectPolity: (name: string | null) => void;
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

// The only country with its own material. Everything else is a flat fill.
function usePalestineMaterial(theme: Settings['theme'], motion: boolean) {
  const material = useMemo(() => new MeshStandardMaterial({}), []);

  useEffect(() => {
    if (theme === 'light') {
      material.color.set('#c07a35');
      material.emissive.set('#5a2b0b');
      material.metalness = 0.45;
      material.roughness = 0.32;
    } else {
      material.color.set('#e8b954');
      material.emissive.set('#8f4d12');
      material.metalness = 0.72;
      material.roughness = 0.26;
    }
  }, [material, theme]);

  useEffect(() => {
    const base = theme === 'light' ? 0.22 : 0.5;
    if (!motion) {
      material.emissiveIntensity = base;
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      material.emissiveIntensity = base + Math.sin((now - start) / 640) * 0.22;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [material, motion, theme]);

  return material;
}

export default function WorldGlobe({
  features,
  markers,
  countries,
  focus,
  selectedIso3,
  historyYear,
  historyFeatures,
  selectedPolity,
  settings,
  onSelect,
  onSelectPolity,
}: Props) {
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const { ref, w, h } = useContainerSize();
  const [hovered, setHovered] = useState<string | null>(null);
  const globeMaterial = useMemo(() => new MeshBasicMaterial({ color: '#0e2029' }), []);
  const palestineMaterial = usePalestineMaterial(settings.theme, settings.motion);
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
    const base: Poly[] = features.map((feature): Poly => ({ kind: 'country', feature }));
    if (historyYear && historyFeatures) {
      return [
        ...base,
        ...historyFeatures.map((feature, i): Poly => ({ kind: 'history', feature, slot: i % 6 })),
      ];
    }
    return base;
  }, [features, historyYear, historyFeatures]);

  useEffect(() => {
    globeRef.current?.pointOfView({ lat: 18, lng: 12, altitude: 1.8 }, 0);
  }, []);

  useEffect(() => {
    if (!focus || historyYear) return;
    const area = focus.area ?? Infinity;
    const altitude = area < 10_000 ? 0.55 : area < 100_000 ? 1.0 : 1.6;
    globeRef.current?.pointOfView(
      { lat: focus.latlng?.[0] ?? 0, lng: focus.latlng?.[1] ?? 0, altitude },
      settings.motion ? 900 : 0,
    );
  }, [focus, historyYear, settings.motion]);

  useEffect(() => {
    if (!selectedPolity || !historyFeatures) return;
    const feature = historyFeatures.find((f) => f.properties.name === selectedPolity);
    if (!feature) return;
    const [lat, lng] = featureCenter(feature);
    globeRef.current?.pointOfView({ lat, lng, altitude: 1.15 }, settings.motion ? 800 : 0);
  }, [selectedPolity, historyFeatures, settings.motion]);

  useEffect(() => {
    globeMaterial.color.set(colors.sea);
  }, [globeMaterial, colors.sea]);

  const isoOf = (p: Poly) => (p.kind === 'country' ? p.feature.properties.iso3 : null);

  const capColor = (o: object) => {
    const p = o as Poly;
    if (p.kind === 'history') {
      const name = p.feature.properties.name;
      if (name && name === selectedPolity) return colors.accent;
      if (name && name === hovered) return colors.sandHi;
      if (!name) return colors.landEmpty;
      return polityColor(name, settings.theme);
    }
    const iso = isoOf(p);
    if (historyYear) return colors.landEmpty;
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
    if (p.kind === 'history') {
      const name = p.feature.properties.name;
      if (name && name === selectedPolity) return 0.02;
      if (name && name === hovered) return 0.012;
      return 0.004 + p.slot * 0.0008;
    }
    const iso = isoOf(p);
    if (historyYear) return 0.002;
    const id = iso ?? p.feature.properties.name;
    if (iso === 'PSE') return id === selectedIso3 ? 0.05 : 0.014;
    if (id === selectedIso3) return 0.04;
    if (id === hovered) return 0.02;
    return 0.006;
  };

  const label = (o: object) => {
    if (settings.labels === 'off') return '';
    const p = o as Poly;
    if (p.kind === 'history') {
      const name = p.feature.properties.name;
      if (!name) return '';
      const subject = p.feature.properties.subject;
      return `<div class="globe-tip"><strong>${name}</strong>${subject ? `<span>${subject}</span>` : ''}</div>`;
    }
    if (historyYear) return '';
    const iso = isoOf(p);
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
    if (p.kind === 'history') {
      onSelectPolity(p.feature.properties.name || null);
      return;
    }
    if (historyYear) return;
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
        globeMaterial={globeMaterial}
        showAtmosphere
        atmosphereColor={colors.atmosphere}
        atmosphereAltitude={0.12}
        showGraticules
        polygonsData={data}
        polygonGeoJsonGeometry={(o) => (o as Poly).feature.geometry as never}
        polygonCapColor={capColor}
        polygonCapMaterial={(o) => {
          const p = o as Poly;
          const isPalestine = p.kind === 'country' && p.feature.properties.iso3 === 'PSE' && !historyYear;
          // three-globe falls back to the flat cap colour when the accessor returns nothing.
          return (isPalestine ? palestineMaterial : undefined) as unknown as MeshStandardMaterial;
        }}
        polygonSideColor={(o) => {
          const p = o as Poly;
          return p.kind === 'country' && p.feature.properties.iso3 === 'PSE' ? 'rgba(120,70,20,0.45)' : 'rgba(0,0,0,0.12)';
        }}
        polygonStrokeColor={(o) => {
          const p = o as Poly;
          if (p.kind === 'country' && p.feature.properties.iso3 === 'PSE') {
            return settings.theme === 'light' ? '#7a3f1f' : '#ffe2a1';
          }
          return colors.stroke;
        }}
        polygonAltitude={altitude}
        polygonLabel={label}
        onPolygonClick={onClick}
        onPolygonHover={(o) => {
          const p = o as Poly | null;
          if (!p) return setHovered(null);
          if (p.kind === 'history') return setHovered(p.feature.properties.name || null);
          if (historyYear) return setHovered(null);
          setHovered(p.feature.properties.iso3 ?? p.feature.properties.name);
        }}
        polygonsTransitionDuration={settings.motion ? 300 : 0}
        pointsData={historyYear ? [] : markers}
        pointLat={(o) => (o as Country).latlng?.[0] ?? 0}
        pointLng={(o) => (o as Country).latlng?.[1] ?? 0}
        pointColor={() => (settings.theme === 'light' ? '#a8482c' : '#e8b954')}
        pointAltitude={0.004}
        pointRadius={0.32}
        pointLabel={(o) => {
          if (settings.labels === 'off') return '';
          const c = o as Country;
          return `<div class="globe-tip"><strong>${displayName(c, settings.names)}</strong><em>${c.region ?? ''}</em></div>`;
        }}
        onPointClick={(o) => onSelect((o as Country).iso3)}
        pointsTransitionDuration={0}
        ringsData={!historyYear && settings.motion ? [{ lat: 31.7767, lng: 35.2345 }] : []}
        ringColor={() => (t: number) => `rgba(232,185,84,${(1 - t) * 0.45})`}
        ringMaxRadius={2.4}
        ringPropagationSpeed={1.1}
        ringRepeatPeriod={1500}
        ringAltitude={0.02}
      />
    </div>
  );
}
