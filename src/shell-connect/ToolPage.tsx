import { useEffect, useMemo, useRef } from 'react';
import { Problem } from '../core/errors.ts';
import { matScale } from '../core/scale.ts';
import { pickFieldProblem, pickFieldText, sessionDocs } from '../core/session.ts';
import { countOutputs, defaultName, makePlan, type Lang } from '../core/tool.ts';
import type { Words } from '../i18n/words.ts';
import { TextField } from '../shell/fields.tsx';
import { Mat } from '../shell/Mat.tsx';
import { SidePanel } from '../shell/SidePanel.tsx';
import { PageBar, ToolHead, type PageAct } from '../shell/ToolBars.tsx';
import type { ToolDef } from '../shell/toolDef.ts';
import { FilesMat, PagesMat } from './MatTiles.tsx';
import type { Work } from './useWork.ts';

const QUIET = new Set(['nothing-turned', 'nothing-changed', 'pick-pages', 'no-cuts', 'one-more-file', 'files-opening', 'no-files', 'files-need-attention']);

export function StartMat({ t, title, over, onChoose }: { t: Words; title: string; over: boolean; onChoose: () => void }) {
  return (
    <Mat scale={matScale([], 30, 200)} over={over} className="start">
      <div className="start-copy"><p className="lead">{title}</p><button type="button" className="go" onClick={onChoose}>{t.chooseFiles}</button><p>{t.dropHere}</p></div>
    </Mat>
  );
}

export function ToolPage({ t, lang, tool, work, phone, over, onChoose }: { t: Words; lang: Lang; tool: ToolDef; work: Work; phone: boolean; over: boolean; onChoose: () => void }) {
  const { session, send } = work;
  const { logic, Panel } = tool;
  const { manifest } = logic;
  const w = tool.words[lang];
  const { files, items, options, outName } = session;
  const docs = useMemo(() => sessionDocs(session), [session]);
  const { plan, problem } = useMemo(
    () => makePlan(logic, files, { docs, items, options, outName, suffix: w.suffix }), [logic, files, docs, items, options, outName, w.suffix]);
  const marks = useMemo(() => logic.marks?.(items, options) ?? null, [logic, items, options]);
  const heading = useRef<HTMLElement>(null);
  useEffect(() => heading.current?.querySelector('h1')?.focus({ preventScroll: true }), [manifest.id]);

  const waiting = files.filter((file) => file.status === 'problem').length;
  const opening = files.some((file) => file.status === 'opening');
  const outputs = countOutputs(plan);
  const pickProblem = pickFieldProblem(session);
  const shown = session.failure ? new Problem(session.failure.code, session.failure.detail) : problem;
  const text = shown && t.problem[shown.code];
  const counts = { files: docs.length, pages: items.length, picked: items.filter((item) => item.picked).length, outputs };
  const count = files.length ? [t.countFiles(files.length), waiting ? t.needAttention(waiting) : opening ? t.opening : t.countPages(items.length)].join(t.comma) : null;
  const planName = plan && (plan.kind === 'assemble' || plan.kind === 'images-to-pdf') ? plan.outputs[0]?.name.replace(/\.pdf$/, '') : undefined;
  const pages = session.view === 'pages';
  const View = pages ? PagesMat : FilesMat;

  const act = (name: PageAct) => {
    if (name === 'all' || name === 'none') send({ type: 'pick-all', on: name === 'all' });
    else if (name === 'earlier' || name === 'later') send({ type: 'shift-picked', by: name === 'earlier' ? -1 : 1 });
    else if (name === 'left' || name === 'right') send({ type: 'turn-picked', by: name === 'left' ? -90 : 90 });
    else send({ type: name === 'copy' ? 'copy-picked' : name === 'remove' ? 'remove-picked' : 'reset-pages' });
  };

  return (
    <main className="wrap" ref={heading}>
      <ToolHead t={t} title={w.name} count={count} views={manifest.views} view={session.view} canSort={manifest.pageMode === 'arrange' && docs.length > 1} addLabel={manifest.maxFiles === 1 ? t.replaceFile : t.addFiles}
        busy={session.job !== null} onView={(next) => send({ type: 'view', view: next })} onSort={() => send({ type: 'sort' })} onAdd={onChoose} />
      {session.notice && <p className="note" role="status">{t.oneFileOnly}</p>}
      {!files.length ? <StartMat t={t} title={w.start} over={over} onChoose={onChoose} /> : (
        <div className="work">
          <div className="desk">
            {pages && items.length > 0 && (manifest.pageMode === 'arrange' || manifest.pageMode === 'pick') && <PageBar t={t} picked={counts.picked} arrange={manifest.pageMode === 'arrange'} onAct={act} />}
            <View t={t} manifest={manifest} work={work} docs={docs} marks={marks} phone={phone} over={over} />
          </div>
          <SidePanel t={t} action={w.action(counts)} disabled={!plan || pickProblem !== null} job={session.job} isError={session.failure !== null || Boolean(shown && !QUIET.has(shown.code))}
            message={text ? (session.failure ? `${text.title}. ${text.help}${session.failure.detail && ` (${session.failure.detail})`}` : text.title) : null}
            onRun={() => plan && work.run(plan, docs)} onCancel={work.cancel}>
            {manifest.pageMode === 'pick' && (
              <TextField label={t.whichPages} value={pickFieldText(session)} hint={t.pagesHint} error={pickProblem && t.problem[pickProblem.code].title} onChange={(value) => send({ type: 'pick-text', text: value })} />
            )}
            {Panel && <Panel options={options} set={(patch) => send({ type: 'options', patch })} lang={lang} docs={docs} send={send} />}
            {manifest.nameable && outputs <= 1 && docs.length > 0 && <TextField label={t.fileName} value={outName ?? planName ?? defaultName(docs, w.suffix)} onChange={(name) => send({ type: 'name', name })} />}
          </SidePanel>
        </div>
      )}
    </main>
  );
}
