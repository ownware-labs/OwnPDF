import { useEffect, useRef, useState } from 'react';
import { printCopy } from '../core/print.ts';
import { sessionDocs } from '../core/session.ts';
import type { Lang } from '../core/tool.ts';
import type { Doc } from '../core/types.ts';
import { shell } from '../engines/device.ts';
import { startJob } from '../engines/jobClient.ts';
import { jobFile } from '../engines/jobFile.ts';
import { Reader } from '../engines/reader.ts';
import { printFile } from '../engines/saveFile.ts';
import { view } from '../engines/viewClient.ts';
import type { Words } from '../i18n/words.ts';
import { ReaderBar, type ReaderAct, type ReaderState } from '../shell/ReaderBar.tsx';
import { ToolHead } from '../shell/ToolBars.tsx';
import type { ToolDef } from '../shell/toolDef.ts';
import { FilesMat } from './MatTiles.tsx';
import { StartMat } from './ToolPage.tsx';
import type { Work } from './useWork.ts';

interface Props { t: Words; lang: Lang; tool: ToolDef; work: Work; phone: boolean; over: boolean; onChoose: () => void }
type Sheet = { url: string; width: number; height: number };

/** The Android app prints the PDF itself, not pictures of its pages. */
async function printInApp(doc: Doc, signal: AbortSignal): Promise<void> {
  const plan = printCopy(doc);
  const job = plan && startJob({ type: 'run', plan, files: [jobFile(doc)], pictures: [], keys: [], home: document.baseURI }, () => {});
  signal.addEventListener('abort', () => job?.cancel());
  const out = await job?.result;
  if (!signal.aborted) await printFile(doc.name, out?.files[0]?.blob ?? view.source(doc.id)!.blob);
}

export default function ReaderPage(props: Props) {
  const { t, lang, tool, work, over, onChoose } = props;
  const docs = sessionDocs(work.session);
  const doc = docs[0];
  return (
    <main className="wrap wide">
      <ToolHead t={t} title={doc?.name ?? tool.words[lang].name} count={doc ? t.countPages(doc.pages.length) : null} views={['pages']} view="pages" canSort={false} addLabel={t.replaceFile} busy={false} onView={() => {}} onSort={() => {}} onAdd={onChoose} />
      {doc ? <OpenReader key={doc.id} t={t} lang={lang} doc={doc} />
        : work.session.files.length ? <FilesMat {...props} manifest={tool.logic.manifest} docs={docs} marks={null} />
          : <StartMat t={t} title={tool.words[lang].start} over={over} onChoose={onChoose} />}
    </main>
  );
}

function OpenReader({ t, lang, doc }: { t: Words; lang: Lang; doc: Doc }) {
  const box = useRef<HTMLDivElement>(null);
  const reader = useRef<Reader | null>(null);
  const printing = useRef<AbortController | null>(null);
  const [state, setState] = useState<ReaderState>({ page: 1, pages: doc.pages.length, zoom: 1, matches: null, canPrint: doc.printable, printing: null });
  const [failed, setFailed] = useState(false);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const patch = (next: Partial<ReaderState>) => setState((old) => ({ ...old, ...next }));

  useEffect(() => {
    const element = box.current!;
    let live = true;
    const { blob, password } = view.source(doc.id)!;
    void blob.arrayBuffer().then((data) => {
      if (!live) return;
      const opened = new Reader(element, data, password, {
        page: (page, pages) => patch({ page, pages }), zoom: (zoom) => patch({ zoom }), matches: (current, total) => patch({ matches: { current, total } }),
      });
      reader.current = opened;
      opened.ready.catch(() => { if (live) setFailed(true); });
    });
    return () => {
      live = false;
      printing.current?.abort();
      reader.current?.close();
      reader.current = null;
    };
  }, [doc.id]);

  // Ctrl+F goes to our own search field: the browser search sees only the pages that are drawn.
  useEffect(() => {
    const focusFind = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f') return;
      event.preventDefault();
      document.querySelector<HTMLInputElement>('.reader-bar input[type=search]')?.focus();
    };
    addEventListener('keydown', focusFind);
    return () => removeEventListener('keydown', focusFind);
  }, []);

  useEffect(() => {
    if (!sheets.length) return;
    const printDone = () => setSheets([]);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`@page { size: ${sheets[0]!.width}pt ${sheets[0]!.height}pt; margin: 0 }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    let live = true;
    const pictures = [...document.querySelectorAll<HTMLImageElement>('.print-pages img')];
    void Promise.allSettled(pictures.map((picture) => picture.decode())).then(() => {
      if (live) window.print();
    });
    addEventListener('afterprint', printDone);
    return () => {
      live = false;
      removeEventListener('afterprint', printDone);
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((entry) => entry !== sheet);
      for (const { url } of sheets) URL.revokeObjectURL(url);
    };
  }, [sheets]);

  const print = async () => {
    const opened = reader.current;
    if (!opened) return;
    patch({ printing: 1 });
    const { signal } = (printing.current = new AbortController());
    try {
      if (shell) {
        await printInApp(doc, signal);
        return patch({ printing: null });
      }
      const made = await opened.pictures((page) => patch({ printing: page }), signal);
      if (signal.aborted) return made.forEach(({ url }) => URL.revokeObjectURL(url));
      setSheets(made);
    } catch {
      if (signal.aborted) return;
      setFailed(true);
    }
    patch({ printing: null });
  };
  const act = (name: ReaderAct) => {
    const opened = reader.current;
    if (!opened) return;
    switch (name) {
      case 'previous': return opened.step(-1);
      case 'next': return opened.step(1);
      case 'out': return opened.zoom(-1);
      case 'in': return opened.zoom(1);
      case 'width': return opened.fitWidth();
      case 'turn': return opened.turn();
      case 'find-next': return opened.findAgain(false);
      case 'find-previous': return opened.findAgain(true);
      case 'print': return void print();
    }
  };
  const find = (text: string) => {
    if (!text) patch({ matches: null });
    reader.current?.find(text);
  };
  return (
    <>
      <ReaderBar lang={lang} state={state} onAct={act} onPage={(page) => reader.current?.goTo(page)} onFind={find} />
      {failed && <p className="note" role="alert"><strong>{t.problem.damaged.title}.</strong> {t.problem.damaged.help}</p>}
      <div className="reader"><div className="reader-box" ref={box} tabIndex={0} aria-label={doc.name}><div className="pdfViewer" /></div></div>
      <div className="print-pages">{sheets.map((sheet) => <img key={sheet.url} src={sheet.url} alt="" style={{ width: `${sheet.width}pt`, height: `${sheet.height}pt` }} />)}</div>
    </>
  );
}
