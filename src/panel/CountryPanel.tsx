import type { Country, Settings } from '../types';
import { byIso3, displayName, wb } from '../lib/data';
import { coords, compact, full, km2 } from '../lib/format';
import { strings } from '../lib/i18n';

type Props = {
  country: Country;
  settings: Settings;
  onClose: () => void;
  onPick: (iso3: string) => void;
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export default function CountryPanel({ country, settings, onClose, onPick }: Props) {
  const t = strings(settings.lang);
  const w = wb[country.iso3] ?? {};
  const neighbours = country.borders.map((iso3) => byIso3.get(iso3)).filter(Boolean) as Country[];

  return (
    <aside className="panel" aria-label={displayName(country, settings.names)}>
      <header className="panel-head">
        <div>
          <h1>{displayName(country, settings.names)}</h1>
          <p className="official">{country.official}</p>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>

      <img className="flag" src={country.flag} alt={`Flag of ${country.name}`} loading="lazy" />

      <section className="block">
        <dl>
          <Row label={t.capital} value={country.capital.join(', ') || t.notAvailable} />
          <Row
            label={t.population}
            value={
              w.population ? (
                <>
                  {full(w.population.value)}
                  <span className="year">{w.population.year}</span>
                </>
              ) : (
                '—'
              )
            }
          />
          <Row label={t.area} value={km2(country.area)} />
          <Row label={t.region} value={[country.region, country.subregion].filter(Boolean).join(' · ')} />
          <Row label={t.languages} value={country.languages.join(', ') || '—'} />
          <Row
            label={t.currency}
            value={country.currencies.map((c) => `${c.name} (${c.code})`).join(', ') || '—'}
          />
          <Row label={t.coordinates} value={coords(country.latlng)} />
          <Row label={t.un} value={country.unMember ? t.yes : t.no} />
        </dl>
      </section>

      <section className="block">
        <h2>{t.economy}</h2>
        <dl>
          <Row
            label={t.gdp}
            value={w.gdp ? <>${compact(w.gdp.value)}<span className="year">{w.gdp.year}</span></> : '—'}
          />
          <Row
            label={t.gdpPerCapita}
            value={
              w.gdpPerCapita ? (
                <>${full(Math.round(w.gdpPerCapita.value))}<span className="year">{w.gdpPerCapita.year}</span></>
              ) : (
                '—'
              )
            }
          />
          <Row
            label={t.lifeExpectancy}
            value={
              w.lifeExpectancy ? (
                <>{w.lifeExpectancy.value.toFixed(1)} yrs<span className="year">{w.lifeExpectancy.year}</span></>
              ) : (
                '—'
              )
            }
          />
        </dl>
        <p className="note">{t.dataNote}</p>
      </section>

      {neighbours.length > 0 && (
        <section className="block">
          <h2>{t.neighbours}</h2>
          <div className="chips">
            {neighbours.map((n) => (
              <button key={n.iso3} className="chip" onClick={() => onPick(n.iso3)}>
                {displayName(n, settings.names)}
              </button>
            ))}
          </div>
        </section>
      )}

      <footer className="sources">
        <span>{t.sources}</span>
        <p>{t.sourceLine}</p>
      </footer>
    </aside>
  );
}
