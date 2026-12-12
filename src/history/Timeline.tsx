import { useEffect, useState } from 'react';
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
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    // Any external return to the present (map click, Escape) ends the sequence.
    if (year === null) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => {
      const i = HISTORY_YEARS.findIndex((s) => s.year === year);
      const next = i === -1 ? HISTORY_YEARS[0].year : HISTORY_YEARS[(i + 1) % HISTORY_YEARS.length].year;
      onYear(next);
    }, 2400);
    return () => clearTimeout(id);
  }, [playing, year, onYear]);

  const pick = (y: number | null) => {
    setPlaying(false);
    onYear(y);
  };

  const togglePlay = () => {
    const next = !playing;
    setPlaying(next);
    if (next && year === null) onYear(HISTORY_YEARS[0].year);
  };

  return (
    <div className="timeline" aria-label={t.history}>
      <div className="timeline-head">
        <span>{t.history}</span>
        <strong>{year ?? t.historyOff}</strong>
      </div>
      <div className="timeline-track">
        <button
          className={playing ? 'tick play on' : 'tick play'}
          onClick={togglePlay}
          aria-label={playing ? t.pauseHistory : t.playHistory}
          aria-pressed={playing}
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <button className={year === null ? 'tick on' : 'tick'} onClick={() => pick(null)}>
          {t.historyOff}
        </button>
        {HISTORY_YEARS.map((s) => (
          <button
            key={s.year}
            className={s.year === year ? 'tick on' : 'tick'}
            onClick={() => pick(s.year)}
            title={s.label}
          >
            {s.year}
          </button>
        ))}
      </div>
    </div>
  );
}
