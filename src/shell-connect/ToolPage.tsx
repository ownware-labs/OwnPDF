import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Problem } from '../core/errors.ts';
import { hasPages } from '../core/fileKinds.ts';
import type { Mark, Picture } from '../core/marks.ts';
import { matScale } from '../core/scale.ts';
import { pickFieldProblem, pickFieldText, sessionDocs } from '../core/session.ts';
import type { Certificate } from '../core/sign/certificate.ts';
import { countOutputs, defaultName, firstName, makePlan, type Lang } from '../core/tool.ts';
import type { Words } from '../i18n/words.ts';
import { TextField } from '../shell/fields.tsx';
import { Mat } from '../shell/Mat.tsx';
import { SidePanel } from '../shell/SidePanel.tsx';
import { PageBar, ToolHead, type PageAct } from '../shell/ToolBars.tsx';
import type { ToolDef } from '../shell/toolDef.ts';
import { FilesMat, PagesMat } from './MatTiles.tsx';
import type { Work } from './useWork.ts';

const CameraDialog = lazy(() => import('./CameraDialog.tsx'));
const CertificateDialog = lazy(() => import('./CertificateDialog.tsx'));
const EditorView = lazy(() => import('./editor/EditorView.tsx'));
/** Things that the user simply has not done yet. They are hints and not errors. */
const QUIET = new Set([
  'nothing-turned', 'nothing-changed', 'pick-pages', 'no-cuts', 'one-more-file', 'files-opening', 'no-files', 'files-need-attention', 'password-missing', 'owner-missing', 'limits-missing', 'not-protected',
  'write-text', 'pick-picture', 'nothing-added', 'nothing-cropped', 'reading-fields', 'nothing-filled', 'comparing', 'no-changes', 'nothing-marked', 'no-text-changed', 'certificate-missing', 'signature-place',
]);
const NO_MARKS: ReadonlyMap<string, Mark[]> = new Map();

/** Opens the file window of the system. It needs a click of the user just before. */
function choosePicture(done: (file: File) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.jpg,.jpeg,.png,.webp,.gif,.bmp';
  input.onchange = () => { if (input.files?.[0]) done(input.files[0]); };
  input.click();
}

