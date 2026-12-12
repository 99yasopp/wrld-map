import { useEffect, useMemo, useRef, useState } from 'react';
import type { Country, Settings } from '../types';
import { displayName } from '../lib/data';
import { strings } from '../lib/i18n';

type Props = {
  countries: Country[];
  settings: Settings;
  onPick: (iso3: string) => void;
};

export default function Search({ countries, settings, onPick }: Props) {
  const t = strings(settings.lang);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return countries
      .filter((c) => {
        const hay = [c.name, c.official, c.native, c.iso2, c.iso3, ...c.capital].filter(Boolean).join(' ').toLowerCase();
        return hay.includes(needle);
      })
      .slice(0, 8);
  }, [q, countries]);

  useEffect(() => setActive(0), [q]);

  const choose = (c: Country) => {
    onPick(c.iso3);
    setQ('');
    inputRef.current?.blur();
  };

  return (
    <div className="search">
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter' && results[active]) {
            choose(results[active]);
          } else if (e.key === 'Escape') {
            setQ('');
            inputRef.current?.blur();
          }
        }}
        placeholder={t.search}
        aria-label={t.search}
        autoComplete="off"
        spellCheck={false}
      />
      {q.trim() && (
        <ul className="results" role="listbox">
          {results.length === 0 && <li className="empty">{t.noResults}</li>}
          {results.map((c, i) => (
            <li key={c.iso3}>
              <button
                role="option"
                aria-selected={i === active}
                className={i === active ? 'result on' : 'result'}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(c)}
              >
                <img src={c.flag} alt="" />
                <span>{displayName(c, settings.names)}</span>
                <em>{c.capital[0] ?? ''}</em>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
