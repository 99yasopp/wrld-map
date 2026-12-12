import { useEffect, useMemo, useState } from 'react';
import WorldMap from './map/Map';
import CountryPanel from './panel/CountryPanel';
import SnapshotPanel from './history/SnapshotPanel';
import Timeline from './history/Timeline';
import Search from './search/Search';
import SettingsPanel from './settings/Settings';
import { findCountry, markerCountries, visibleBorders, visibleCountries } from './lib/data';
import { HISTORY_YEARS, loadHistory } from './lib/history';
import { parseUrl, writeUrl } from './lib/url';
import { strings } from './lib/i18n';
import type { BorderFeature, HistoryFeature, Settings } from './types';

export default function App() {
  const initial = useMemo(() => parseUrl(window.location.search), []);
  const [iso3, setIso3] = useState<string | null>(initial.country);
  const [year, setYear] = useState<number | null>(initial.year);
  const [features, setFeatures] = useState<BorderFeature[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [historyFeatures, setHistoryFeatures] = useState<HistoryFeature[] | null>(null);
  const [selectedPolity, setSelectedPolity] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const t = strings(settings.lang);
  const country = findCountry(iso3);
  const meta = year ? (HISTORY_YEARS.find((s) => s.year === year) ?? null) : null;
  const borders = useMemo(() => (features ? visibleBorders(features) : null), [features]);
  const markers = useMemo(() => (features ? markerCountries(features) : []), [features]);

  useEffect(() => {
    writeUrl(iso3, year, settings);
  }, [iso3, year, settings]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.motion = settings.motion ? 'on' : 'off';
    document.documentElement.lang = settings.lang;
  }, [settings.theme, settings.motion, settings.lang]);

  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}borders.json`)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((data: { features: BorderFeature[] }) => {
        if (alive) setFeatures(data.features);
      })
      .catch(() => {
        if (alive) setLoadError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setHistoryFeatures(null);
    setSelectedPolity(null);
    if (!year) return;
    loadHistory(year)
      .then((next) => {
        if (!cancelled) setHistoryFeatures(next);
      })
      .catch(() => {
        if (!cancelled) setHistoryFeatures([]);
      });
    return () => {
      cancelled = true;
    };
  }, [year]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        if (document.activeElement?.tagName !== 'INPUT') {
          setIso3(null);
          setYear(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const surprise = () => {
    if (!visibleCountries.length) return;
    setYear(null);
    setIso3(visibleCountries[Math.floor(Math.random() * visibleCountries.length)].iso3);
  };

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="mark" aria-hidden />
          <div>
            <h1>{t.title}</h1>
            <p>{t.subtitle}</p>
          </div>
        </div>

        <Search
          countries={visibleCountries}
          settings={settings}
          onPick={(next) => {
            setYear(null);
            setIso3(next);
          }}
        />

        <button className="text-btn" onClick={() => setSettingsOpen((v) => !v)} aria-expanded={settingsOpen}>
          {t.settings}
        </button>
      </header>

      <main className="stage">
        <WorldMap
          features={borders}
          markers={markers}
          countries={visibleCountries}
          focus={country}
          selectedIso3={iso3}
          historyYear={meta}
          historyFeatures={historyFeatures}
          selectedPolity={selectedPolity}
          settings={settings}
          onSelect={(next) => {
            setYear(null);
            setIso3(next);
          }}
          onSelectPolity={setSelectedPolity}
        />

        {meta ? (
          <SnapshotPanel
            meta={meta}
            features={historyFeatures}
            selected={selectedPolity}
            settings={settings}
            onClose={() => setYear(null)}
            onSelect={(name) => setSelectedPolity((current) => (current === name ? null : name))}
          />
        ) : country ? (
          <CountryPanel
            key={country.iso3}
            country={country}
            settings={settings}
            onClose={() => setIso3(null)}
            onPick={(next) => setIso3(next)}
          />
        ) : (
          <p className="hint">
            <span>
              {loadError ? t.loadError : features === null ? t.loading : year ? t.historyIntro : t.pickCountry}
            </span>
            {!loadError && features !== null && !year && (
              <button type="button" className="hint-action" onClick={surprise}>
                {t.surprise}
              </button>
            )}
          </p>
        )}

        {settingsOpen && (
          <SettingsPanel settings={settings} onChange={setSettings} onClose={() => setSettingsOpen(false)} />
        )}
      </main>

      <Timeline
        year={year}
        settings={settings}
        onYear={(y) => {
          setYear(y);
          setIso3(null);
        }}
      />
    </div>
  );
}
