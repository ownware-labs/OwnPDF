import { hasPages } from '../core/fileKinds.ts';
import { formatBytes, paperName } from '../core/format.ts';
import { matScale } from '../core/scale.ts';
import { sessionDocs } from '../core/session.ts';
import { fitsTool, type Lang } from '../core/tool.ts';
import { REQUEST_WORDS } from '../i18n/request.ts';
import type { Words } from '../i18n/words.ts';
import { EmptyHero, FileHero, ToolIndex } from '../shell/Home.tsx';
import { Paper } from '../shell/Mat.tsx';
import { FileProblem } from '../shell/Tiles.tsx';
import type { ToolDef } from '../shell/toolDef.ts';
import { FileFace } from './PageThumb.tsx';
import type { Work } from './useWork.ts';

/** The home page shows every tool. With open files it shows only the tools that take them. */
export function HomePage({ t, lang, tools: all, work, query, over, phone, onChoose, onOpen }: {
  t: Words; lang: Lang; tools: ToolDef[]; work: Work; query: string; over: boolean; phone: boolean; onChoose: () => void; onOpen: (id: string) => void;
}) {
  const { session, send, unlock } = work;
  const { files } = session;
  const docs = sessionDocs(session);
  // A file with a problem is most often a locked PDF, so it counts as one here.
  const kinds = new Set(files.map((file) => file.facts?.kind ?? 'pdf'));
  const tools = files.length ? all.filter((tool) => fitsTool(tool.logic.manifest, kinds)) : all;
  const bad = files.find((file) => file.status === 'problem');
  const mender = all.find((tool) => tool.logic.manifest.mends);
  const first = docs[0];
  const sheet = first?.pages[0];
  const scale = matScale(sheet ? [sheet] : [], 45, phone ? 176 : 300);
  const pages = docs.reduce((sum, doc) => sum + doc.pages.length, 0);
  const paged = docs.every((doc) => hasPages(doc.kind));
  const size = files.reduce((sum, file) => sum + file.size, 0);
  /** A file that asks for signatures most likely came for that. */
  const signs = docs.length === 1 && first?.request ? all.find((tool) => tool.logic.manifest.editor?.kind === 'answer') : null;
  const other = <button type="button" className="plain" onClick={() => { send({ type: 'clear' }); onChoose(); }}>{t.otherFile}</button>;
  return (
    <main className="wrap">
      {!files.length ? <EmptyHero t={t} over={over} onChoose={onChoose} /> : (
        <FileHero over={over} title={bad ? bad.name : files.length === 1 ? files[0]!.name : t.countFiles(files.length)}
          sheet={first && sheet && !bad ? <Paper page={sheet} turn={0} scale={scale} sheets={pages}><FileFace fileId={first.id} facts={first} page={1} width={sheet.width * scale.pxPerPoint} /></Paper> : null}>
          {bad ? (
            <div className="hero-problem">
              <FileProblem t={t} problem={bad.problem ?? 'damaged'} onPassword={(password) => unlock(bad.id, password)}
                actions={<>
                  {mender && bad.problem === 'needs-repair' && <button type="button" className="go" onClick={() => onOpen(mender.logic.manifest.id)}>{mender.words[lang].name}</button>}
                  <button type="button" className="plain" onClick={() => send({ type: 'remove-file', id: bad.id })}>{t.remove}</button>
                </>} />
            </div>
          ) : (
            <>
              <p role="status">{first ? `${[paged && t.countPages(pages), paged && docs.length === 1 && sheet && paperName(sheet.width, sheet.height), formatBytes(size)].filter(Boolean).join(t.comma)}. ${t.toolsForFile}` : t.opening}</p>
              {signs && <p><strong>{REQUEST_WORDS[lang].asks}</strong></p>}
              <div className="hero-actions">{signs && <button type="button" className="go" onClick={() => onOpen(signs.logic.manifest.id)}>{REQUEST_WORDS[lang].open}</button>}{other}</div>
            </>
          )}
        </FileHero>
      )}
      <ToolIndex t={t} lang={lang} tools={tools} query={query} onOpen={onOpen} />
    </main>
  );
}
