import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  geoBounds,
  geoCircle,
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoNaturalEarth1,
  geoPath,
  type GeoPermissibleObjects,
  type GeoProjection,
} from 'd3-geo';
import type { BorderFeature, Country, HistoryFeature, HistoryYear, Settings } from '../types';
import { byIso3, displayName, wb } from '../lib/data';
import { coords as formatCoords } from '../lib/format';
import { strings } from '../lib/i18n';
import { polityColor, scaleColor, scaleEnds } from './colors';

const VIEW_W = 1000;
const VIEW_H = 520;
const MIN_W = 8;
const WORLD = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
const EARTH_KM = 6371;

type GeoPoint = [number, number];

// Where the sun is overhead right now. Declination is a close approximation (±1°);
// the shadow only needs to look right, not to serve as an ephemeris.
const subsolar = (date: Date): { lat: number; lng: number } => {
  const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000;
  const lat = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365.24);
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  return { lat, lng: -15 * (hours - 12) };
};

type View = { x: number; y: number; w: number; h: number };
type Shape = { key: string; iso3: string | null; name: string; d: string };
type MarkerPoint = { c: Country; x: number; y: number };
type SvgPointer = React.PointerEvent<SVGElement>;

const clampView = (v: { x: number; y: number; w: number }): View => {
  const w = Math.min(VIEW_W, Math.max(MIN_W, v.w));
  const h = (w * VIEW_H) / VIEW_W;
  return {
    x: Math.min(VIEW_W - w, Math.max(0, v.x)),
    y: Math.min(VIEW_H - h, Math.max(0, v.y)),
    w,
    h,
  };
};

// Screen pixel -> viewBox unit, accounting for the letterboxing of meet scaling.
const viewPoint = (clientX: number, clientY: number, rect: DOMRect, v: View) => {
  const scale = Math.min(rect.width / v.w, rect.height / v.h);
  const offsetX = (rect.width - v.w * scale) / 2;
  const offsetY = (rect.height - v.h * scale) / 2;
  return { x: v.x + (clientX - rect.left - offsetX) / scale, y: v.y + (clientY - rect.top - offsetY) / scale };
};

// Place a projected point at a fraction of the container, so the panel or the
// phone's bottom sheet never sits on top of the selected country.
const centerViewOn = (
  cx: number,
  cy: number,
  w: number,
  width: number,
  height: number,
  xFraction: number,
  yFraction: number,
): View => {
  const h = (w * VIEW_H) / VIEW_W;
  const scale = Math.min(width / w, height / h);
  const offsetX = (width - w * scale) / 2;
  const offsetY = (height - h * scale) / 2;
  return clampView({
    x: cx - (xFraction * width - offsetX) / scale,
    y: cy - (yFraction * height - offsetY) / scale,
    w,
  });
};

const countryTarget = (
  c: Country,
  projection: GeoProjection,
  width: number,
  height: number,
  xFraction: number,
  yFraction: number,
): View => {
  const point = c.latlng ? projection([c.latlng[1], c.latlng[0]]) : null;
  const center = point ?? [VIEW_W / 2, VIEW_H / 2];
  const area = Math.max(c.area ?? 1e7, 1);
  const lat = c.latlng?.[0] ?? 0;
  const spanKm = 4.8 * Math.sqrt(area / Math.PI);
  const spanDeg = Math.max(spanKm / (111 * Math.max(0.3, Math.cos((lat * Math.PI) / 180))), spanKm / 111);
  // Never fill the stage with one country: small states need their neighbours for context.
  const w = Math.min(VIEW_W, Math.max(MIN_W, spanDeg * 1.8, 45));
  return centerViewOn(center[0], center[1], w, width, height, xFraction, yFraction);
};

