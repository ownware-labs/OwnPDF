import { Component, Suspense, lazy, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ENDINGS, FILE_KINDS } from '../core/fileKinds.ts';
import type { Lang } from '../core/tool.ts';
import { HTML_LANG, WORDS, pickLang } from '../i18n/languages.ts';
import type { Words } from '../i18n/words.ts';
import { OfficeGate } from '../shell/OfficeGate.tsx';
import { TopBar } from '../shell/TopBar.tsx';
import { startOffline } from '../storage/offline.ts';
import { loadSettings, saveSettings } from '../storage/settings.ts';
import { toolById } from '../tools/registry.ts';
import { goTo, useFileDrop, useMedia, useRoute } from './hooks.ts';
import { HomePage } from './HomePage.tsx';
import { ResultPage } from './ResultPage.tsx';
import { ToolPage } from './ToolPage.tsx';
import { useOfficePack } from './useOfficePack.ts';
import { useWork } from './useWork.ts';

const ReaderPage = lazy(() => import('./ReaderPage.tsx'));

class ErrorScreen extends Component<{ t: Words; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    const { t, children } = this.props;
    if (!this.state.failed) return children;
    return <main className="wrap"><div className="bar"><h1>{t.errorTitle}</h1></div><p>{t.errorHelp}</p><p><button type="button" className="go" onClick={() => location.reload()}>{t.reload}</button></p></main>;
  }
}

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [query, setQuery] = useState('');
  const [offline, setOffline] = useState(false);
  const [update, setUpdate] = useState<(() => void) | null>(null);
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const phone = useMedia('(max-width: 780px)');
  const route = useRoute();
  const work = useWork();
  const office = useOfficePack(toolById(route)?.logic.manifest.needsOffice ?? false);
  const chooser = useRef<HTMLInputElement>(null);
  const entered = useRef<string | null>(null);

  const lang: Lang = settings.lang ?? pickLang(navigator.languages);
  const theme = settings.theme ?? (systemDark ? 'dark' : 'light');
  const t = WORDS[lang];
  const tool = toolById(route);
  const id = tool?.logic.manifest.id ?? null;
  const { session, addFiles, enter } = work;
  const over = useFileDrop((files) => { if (!session.job && !session.result) addFiles(files); });

  const change = (patch: Partial<typeof settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
  };
  const enterTool = (next: string | null) => {
    if (entered.current === next) return;
    entered.current = next;
    setQuery('');
    enter(toolById(next));
    scrollTo(0, 0);
  };
  const onRoute = useEffectEvent(enterTool);
  useLayoutEffect(() => onRoute(id), [id]);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang];
    document.documentElement.dataset.theme = theme;
    document.title = tool ? `${tool.words[lang].name} - OwnPDF` : 'OwnPDF';
  }, [lang, theme, tool]);
  useEffect(() => void startOffline({ ready: () => setOffline(true), update: (apply) => setUpdate(() => apply) }), []);

  const open = (next: string | null) => {
    enterTool(next);
    goTo(next);
  };
  const choose = () => chooser.current?.click();
  const search = (text: string) => {
    if (id) open(null);
    setQuery(text);
  };
  /** The results become the open files of the next tool. */
  const continueWith = (next: string) => {
    const outputs = (session.result?.files ?? []).flatMap((file) => work.output(file.id) ?? []);
    work.send({ type: 'clear' });
    open(next);
    addFiles(outputs.map(({ blob, name }) => new File([blob], name, { type: blob.type })), outputs.map(({ password }) => password ?? ''));
  };

  // After the browser's Back button, the session belongs to the old tool for a moment. Never show new tool, old settings.
  const page = session.tool !== id ? null : !tool ? <HomePage t={t} lang={lang} work={work} query={query} over={over} phone={phone} onChoose={choose} onOpen={open} />
    : id === 'read' ? <ReaderPage t={t} lang={lang} tool={tool} work={work} phone={phone} over={over} onChoose={choose} />
      : tool.logic.manifest.needsOffice && office.pack.kind !== 'ready' ? <OfficeGate t={t} title={tool.words[lang].name} pack={office.pack} waiting={office.waiting} onLoad={office.load} onCancel={office.cancel} onRestart={office.restart} />
      : session.result ? <ResultPage t={t} lang={lang} tool={tool} work={work} result={session.result} phone={phone} onNext={continueWith} onAgain={() => work.send({ type: 'clear' })} />
        : <ToolPage t={t} lang={lang} tool={tool} work={work} phone={phone} over={over} onChoose={choose} />;
  return (
    <ErrorScreen t={t}>
      <TopBar t={t} lang={lang} theme={theme} query={query} offline={offline} onQuery={search} onLang={(next) => change({ lang: next })} onTheme={(next) => change({ theme: next })} onHome={() => open(null)} />
      {update && <div className="wrap no-print"><p className="note update" role="status">{t.updateReady} <button type="button" className="plain" onClick={update}>{t.reload}</button></p></div>}
      <Suspense fallback={<main className="wrap"><p role="status">{t.opening}</p></main>}>{page}</Suspense>
      <input ref={chooser} type="file" hidden multiple={tool?.logic.manifest.maxFiles !== 1} aria-label={t.chooseFiles}
        accept={[...(tool?.logic.manifest.accepts ?? FILE_KINDS).map((kind) => ENDINGS[kind]), ...(tool?.logic.manifest.maxFiles === 1 ? [] : ['.zip'])].join(',')}
        onChange={(event) => { addFiles([...(event.target.files ?? [])]); event.target.value = ''; }} />
    </ErrorScreen>
  );
}
