import type { ReactNode } from 'react';
import type { ProblemCode } from '../core/errors.ts';
import { formatBytes, savedPercent } from '../core/format.ts';
import { formatPages } from '../core/ranges.ts';
import type { Note, Result, ResultFile } from '../core/session.ts';
import type { Lang } from '../core/tool.ts';
import type { Words } from '../i18n/words.ts';
import { Glyph } from './glyphs.tsx';
import { ToolButton } from './Home.tsx';
import type { ToolDef } from './toolDef.ts';

const SHOWN = 100;
const sizeText = (t: Words, { size, before }: ResultFile): string => (before ? t.smaller(formatBytes(size), formatBytes(before), savedPercent(before, size)) : formatBytes(size));

/** These notes name people and not a file. */
const ABOUT_PEOPLE = new Set<ProblemCode>(['request-ready', 'request-next']);
const aboutFile = (t: Words, { code, detail, pages, count }: Note): string =>
  [`${ABOUT_PEOPLE.has(code) ? t.nextPeople : t.forFile}: ${detail}`, count && t.countPages(count), pages && `${t.pages}: ${formatPages(pages)}`].filter(Boolean).join(t.comma);

export function ResultPanel({ t, lang, result, next, zip, onDownload, onDownloadAll, onShare, onNext, onBack, onAgain }: {
  t: Words; lang: Lang; result: Result; next: ToolDef[]; zip: ReactNode;
  onDownload: (file: ResultFile) => void; onDownloadAll: () => void; onShare: (() => void) | null; onNext: (id: string) => void; onBack: () => void; onAgain: () => void;
}) {
  const { files, notes } = result;
  const only = files.length === 1 ? files[0]! : null;
  return (
    <aside className="side done">
      <div role="status"><h2>{t.ready(files.length)}</h2></div>
      {only ? (
        <dl>
          <dt>{t.fileName}</dt><dd>{only.name}</dd>
          {only.pages !== null && <><dt>{t.pages}</dt><dd>{only.pages}</dd></>}
          <dt>{t.size}</dt><dd>{sizeText(t, only)}</dd>
          {only.pages !== null && <><dt>{t.check}</dt><dd>{t.checkOk}</dd></>}
        </dl>
      ) : (
        <ul className="outputs">
          {files.slice(0, SHOWN).map((file) => (
            <li key={file.id}>
              <span className="name">{file.name}<small>{[file.pages !== null && t.countPages(file.pages), sizeText(t, file)].filter(Boolean).join(t.comma)}</small></span>
              <button type="button" className="icon-btn" aria-label={t.downloadOne(file.name)} title={t.downloadOne(file.name)} onClick={() => onDownload(file)}><Glyph name="download" /></button>
            </li>
          ))}
          {files.length > SHOWN && <li>{t.moreFiles(files.length - SHOWN)}</li>}
        </ul>
      )}
      {notes.map((note) => (
        <p key={`${note.code} ${note.detail}`} className="note"><strong>{t.problem[note.code].title}.</strong> {t.problem[note.code].help} {note.detail && <span>{aboutFile(t, note)}</span>}</p>
      ))}
      <div className={onShare ? 'side-go with-share' : 'side-go'}>
        {zip ?? <button type="button" className="go" onClick={() => (only ? onDownload(only) : onDownloadAll())}>{only ? t.download : t.downloadAll}</button>}
        {!zip && onShare && <button type="button" className="plain" onClick={onShare}>{t.share}</button>}
      </div>
      {next.length > 0 && <div className="next"><h3>{t.continueWith}</h3><ul>{next.map((tool) => <ToolButton key={tool.logic.manifest.id} tool={tool} lang={lang} onOpen={onNext} />)}</ul></div>}
      <button type="button" className="plain again" onClick={onBack}>{t.changeSettings}</button>
      <button type="button" className="plain again" onClick={onAgain}>{t.startAgain}</button>
    </aside>
  );
}
