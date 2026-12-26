import { useEffect, useRef, useState } from 'react';
import { kindOfOwn } from '../core/fileKinds.ts';
import { matScale } from '../core/scale.ts';
import type { Result, ResultFile } from '../core/session.ts';
import { nextTools, type Lang } from '../core/tool.ts';
import type { FileFacts } from '../core/types.ts';
import { startJob, type RunningJob } from '../engines/jobClient.ts';
import { shell } from '../engines/device.ts';
import { saveFile, shareFiles } from '../engines/saveFile.ts';
import { view } from '../engines/viewClient.ts';
import type { Words } from '../i18n/words.ts';
import { Mat, Paper } from '../shell/Mat.tsx';
import { ResultPanel } from '../shell/ResultPanel.tsx';
import { ProgressBar } from '../shell/SidePanel.tsx';
import type { ToolDef } from '../shell/toolDef.ts';
import { TOOLS } from '../tools/registry.ts';
import { FileFace } from './PageThumb.tsx';
import type { Work } from './useWork.ts';

const PREVIEWS = 6;

export function ResultPage({ t, lang, tool, work, result, phone, onNext, onAgain }: {
  t: Words; lang: Lang; tool: ToolDef; work: Work; result: Result; phone: boolean; onNext: (id: string) => void; onAgain: () => void;
}) {
  const [zip, setZip] = useState<{ done: number; total: number } | null>(null);
  const [previews, setPreviews] = useState<{ id: string; facts: FileFacts }[]>([]);
  const zipJob = useRef<RunningJob | null>(null);
  const main = useRef<HTMLElement>(null);
  const { files, archive } = result;

  useEffect(() => {
    main.current?.querySelector('h1')?.focus({ preventScroll: true });
    scrollTo(0, 0);
    let live = true;
    void Promise.allSettled(files.slice(0, PREVIEWS).map(async ({ id }) => ({ id, facts: await view.open(id) }))).then((opened) => {
      if (live) setPreviews(opened.flatMap((entry) => (entry.status === 'fulfilled' && 'pages' in entry.value.facts ? [{ id: entry.value.id, facts: entry.value.facts }] : [])));
    });
    return () => {
      live = false;
      zipJob.current?.cancel();
    };
  }, [files]);

  const save = (file: ResultFile) => {
    const output = work.output(file.id);
    if (output) saveFile(output.name, output.blob);
  };
  const saveAll = () => {
    const job = startJob({ type: 'zip', files: files.flatMap((file) => work.output(file.id) ?? []) }, (done, total) => setZip({ done, total }));
    zipJob.current = job;
    setZip({ done: 0, total: files.length });
    job.result.then((out) => { if (out) saveFile(archive.replace(/\.pdf$/, '.zip'), out.files[0]!.blob); })
      .catch(() => work.send({ type: 'job-failed', code: 'out-of-memory', detail: '' }))
      .finally(() => setZip(null));
  };

  const share = () => void shareFiles(files.flatMap((file) => work.output(file.id) ?? []));

  const one = previews.length === 1;
  const scale = matScale(previews.map((entry) => entry.facts.pages[0]!), one && !phone ? 55 : 30, phone ? 200 : one ? 330 : 190);
  const kind = kindOfOwn(files[0]?.name ?? '');
  return (
    <main className="wrap" ref={main}>
      <div className="bar"><h1 tabIndex={-1}>{tool.words[lang].done}</h1></div>
      <div className="work">
        <Mat scale={scale} className="shown">
          <div className="previews land">
            {previews.map(({ id, facts }) => (
              <Paper key={id} page={facts.pages[0]!} turn={0} scale={scale} sheets={facts.pages.length}><FileFace fileId={id} facts={facts} page={1} width={facts.pages[0]!.width * scale.pxPerPoint} /></Paper>
            ))}
          </div>
          {files.length > PREVIEWS && <p className="more">{t.moreFiles(files.length - PREVIEWS)}</p>}
        </Mat>
        <ResultPanel t={t} lang={lang} result={result} next={nextTools(TOOLS, tool.logic.manifest.id, kind, files.length, 5)}
          zip={zip && <ProgressBar t={t} done={zip.done} total={zip.total} label={t.preparingZip} onCancel={() => zipJob.current?.cancel()} />}
          onDownload={save} onDownloadAll={saveAll} onShare={shell && share} onNext={onNext} onBack={() => work.send({ type: 'back-to-edit' })} onAgain={onAgain} />
      </div>
    </main>
  );
}