const featureTarget = (
  feature: HistoryFeature,
  projection: GeoProjection,
  width: number,
  height: number,
  xFraction: number,
  yFraction: number,
): View => {
  const [[west, south], [east, north]] = geoBounds(feature as unknown as GeoPermissibleObjects);
  if (!Number.isFinite(west) || east - west > 200) return WORLD;
  const a = projection([west, north]);
  const b = projection([east, south]);
  if (!a || !b) return WORLD;
  const spanW = Math.abs(b[0] - a[0]);
  const spanH = Math.abs(b[1] - a[1]);
  const w = Math.min(VIEW_W, Math.max(MIN_W, Math.max(spanW, (spanH * VIEW_W) / VIEW_H) * 1.35));
  return centerViewOn((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, w, width, height, xFraction, yFraction);
};

/* ---------- layers ---------- */

type CountryLayerProps = {
  shapes: Shape[];
  selected: string | null;
  hovered: string | null;
  layer: Settings['layer'];
  values: { map: Map<string, number>; min: number; max: number };
  low: string;
  high: string;
  dim: boolean;
  interactive: boolean;
  onPick: (iso3: string | null) => void;
  onEnter: (e: SvgPointer, id: string) => void;
  onLeave: () => void;
};

const CountryLayer = memo(function CountryLayer({
  shapes,
  selected,
  hovered,
  layer,
  values,
  low,
  high,
  dim,
  interactive,
  onPick,
  onEnter,
  onLeave,
}: CountryLayerProps) {
  return (
    <g className={dim ? 'dim' : undefined}>
      {shapes.map((s) => {
        const isPalestine = s.iso3 === 'PSE';
        let fill = 'var(--sand)';
        if (dim) fill = 'var(--land-empty)';
        else if (isPalestine) fill = 'url(#pse-gold)';
        else if (s.iso3 && s.iso3 === selected) fill = 'var(--accent)';
        else if (s.iso3 && s.iso3 === hovered) fill = 'var(--sand-hi)';
        else if (s.iso3 && layer !== 'none') {
          const value = values.map.get(s.iso3);
          if (value != null) fill = scaleColor(value, values.min, values.max, low, high);
        }
        return (
          <path
            key={s.key}
            d={s.d}
            className={`land${isPalestine ? ' pse' : ''}${s.iso3 && s.iso3 === selected ? ' sel' : ''}`}
            style={{ fill }}
            fillRule="evenodd"
            onClick={interactive ? () => onPick(s.iso3) : undefined}
            onPointerEnter={interactive ? (e) => onEnter(e, s.iso3 ?? s.name) : undefined}
            onPointerLeave={interactive ? onLeave : undefined}
          />
        );
      })}
    </g>
  );
});

type HistoryLayerProps = {
  shapes: Shape[];
  selected: string | null;
  hovered: string | null;
  theme: Settings['theme'];
  onPick: (name: string | null) => void;
  onEnter: (e: SvgPointer, id: string) => void;
  onLeave: () => void;
};

const HistoryLayer = memo(function HistoryLayer({
  shapes,
  selected,
  hovered,
  theme,
  onPick,
  onEnter,
  onLeave,
}: HistoryLayerProps) {
  return (
    <g>
      {shapes.map((s) => {
        let fill = s.name ? polityColor(s.name, theme) : 'var(--land-empty)';
        if (s.name && s.name === selected) fill = 'var(--accent)';
        else if (s.name && s.name === hovered) fill = 'var(--sand-hi)';
        return (
          <path
            key={s.key}
            d={s.d}
            className="hist-shape"
            style={{ fill }}
            fillRule="evenodd"
            onClick={() => onPick(s.name || null)}
            onPointerEnter={(e) => s.name && onEnter(e, s.name)}
            onPointerLeave={onLeave}
          />
        );
      })}
    </g>
  );
});

type MarkersLayerProps = {
  points: MarkerPoint[];
  viewW: number;
  selected: string | null;
  hovered: string | null;
  onPick: (iso3: string | null) => void;
  onEnter: (e: SvgPointer, id: string) => void;
  onLeave: () => void;
};

const MarkersLayer = memo(function MarkersLayer({
  points,
  viewW,
  selected,
  hovered,
  onPick,
  onEnter,
  onLeave,
}: MarkersLayerProps) {
  const scale = viewW / VIEW_W;
  const radius = 2.8 * scale;
  const hit = Math.max(radius * 2, 10 * scale);
  return (
    <g>
      {points.map(({ c, x, y }) => (
        <g key={c.iso3}>
          {c.iso3 === selected && (
            <circle cx={x} cy={y} r={radius * 2.4} className="marker-halo" pointerEvents="none" />
          )}
          <circle
            cx={x}
            cy={y}
            r={radius}
            className="marker"
            style={{ fill: c.iso3 === selected ? 'var(--accent)' : c.iso3 === hovered ? 'var(--sand-hi)' : 'var(--marker)' }}
            pointerEvents="none"
          />
          <circle
            cx={x}
            cy={y}
            r={hit}
            fill="transparent"
            pointerEvents="all"
            onClick={() => onPick(c.iso3)}
            onPointerEnter={(e) => onEnter(e, c.iso3)}
            onPointerLeave={onLeave}
          />
        </g>
      ))}
    </g>
  );
});

/* ---------- map ---------- */

type Props = {
  features: BorderFeature[] | null;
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

export default function WorldMap({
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
  const hostRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const coordRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(WORLD);
  const viewRef = useRef(view);
  const [hovered, setHovered] = useState<string | null>(null);
  const [size, setSize] = useState({ w: VIEW_W, h: VIEW_H });
  const [measuring, setMeasuring] = useState(false);
  const measuringRef = useRef(false);
  const [measure, setMeasure] = useState<{ a: GeoPoint; b: GeoPoint | null } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const rafId = useRef(0);
  const t = strings(settings.lang);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const projection = useMemo(
    () =>
      geoNaturalEarth1().fitExtent(
        [
          [8, 8],
          [VIEW_W - 8, VIEW_H - 8],
        ],
        { type: 'Sphere' } as unknown as GeoPermissibleObjects,
      ),
    [],
  );
  const path = useMemo(() => geoPath(projection), [projection]);
  const graticule = useMemo(() => path(geoGraticule10() as unknown as GeoPermissibleObjects) ?? '', [path]);
  const ends = useMemo(() => scaleEnds(settings.theme), [settings.theme]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const track = () => setSize({ w: host.clientWidth, h: host.clientHeight });
    track();
    const observer = new ResizeObserver(track);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!settings.daylight) return;
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, [settings.daylight]);

  const night = useMemo(() => {
    if (!settings.daylight || historyYear) return null;
    const { lat, lng } = subsolar(now);
    const anti = ((lng + 540) % 360) - 180;
    return path(geoCircle().center([anti, -lat]).radius(90)() as unknown as GeoPermissibleObjects) ?? '';
  }, [settings.daylight, historyYear, now, path]);

  const measurement = useMemo(() => {
    if (!measure) return null;
    const aPx = projection(measure.a);
    if (!aPx) return null;
    if (!measure.b) return { aPx, bPx: null, d: null, label: null, cx: aPx[0], cy: aPx[1] };
    const bPx = projection(measure.b);
    const interpolate = geoInterpolate(measure.a, measure.b);
    const line = { type: 'LineString' as const, coordinates: Array.from({ length: 65 }, (_, i) => interpolate(i / 64)) };
    const mid = projection(interpolate(0.5));
    const km = geoDistance(measure.a, measure.b) * EARTH_KM;
    const formatNumber = new Intl.NumberFormat(settings.lang === 'fr' ? 'fr' : 'en', { maximumFractionDigits: 0 });
    return {
      aPx,
      bPx,
      d: path(line as unknown as GeoPermissibleObjects) ?? '',
      label: `${formatNumber.format(km)} km`,
      cx: mid?.[0] ?? aPx[0],
      cy: mid?.[1] ?? aPx[1],
    };
  }, [measure, projection, path, settings.lang]);

  const scaleBar = useMemo(() => {
    if (!projection.invert) return null;
    const scale = Math.min(size.w / view.w, size.h / view.h);
    if (!scale || !Number.isFinite(scale)) return null;
    const px = 88;
    const a = projection.invert([view.x + view.w / 2, view.y + view.h / 2]);
    const b = projection.invert([view.x + view.w / 2 + px / scale, view.y + view.h / 2]);
    if (!a || !b) return null;
    const perPx = (geoDistance(a, b) * EARTH_KM) / px;
    if (!Number.isFinite(perPx) || perPx <= 0) return null;
    let pick = 1;
    for (const n of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
      if (n / perPx <= 90) pick = n;
    }
    const formatNumber = new Intl.NumberFormat(settings.lang === 'fr' ? 'fr' : 'en', { maximumFractionDigits: 0 });
    return { width: pick / perPx, label: `${formatNumber.format(pick)} km` };
  }, [size, view, projection, settings.lang]);

  const measureLabel = useMemo(() => {
    if (!measurement?.label) return null;
    const scale = Math.min(size.w / view.w, size.h / view.h);
    const offsetX = (size.w - view.w * scale) / 2;
    const offsetY = (size.h - view.h * scale) / 2;
    return { x: offsetX + (measurement.cx - view.x) * scale, y: offsetY + (measurement.cy - view.y) * scale };
  }, [measurement, size, view]);

  const countryShapes = useMemo<Shape[]>(
    () =>
      (features ?? []).map((f, i) => ({
        key: `${f.properties.iso3 ?? 'x'}-${i}`,
        iso3: f.properties.iso3,
        name: f.properties.name,
        d: path(f as unknown as GeoPermissibleObjects) ?? '',
      })),
    [features, path],
  );

  const historyShapes = useMemo<Shape[]>(
    () =>
      (historyFeatures ?? []).map((f, i) => ({
        key: `h-${i}-${f.properties.name}`,
        iso3: null,
        name: f.properties.name,
        d: path(f as unknown as GeoPermissibleObjects) ?? '',
      })),
    [historyFeatures, path],
  );

  const markerPoints = useMemo<MarkerPoint[]>(() => {
    const points: MarkerPoint[] = [];
    for (const c of markers) {
      if (!c.latlng) continue;
      const p = projection([c.latlng[1], c.latlng[0]]);
      if (p) points.push({ c, x: p[0], y: p[1] });
    }
    return points;
  }, [markers, projection]);

  const palestineGlow = useMemo(() => {
    const feature = (features ?? []).find((f) => f.properties.iso3 === 'PSE');
    if (!feature) return null;
    const [x, y] = path.centroid(feature as unknown as GeoPermissibleObjects);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }, [features, path]);

  const values = useMemo(() => {
    const map = new Map<string, number>();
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
      if (n != null) map.set(c.iso3, n);
    }
    const list = [...map.values()];
    return { map, min: Math.min(...list), max: Math.max(...list) };
  }, [countries, settings.layer]);

  const tip = useMemo(() => {
    if (!hovered) return null;
    const c = byIso3.get(hovered);
    if (c) return { title: displayName(c, settings.names), sub: c.region ?? '' };
    const previous = historyFeatures?.find((f) => f.properties.name === hovered);
    if (previous) return { title: previous.properties.name, sub: previous.properties.subject ?? '' };
    const shape = countryShapes.find((s) => s.iso3 === hovered || s.name === hovered);
    return shape ? { title: shape.name, sub: '' } : null;
  }, [hovered, settings.names, historyFeatures, countryShapes]);

  const moveTip = useCallback((e: { clientX: number; clientY: number }) => {
    const el = tipRef.current;
    if (el) el.style.transform = `translate3d(${e.clientX + 14}px, ${e.clientY + 14}px, 0)`;
  }, []);

  const handleEnter = useCallback(
    (e: SvgPointer, id: string) => {
      if (e.pointerType === 'touch') return;
      moveTip(e);
      setHovered(id);
    },
    [moveTip],
  );

  const handleLeave = useCallback(() => setHovered(null), []);
  const moved = useRef(0);

  const handlePick = useCallback(
    (iso3: string | null) => {
      if (moved.current > 6) return;
      onSelect(iso3);
    },
    [onSelect],
  );

  const handlePickPolity = useCallback(
    (name: string | null) => {
      if (moved.current > 6) return;
      onSelectPolity(name);
    },
    [onSelectPolity],
  );

  const animateTo = useCallback(
    (target: View) => {
      cancelAnimationFrame(rafId.current);
      const from = viewRef.current;
      if (!settings.motion) {
        setView(clampView(target));
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 480);
        const k = t * t * (3 - 2 * t);
        setView(
          clampView({
            x: from.x + (target.x - from.x) * k,
            y: from.y + (target.y - from.y) * k,
            w: from.w + (target.w - from.w) * k,
          }),
        );
        if (t < 1) rafId.current = requestAnimationFrame(step);
      };
      rafId.current = requestAnimationFrame(step);
    },
    [settings.motion],
  );

  useEffect(() => () => cancelAnimationFrame(rafId.current), []);

  // Centre the target in the part of the stage the panel leaves free: right panel on
  // desktop, bottom sheet on phones.
  const frame = useCallback(() => {
    const rect = hostRef.current?.getBoundingClientRect();
    const width = rect?.width || VIEW_W;
    const height = rect?.height || VIEW_H;
    const phone = window.innerWidth <= 780;
    return { width, height, x: phone ? 0.5 : 0.36, y: phone ? 0.3 : 0.5 };
  }, []);

  useEffect(() => {
    if (historyYear) return;
    const f = frame();
    animateTo(focus ? countryTarget(focus, projection, f.width, f.height, f.x, f.y) : WORLD);
  }, [focus, historyYear, animateTo, projection, frame]);

  const lastYear = useRef<number | null>(null);
  useEffect(() => {
    const key = historyYear?.year ?? null;
    if (lastYear.current === key) return;
    lastYear.current = key;
    animateTo(WORLD);
  }, [historyYear, animateTo]);

  useEffect(() => {
    if (!selectedPolity || !historyFeatures) return;
    const feature = historyFeatures.find((f) => f.properties.name === selectedPolity);
    if (feature) {
      const f = frame();
      animateTo(featureTarget(feature, projection, f.width, f.height, f.x, f.y));
    }
  }, [selectedPolity, historyFeatures, animateTo, projection, frame]);

  const zoomAt = useCallback((clientX: number, clientY: number, factor: number) => {
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    setView((v) => {
      const w = Math.min(VIEW_W, Math.max(MIN_W, v.w * factor));
      const p = viewPoint(clientX, clientY, rect, v);
      const h = (w * VIEW_H) / VIEW_W;
      return clampView({
        x: p.x - (p.x - v.x) * (w / v.w),
        y: p.y - (p.y - v.y) * (h / v.h),
        w,
      });
    });
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015));
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | { kind: 'pan'; view: View; startX: number; startY: number }
    | {
        kind: 'pinch';
        view: View;
        dist: number;
        anchor: { x: number; y: number };
      }
    | null
  >(null);

  const beginGesture = useCallback(() => {
    const points = [...pointers.current.values()];
    if (points.length === 1) {
      gesture.current = {
        kind: 'pan',
        view: viewRef.current,
        startX: points[0].x,
        startY: points[0].y,
      };
    } else if (points.length === 2) {
      const [a, b] = points;
      const host = hostRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const v = viewRef.current;
      gesture.current = {
        kind: 'pinch',
        view: v,
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        anchor: viewPoint(midX, midY, rect, v),
      };
    }
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
    beginGesture();
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const g = gesture.current;
      const host = hostRef.current;
      if (!g || !host) return;
      const rect = host.getBoundingClientRect();
      if (g.kind === 'pan' && pointers.current.size === 1) {
        const dx = e.clientX - g.startX;
        const dy = e.clientY - g.startY;
        moved.current = Math.max(moved.current, Math.hypot(dx, dy));
        const scale = Math.min(rect.width / g.view.w, rect.height / g.view.h);
        setView(clampView({ x: g.view.x - dx / scale, y: g.view.y - dy / scale, w: g.view.w }));
      } else if (g.kind === 'pinch' && pointers.current.size >= 2) {
        const [a, b] = [...pointers.current.values()];
        const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const w = Math.min(VIEW_W, Math.max(MIN_W, g.view.w * (g.dist / dist)));
        const h = (w * VIEW_H) / VIEW_W;
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const scale = Math.min(rect.width / w, rect.height / h);
        const offsetX = (rect.width - w * scale) / 2;
        const offsetY = (rect.height - h * scale) / 2;
        moved.current = 999;
        setView(
          clampView({
            x: g.anchor.x - (midX - rect.left - offsetX) / scale,
            y: g.anchor.y - (midY - rect.top - offsetY) / scale,
            w,
          }),
        );
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size === 0) {
        gesture.current = null;
      } else {
        beginGesture();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [beginGesture]);

  const zoomCenter = useCallback(
    (factor: number) => {
      const host = hostRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
    },
    [zoomAt],
  );

  const toggleMeasure = () => {
    const next = !measuringRef.current;
    measuringRef.current = next;
    setMeasuring(next);
    setMeasure(null);
  };

  const addMeasurePoint = (clientX: number, clientY: number) => {
    const host = hostRef.current;
    if (!host) return;
    const v = viewRef.current;
    const p = viewPoint(clientX, clientY, host.getBoundingClientRect(), v);
    if (p.x < v.x || p.x > v.x + v.w || p.y < v.y || p.y > v.y + v.h) return;
    const geo = projection.invert?.([p.x, p.y]);
    if (!geo || !Number.isFinite(geo[0]) || Math.abs(geo[1]) > 85) return;
    setMeasure((m) => (m && !m.b ? { ...m, b: geo as GeoPoint } : { a: geo as GeoPoint, b: null }));
  };

  const showCoords = (e: { clientX: number; clientY: number }) => {
    const el = coordRef.current;
    const host = hostRef.current;
    if (!el || !host || !projection.invert) return;
    const v = viewRef.current;
    const p = viewPoint(e.clientX, e.clientY, host.getBoundingClientRect(), v);
    if (p.x < v.x || p.x > v.x + v.w || p.y < v.y || p.y > v.y + v.h) {
      el.textContent = '';
      return;
    }
    const geo = projection.invert([p.x, p.y]);
    el.textContent = geo && Math.abs(geo[1]) <= 85 ? formatCoords([geo[1], geo[0]]) : '';
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        measuringRef.current = false;
        setMeasuring(false);
        setMeasure(null);
        return;
      }
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        setView((v) => clampView({ ...v, x: v.x + dx * v.w * 0.15, y: v.y + dy * v.h * 0.15 }));
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomCenter(1 / 1.4);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomCenter(1.4);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomCenter]);

  const onBackgroundClick = (e: React.MouseEvent) => {
    if (moved.current > 6) return;
    if ((e.target as Element).tagName !== 'svg') return;
    onSelect(null);
    onSelectPolity(null);
  };

  return (
    <div className="map-host" ref={hostRef} aria-label="Interactive world map">
      <svg
        className="map"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={(e) => {
          if (e.pointerType !== 'touch') {
            moveTip(e);
            showCoords(e);
          }
        }}
        onPointerLeave={() => {
          if (coordRef.current) coordRef.current.textContent = '';
        }}
        onClickCapture={(e) => {
          if (!measuringRef.current || moved.current > 6) return;
          e.stopPropagation();
          addMeasurePoint(e.clientX, e.clientY);
        }}
        onClick={onBackgroundClick}
      >
        <defs>
          <linearGradient id="pse-gold" x1="0" y1="0" x2="0.9" y2="1">
            <stop offset="0" className="pse-s1" />
            <stop offset="0.55" className="pse-s2" />
            <stop offset="1" className="pse-s3" />
          </linearGradient>
          <radialGradient id="pse-halo">
            <stop offset="0" className="pse-h1" />
            <stop offset="1" className="pse-h2" />
          </radialGradient>
        </defs>

        <path className="grat" d={graticule} />

        {!historyYear && palestineGlow && (
          <circle
            className="pse-glow"
            cx={palestineGlow.x}
            cy={palestineGlow.y}
            r={(26 * view.w) / VIEW_W}
            fill="url(#pse-halo)"
            pointerEvents="none"
          />
        )}

        {countryShapes.length > 0 && (
          <CountryLayer
            shapes={countryShapes}
            selected={selectedIso3}
            hovered={hovered}
            layer={settings.layer}
            values={values}
            low={ends.low}
            high={ends.high}
            dim={historyYear != null}
            interactive={!historyYear}
            onPick={handlePick}
            onEnter={handleEnter}
            onLeave={handleLeave}
          />
        )}

        {historyYear && historyFeatures && (
          <HistoryLayer
            shapes={historyShapes}
            selected={selectedPolity}
            hovered={hovered}
            theme={settings.theme}
            onPick={handlePickPolity}
            onEnter={handleEnter}
            onLeave={handleLeave}
          />
        )}

        {night && <path className="night" d={night} pointerEvents="none" />}

        {!historyYear && (
          <MarkersLayer
            points={markerPoints}
            viewW={view.w}
            selected={selectedIso3}
            hovered={hovered}
            onPick={handlePick}
            onEnter={handleEnter}
            onLeave={handleLeave}
          />
        )}

        {measurement && (
          <g className="measure" pointerEvents="none">
            {measurement.d && <path className="measure-arc" d={measurement.d} />}
            {[measurement.aPx, measurement.bPx].map((p, i) =>
              p ? <circle key={i} className="measure-dot" cx={p[0]} cy={p[1]} r={(3.2 * view.w) / VIEW_W} /> : null,
            )}
          </g>
        )}
      </svg>

      {measurement?.label && measureLabel && (
        <div className="measure-label" style={{ left: measureLabel.x, top: measureLabel.y }}>
          {measurement.label}
        </div>
      )}

      <div ref={tipRef} className="map-tip" hidden={!tip || settings.labels === 'off'}>
        {tip && (
          <>
            <strong>{tip.title}</strong>
            {tip.sub && <em>{tip.sub}</em>}
          </>
        )}
      </div>

      {measuring && <div className="measure-hint">{t.measureHint}</div>}

      <div className="map-overlays">
        <div ref={coordRef} className="coords" />
        {scaleBar && (
          <div className="scale" aria-hidden="true">
            <span style={{ width: `${scaleBar.width}px` }} />
            <em>{scaleBar.label}</em>
          </div>
        )}
      </div>

      <div className="map-controls">
        <button
          className={measuring ? 'on' : undefined}
          onClick={toggleMeasure}
          aria-label={t.measure}
          aria-pressed={measuring}
          title={t.measure}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <rect x="2.5" y="8.5" width="19" height="7" rx="1.5" />
            <path d="M7 8.5v3M11 8.5v4M15 8.5v3M19 8.5v4" />
          </svg>
        </button>
        <button onClick={() => zoomCenter(1 / 1.7)} aria-label={t.zoomIn}>
          +
        </button>
        <button onClick={() => zoomCenter(1.7)} aria-label={t.zoomOut}>
          −
        </button>
        <button onClick={() => animateTo(WORLD)} aria-label={t.resetView}>
          ⌂
        </button>
      </div>
    </div>
  );
}