export function StartMat({ t, title, over, onChoose, onCamera = null }: { t: Words; title: string; over: boolean; onChoose: () => void; onCamera?: (() => void) | null }) {
  return (
    <Mat scale={matScale([], 30, 200)} over={over} className="start">
      <div className="start-copy"><p className="lead">{title}</p>{onCamera && <button type="button" className="go" onClick={onCamera}>{t.camera.open}</button>}<button type="button" className={onCamera ? 'plain' : 'go'} onClick={onChoose}>{t.chooseFiles}</button><p>{t.dropHere}</p></div>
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
    () => makePlan(logic, files, { docs, items, options, outName, suffix: w.suffix, lang }), [logic, files, docs, items, options, outName, w.suffix, lang]);
  const marks = useMemo(() => logic.marks?.(items, options) ?? null, [logic, items, options]);
  const drawn = useMemo(() => {
    try {
      return logic.preview?.(docs, options) ?? NO_MARKS;
    } catch (error) {
      if (error instanceof Problem) return NO_MARKS;
      throw error;
    }
  }, [logic, docs, options]);
  const heading = useRef<HTMLElement>(null);
  useEffect(() => heading.current?.querySelector('h1')?.focus({ preventScroll: true }), [manifest.id]);

  const [filming, setFilming] = useState(false);
  const [certify, setCertify] = useState<{ done: (certificate: Certificate) => void } | null>(null);
  const onCamera = manifest.camera ? () => setFilming(true) : null;
  const waiting = files.filter((file) => file.status === 'problem').length;
  const opening = files.some((file) => file.status === 'opening');
  const outputs = countOutputs(plan);
  const pickProblem = pickFieldProblem(session);
  const shown = session.failure ? new Problem(session.failure.code, session.failure.detail) : problem;
  const text = shown && t.problem[shown.code];
  const counts = { files: docs.length, pages: items.length, picked: items.filter((item) => item.picked).length, outputs };
  const count = files.length ? [t.countFiles(files.length), waiting ? t.needAttention(waiting) : opening ? t.opening : docs.every((doc) => hasPages(doc.kind)) && t.countPages(items.length)].filter(Boolean).join(t.comma) : null;
  const pages = session.view === 'pages';
  const View = pages ? PagesMat : FilesMat;

  const set = (patch: object) => send({ type: 'options', patch });
  const pickPicture = (done: (picture: Picture) => void) => choosePicture((file) => {
    work.addPicture(file).then(done, (error: unknown) => send({ type: 'job-failed', code: error instanceof Problem ? error.code : 'job-failed', detail: file.name }));
  });
  const pickCertificate = (done: (certificate: Certificate) => void) => setCertify({ done });
  const act = (name: PageAct) => {
    if (name === 'all' || name === 'none') send({ type: 'pick-all', on: name === 'all' });
    else if (name === 'earlier' || name === 'later') send({ type: 'shift-picked', by: name === 'earlier' ? -1 : 1 });
    else if (name === 'left' || name === 'right') send({ type: 'turn-picked', by: name === 'left' ? -90 : 90 });
    else send({ type: name === 'copy' ? 'copy-picked' : name === 'remove' ? 'remove-picked' : 'reset-pages' });
  };

  return (
    <main className="wrap" ref={heading}>
      <ToolHead t={t} title={w.name} count={count} views={manifest.views} view={session.view} canSort={!manifest.editor && (manifest.pageMode === 'arrange' || manifest.pageMode === 'order') && docs.length > 1} addLabel={manifest.maxFiles === 1 ? t.replaceFile : t.addFiles}
        busy={session.job !== null} onView={(next) => send({ type: 'view', view: next })} onSort={() => send({ type: 'sort' })} onAdd={onChoose} onCamera={onCamera} />
      {filming && <Suspense fallback={null}><CameraDialog t={t} first={files.length + 1} onPhoto={(photo) => work.addFiles([photo])} onClose={() => setFilming(false)} /></Suspense>}
      {certify && (
        <Suspense fallback={null}>
          <CertificateDialog t={t} lang={lang} last={work.signer()} onOpen={work.openCertificate} onClose={() => setCertify(null)} onDone={(certificate) => { certify.done(certificate); setCertify(null); }} />
        </Suspense>
      )}
      {session.notice && <p className="note" role="status">{session.notice === 'archive-skipped' ? t.archiveSkipped : manifest.maxFiles === 1 ? t.oneFileOnly : t.twoFilesOnly}</p>}
      {!files.length ? <StartMat t={t} title={w.start} over={over} onChoose={onChoose} onCamera={onCamera} /> : (
        <div className="work">
          <div className="desk">
            {pages && items.length > 0 && (manifest.pageMode === 'arrange' || manifest.pageMode === 'pick') && <PageBar t={t} picked={counts.picked} arrange={manifest.pageMode === 'arrange'} onAct={act} />}
            {manifest.editor && docs.length >= (manifest.minFiles ?? 1) ? (
              <div inert={session.job !== null}><Suspense fallback={<p role="status">{t.opening}</p>}><EditorView editor={manifest.editor} lang={lang} docs={docs} options={options} set={set} send={send} pickPicture={pickPicture} signer={work.signer} /></Suspense></div>
            ) : <View t={t} manifest={manifest} work={work} docs={docs} marks={marks} drawn={drawn} phone={phone} over={over} />}
          </div>
          <SidePanel t={t} action={w.action(counts)} disabled={!plan || pickProblem !== null} job={session.job} isError={session.failure !== null || Boolean(shown && !QUIET.has(shown.code))}
            message={text ? (session.failure ? `${text.title}. ${text.help}${session.failure.detail && ` (${session.failure.detail})`}` : text.title) : null}
            onRun={() => plan && work.run(plan, docs)} onCancel={work.cancel}>
            {manifest.pageMode === 'pick' && (
              <TextField label={t.whichPages} value={pickFieldText(session)} hint={t.pagesHint} error={pickProblem && t.problem[pickProblem.code].title} onChange={(value) => send({ type: 'pick-text', text: value })} />
            )}
            {Panel && <Panel options={options} set={set} lang={lang} docs={docs} send={send} pickPicture={pickPicture} pickCertificate={pickCertificate} />}
            {manifest.nameable && outputs <= 1 && docs.length > 0 && <TextField label={t.fileName} value={outName ?? firstName(plan) ?? defaultName(docs, w.suffix)} onChange={(name) => send({ type: 'name', name })} />}
          </SidePanel>
        </div>
      )}
    </main>
  );
}
