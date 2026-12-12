import type { Settings, Snapshot } from '../types';
import { strings } from '../lib/i18n';

type Props = { snapshot: Snapshot; settings: Settings; onClose: () => void };

export default function SnapshotPanel({ snapshot, settings, onClose }: Props) {
  const t = strings(settings.lang);

  return (
    <aside className="panel" aria-label={snapshot.label}>
      <header className="panel-head">
        <div>
          <h1>{snapshot.year}</h1>
          <p className="official">{snapshot.label}</p>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>

      <p className="note">{t.approximate}</p>

      <ol className="polities">
        {snapshot.polities.map((p) => (
          <li key={p.name}>
            <span className="swatch" style={{ background: p.color }} />
            <div>
              <h3>{p.name}</h3>
              <p className="polity-capital">
                {t.polityCapital}: {p.capital}
              </p>
              <p>{p.summary}</p>
            </div>
          </li>
        ))}
      </ol>

      <footer className="sources">
        <span>{t.sources}</span>
        <p>{t.sourceLine}</p>
      </footer>
    </aside>
  );
}
