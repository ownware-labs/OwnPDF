import { useEffect, useMemo, useRef, useState } from 'react';
import type { Picture } from '../core/marks.ts';
import { CATEGORIES, type Lang } from '../core/tool.ts';
import { changeDraft, draftChecks, draftOf, draftProblem, emptyDraft, fitsNext, type DraftAction } from '../core/workflow/draft.ts';
import { runId, type Workflow } from '../core/workflow/workflow.ts';
import { pictureData, readPicture } from '../engines/userPicture.ts';
import { WORKFLOW_WORDS } from '../i18n/workflow.ts';
import type { Words } from '../i18n/words.ts';
import { TextField } from '../shell/fields.tsx';
import { ToolButton } from '../shell/Home.tsx';
import { SidePanel } from '../shell/SidePanel.tsx';
import { SavedWorkflows, StepSettings, StepsMat } from '../shell/WorkflowDesk.tsx';
import { TOOLS, logicById, toolById } from '../tools/registry.ts';
import { SavedIcon } from '../tools/workflow/Icon.tsx';
import { PICTURES, chooseFile } from './chooseFile.ts';
import type { Workflows } from './useWorkflows.ts';

const WAITING = new Set(['step-missing', 'name-missing', 'pick-pages', 'write-text', 'pick-picture']);

/** Makes, changes and keeps workflows. */
export function WorkflowPage({ t, lang, workflows, onOpen }: { t: Words; lang: Lang; workflows: Workflows; onOpen: (id: string) => void }) {
  const w = WORKFLOW_WORDS[lang];
  const { list, draft: kept, setDraft, failure, setFailure } = workflows;
  const [removed, setRemoved] = useState<Workflow | null>(null);
  const main = useRef<HTMLElement>(null);
  // Without a saved workflow there is nothing to list, so the page starts with a new one.
  const draft = kept ?? (list?.length || removed ? null : emptyDraft);
  const isList = !draft;
  useEffect(() => main.current?.querySelector('h1')?.focus({ preventScroll: true }), [isList]);

  const checks = useMemo(() => (draft ? draftChecks(draft, logicById, lang) : []), [draft, lang]);
  const problem = draft && draftProblem(draft, checks);
  const act = (action: DraftAction) => {
    setFailure(null);
    setDraft((old) => changeDraft(old ?? emptyDraft, action));
  };
  const show = (next: typeof kept) => { setFailure(null); setRemoved(null); setDraft(next); };
  const open = () => chooseFile('.json,application/json', (file) => void workflows.importFile(file));
  const pickPicture = (done: (picture: Picture) => void) => chooseFile(PICTURES, (file) => {
    void workflows.attempt(async () => {
      const { blob, width, height } = await readPicture(file);
      done({ asset: 'picture', src: await pictureData(blob), width, height });
    });
  });
  const save = () => {
    if (!draft) return;
    void workflows.save(draft).then((id) => { if (id) onOpen(runId(id)); });
  };
  // The message waits for the store. Otherwise a page that closes at once would keep a "deleted" workflow, and a fast "Undo" could come first.
  const remove = (workflow: Workflow) => void workflows.remove(workflow.id).then((isGone) => { if (isGone) setRemoved(workflow); });
  const said = failure && t.problem[failure.code];
  const message = said && <p className="note" role="alert"><strong>{said.title}.</strong> {said.help}</p>;
  const openFile = <button type="button" className="plain" onClick={open}>{w.openFile}</button>;

  if (!draft) {
    return (
      <main className="wrap" ref={main}>
        <div className="bar">
          <h1 tabIndex={-1}>{w.title}</h1>
          <div className="bar-end">{openFile}<button type="button" className="plain" onClick={() => show(emptyDraft)}>{w.create}</button></div>
        </div>
        <p className="page-intro">{w.intro}</p>
        {message}
        {removed && <p className="note update" role="status">{w.removed(removed.name)} <button type="button" className="plain" onClick={() => { void workflows.put(removed); setRemoved(null); }}>{w.undo}</button></p>}
        <SavedWorkflows w={w} lang={lang} list={list ?? []} Icon={SavedIcon} toolOf={toolById} onRun={(id) => onOpen(runId(id))} onChange={(workflow) => show(draftOf(workflow))} onSave={workflows.exportFile} onRemove={remove} />
      </main>
    );
  }
  const step = draft.steps[draft.at];
  const tool = step && toolById(step.tool);
  const next = TOOLS.filter(({ logic }) => fitsNext(draft, logic.manifest, logicById));
  return (
    <main className="wrap" ref={main}>
      <div className="bar">
        <h1 tabIndex={-1}>{draft.id ? w.isOld : w.isNew}</h1>
        <div className="bar-end">{openFile}{Boolean(list?.length) && <button type="button" className="plain" onClick={() => show(null)}>{w.toList}</button>}</div>
      </div>
      {!draft.steps.length && <p className="page-intro">{w.intro}</p>}
      {message}
      <div className="work making">
        <div className="desk">
          <StepsMat t={t} w={w} lang={lang} steps={draft.steps} at={draft.at} checks={checks} toolOf={toolById}
            onOpen={(at) => act({ type: 'open', at })} onShift={(at, by) => act({ type: 'shift', at, by })} onRemove={(at) => act({ type: 'remove', at })} />
          <section className="next-step">
            <h2>{next.length ? (draft.steps.length ? w.next : w.first) : w.noNext}</h2>
            {CATEGORIES.map((category) => ({ category, tools: next.filter(({ logic }) => logic.manifest.category === category) })).filter(({ tools }) => tools.length).map(({ category, tools }) => (
              <section key={category} className="group">
                <h3>{t.category[category]}</h3>
                <ul className="tools">{tools.map((item) => <ToolButton key={item.logic.manifest.id} tool={item} lang={lang} onOpen={() => act({ type: 'add', tool: item.logic })} />)}</ul>
              </section>
            ))}
          </section>
        </div>
        <SidePanel t={t} action={w.save} disabled={problem !== null} job={null} isError={problem !== null && !WAITING.has(problem)} message={problem && t.problem[problem].title} onRun={save} onCancel={() => undefined}>
          {step && tool && (
            <StepSettings key={`${draft.at} ${step.tool}`} w={w} lang={lang} tool={tool} step={step} number={draft.at + 1} set={(patch) => act({ type: 'set', patch })} pickPicture={pickPicture}
              onPages={(pages) => act({ type: 'pages', pages })} onTurn={(turn) => act({ type: 'turn', turn })} />
          )}
          <div className="workflow-name"><TextField label={w.name} value={draft.name} placeholder={w.example} onChange={(name) => act({ type: 'name', name })} /></div>
        </SidePanel>
      </div>
    </main>
  );
}
