import type { Settings } from '../types';
import { HISTORY_YEARS } from '../lib/history';
import { strings } from '../lib/i18n';

type Props = {
  year: number | null;
  settings: Settings;
  onYear: (year: number | null) => void;
};

export default function Timeline({ year, settings, onYear }: Props) {
  const t = strings(settings.lang);

  return (
    <div className="timeline" aria-label={t.history}>
      <div className="timeline-head">
        <span>{t.history}</span>
        <strong>{year ?? t.historyOff}</strong>
      </div>
      <div className="timeline-track">
        <button className={year === null ? 'tick on' : 'tick'} onClick={() => onYear(null)}>
          {t.historyOff}
        </button>
        {HISTORY_YEARS.map((s) => (
          <button
            key={s.year}
            className={s.year === year ? 'tick on' : 'tick'}
            onClick={() => onYear(s.year)}
            title={s.label}
          >
            {s.year}
          </button>
        ))}
      </div>
    </div>
  );
}
