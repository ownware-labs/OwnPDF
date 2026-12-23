import { LANGS, type Lang } from '../core/tool.ts';
import { WORDS } from '../i18n/languages.ts';
import type { Words } from '../i18n/words.ts';
import { Glyph } from './glyphs.tsx';

export type Theme = 'light' | 'dark';

export function TopBar({ t, lang, theme, query, offline, onQuery, onLang, onTheme, onHome }: {
  t: Words; lang: Lang; theme: Theme; query: string; offline: boolean;
  onQuery: (query: string) => void; onLang: (lang: Lang) => void; onTheme: (theme: Theme) => void; onHome: () => void;
}) {
  const themeLabel = theme === 'light' ? t.useDark : t.useLight;
  return (
    <header className="wrap no-print">
      <div className="top">
        <button type="button" className="brand" onClick={onHome}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="5" fill="#1D6652" /><path d="M8 5h9l7 7v15H8z" fill="#fff" /><path d="M20 3l7 7h-7z" fill="#FFC31F" /></svg>
          OwnPDF<span className="sr">, {t.home}</span>
        </button>
        <div className="find">
          <Glyph name="find" />
          <input type="search" aria-label={t.find} placeholder={t.find} value={query} autoComplete="off" onChange={(event) => onQuery(event.target.value)} />
        </div>
        <div className="top-end">
          {offline && <span className="offline">{t.offline}</span>}
          <select className="pick" aria-label={t.language} value={lang} onChange={(event) => onLang(event.target.value as Lang)}>
            {LANGS.map((code) => <option key={code} value={code}>{WORDS[code].langName}</option>)}
          </select>
          <button type="button" className="icon-btn" aria-label={themeLabel} title={themeLabel} onClick={() => onTheme(theme === 'light' ? 'dark' : 'light')}><Glyph name={theme === 'light' ? 'moon' : 'sun'} /></button>
        </div>
      </div>
    </header>
  );
}
