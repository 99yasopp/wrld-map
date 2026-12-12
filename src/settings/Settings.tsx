import type { Settings as S } from '../types';
import { strings } from '../lib/i18n';

type Props = {
  settings: S;
  onChange: (s: S) => void;
  onClose: () => void;
};

export default function Settings({ settings, onChange, onClose }: Props) {
  const t = strings(settings.lang);
  const set = <K extends keyof S>(k: K, v: S[K]) => onChange({ ...settings, [k]: v });

  return (
    <div className="settings" role="dialog" aria-label={t.settings}>
      <header>
        <h2>{t.settings}</h2>
        <button className="icon-btn" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>

      <label>
        {t.language}
        <select value={settings.lang} onChange={(e) => set('lang', e.target.value as S['lang'])}>
          <option value="en">English</option>
          <option value="fr">Français</option>
        </select>
      </label>

      <label>
        {t.theme}
        <select value={settings.theme} onChange={(e) => set('theme', e.target.value as S['theme'])}>
          <option value="sea">{t.themeSea}</option>
          <option value="light">{t.themeLight}</option>
        </select>
      </label>

      <label>
        {t.names}
        <select value={settings.names} onChange={(e) => set('names', e.target.value as S['names'])}>
          <option value="en">{t.namesEn}</option>
          <option value="native">{t.namesNative}</option>
        </select>
      </label>

      <label>
        {t.labels}
        <select value={settings.labels} onChange={(e) => set('labels', e.target.value as S['labels'])}>
          <option value="hover">{t.labelsHover}</option>
          <option value="off">{t.labelsOff}</option>
        </select>
      </label>

      <label>
        {t.layer}
        <select value={settings.layer} onChange={(e) => set('layer', e.target.value as S['layer'])}>
          <option value="none">{t.layerNone}</option>
          <option value="population">{t.layerPopulation}</option>
          <option value="gdpPerCapita">{t.layerGdp}</option>
          <option value="area">{t.layerArea}</option>
        </select>
      </label>

      <label>
        {t.daylight}
        <select value={settings.daylight ? 'on' : 'off'} onChange={(e) => set('daylight', e.target.value === 'on')}>
          <option value="on">{t.daylightOn}</option>
          <option value="off">{t.daylightOff}</option>
        </select>
      </label>

      <label>
        {t.motion}
        <select value={settings.motion ? 'on' : 'off'} onChange={(e) => set('motion', e.target.value === 'on')}>
          <option value="on">{t.motionOn}</option>
          <option value="off">{t.motionOff}</option>
        </select>
      </label>
    </div>
  );
}
