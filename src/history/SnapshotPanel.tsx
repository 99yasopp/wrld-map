import { useMemo, useState } from 'react';
import type { HistoryFeature, HistoryYear, Settings } from '../types';
import { polityIndex } from '../lib/history';
import { strings } from '../lib/i18n';
import { polityColor } from '../globe/colors';

type Props = {
  meta: HistoryYear;
  features: HistoryFeature[] | null;
  selected: string | null;
  settings: Settings;
  onClose: () => void;
  onSelect: (name: string) => void;
};

export default function SnapshotPanel({ meta, features, selected, settings, onClose, onSelect }: Props) {
  const t = strings(settings.lang);
  const [q, setQ] = useState('');

  const polities = useMemo(() => polityIndex(features ?? []), [features]);
  const needle = q.trim().toLowerCase();
  const shown = needle ? polities.filter((p) => p.name.toLowerCase().includes(needle)) : polities;

  return (
    <aside className="panel" aria-label={meta.label}>
      <header className="panel-head">
        <div>
          <h1>{meta.year}</h1>
          <p className="official">{meta.label}</p>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>

      <p className="note">{t.approximate}</p>

      {!features ? (
        <p className="note">{t.loading}</p>
      ) : (
        <>
          <input
            className="polity-filter"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.filterPolities}
            aria-label={t.filterPolities}
          />
          <p className="polity-count">
            {polities.length} {t.polities}
          </p>
          <ol className="polities">
            {shown.map((p) => (
              <li key={p.name}>
                <button
                  className={p.name === selected ? 'polity-row on' : 'polity-row'}
                  onClick={() => onSelect(p.name)}
                >
                  <span className="swatch" style={{ background: polityColor(p.name, settings.theme) }} />
                  <span className="polity-text">
                    <strong>{p.name}</strong>
                    {p.subject && <em>{p.subject}</em>}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {shown.length === 0 && <p className="note">{t.noPolities}</p>}
        </>
      )}

      <footer className="sources">
        <span>{t.sources}</span>
        <p>{t.historySourceLine}</p>
      </footer>
    </aside>
  );
}
