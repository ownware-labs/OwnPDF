import type { ComponentType, ReactNode } from 'react';
import type { ProblemCode } from '../core/errors.ts';
import type { Turn } from '../core/geometry.ts';
import { matScale } from '../core/scale.ts';
import type { Lang } from '../core/tool.ts';
import { asksForPages } from '../core/workflow/steps.ts';
import type { Step, Workflow } from '../core/workflow/workflow.ts';
import type { WorkflowWords } from '../i18n/workflow.ts';
import type { Words } from '../i18n/words.ts';
import { SelectField, TextField } from './fields.tsx';
import { Glyph } from './glyphs.tsx';
import { Mat } from './Mat.tsx';
import type { PanelProps, ToolDef } from './toolDef.ts';

/** The parts of the page that makes workflows. */

type Tools = (id: string) => ToolDef | null;
const SCALE = matScale([], 30, 200);

/** The steps lie on the mat in the order in which they run. */
export function StepsMat({ t, w, lang, steps, at, checks, toolOf, onOpen, onShift, onRemove }: {
  t: Words; w: WorkflowWords; lang: Lang; steps: Step[]; at: number; checks: (ProblemCode | null)[]; toolOf: Tools;
  onOpen: (at: number) => void; onShift: (at: number, by: -1 | 1) => void; onRemove: (at: number) => void;
}) {
  if (!steps.length) return <Mat scale={SCALE} className="start steps-mat"><div className="start-copy"><p className="lead">{w.empty}</p><p>{w.firstHelp}</p></div></Mat>;
  return (
    <Mat scale={SCALE} className="steps-mat">
      <ol className="steps">
        {steps.map((step, i) => {
          const { words, Icon } = toolOf(step.tool)!;
          const { name } = words[lang];
          const problem = checks[i];
          return (
            <li key={i}>
              <button type="button" className="step" aria-pressed={i === at} onClick={() => onOpen(i)}>
                <b className="pos">{i + 1}</b><Icon /><span className="name">{name}{problem && <small>{t.problem[problem].title}</small>}</span>
              </button>
              <div className="acts">
                <button type="button" disabled={!i} aria-label={w.about(t.moveEarlier, name)} title={t.moveEarlier} onClick={() => onShift(i, -1)}><Glyph name="left" /></button>
                <button type="button" disabled={i === steps.length - 1} aria-label={w.about(t.moveLater, name)} title={t.moveLater} onClick={() => onShift(i, 1)}><Glyph name="right" /></button>
                <button type="button" aria-label={w.about(t.remove, name)} title={t.remove} onClick={() => onRemove(i)}><Glyph name="close" /></button>
              </div>
            </li>
          );
        })}
      </ol>
    </Mat>
  );
}

const TURNS: [Turn, 'right' | 'half' | 'left'][] = [[90, 'right'], [180, 'half'], [270, 'left']];

/** The settings of one step. Page numbers take the place of the pages that the user otherwise selects on the mat. */
export function StepSettings({ w, lang, tool, step, number, onPages, onTurn, ...panel }: {
  w: WorkflowWords; lang: Lang; tool: ToolDef; step: Step; number: number; onPages: (pages: string) => void; onTurn: (turn: Turn) => void;
} & Pick<PanelProps<object>, 'set' | 'pickPicture'>) {
  const { logic: { manifest }, Panel, words } = tool;
  const turns = manifest.pageMode === 'turn';
  const none = () => undefined;
  return (
    <>
      <h3 className="part">{w.step(number, words[lang].name)}</h3>
      {turns && <SelectField label={w.turn} value={step.turn} options={TURNS.map(([value, name]) => ({ value, text: w[name] }))} onChange={onTurn} />}
      {asksForPages(manifest) && <TextField label={w.pages} value={step.pages} hint={turns ? w.allHint : w.pagesHint} onChange={onPages} />}
      {Panel && !turns ? <Panel {...panel} step options={step.options} lang={lang} docs={[]} send={none} pickCertificate={none} /> : !asksForPages(manifest) && <p className="help">{w.noSettings}</p>}
    </>
  );
}

export function SavedWorkflows({ w, lang, list, Icon, toolOf, onRun, onChange, onSave, onRemove }: {
  w: WorkflowWords; lang: Lang; list: Workflow[]; Icon: ComponentType; toolOf: Tools; onRun: (id: string) => void; onChange: (workflow: Workflow) => void; onSave: (workflow: Workflow) => void; onRemove: (workflow: Workflow) => void;
}) {
  const act = (text: string, name: string, run: () => void): ReactNode => <button type="button" className="plain" aria-label={w.about(text, name)} onClick={run}>{text}</button>;
  return (
    <ul className="saved">
      {list.map((workflow) => (
        <li key={workflow.id}>
          <button type="button" className="tool" onClick={() => onRun(workflow.id)}><Icon /><span>{workflow.name}<small>{workflow.steps.map((step) => toolOf(step.tool)?.words[lang].name).join(', ')}</small></span></button>
          <div className="saved-acts">{act(w.change, workflow.name, () => onChange(workflow))}{act(w.saveFile, workflow.name, () => onSave(workflow))}{act(w.remove, workflow.name, () => onRemove(workflow))}</div>
        </li>
      ))}
    </ul>
  );
}
