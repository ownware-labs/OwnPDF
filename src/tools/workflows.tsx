import { LANGS, type Lang, type ToolLogic, type ToolWords } from '../core/tool.ts';
import { chainLogic, type RunOptions } from '../core/workflow/chain.ts';
import type { Step, Workflow } from '../core/workflow/workflow.ts';
import { WORKFLOW_WORDS } from '../i18n/workflow.ts';
import type { PanelProps, ToolDef } from '../shell/toolDef.ts';
import { logicById, toolById } from './registry.ts';
import { SavedIcon } from './workflow/Icon.tsx';

/** Shows the steps, and the settings of those that need a password at each run. */
function RunPanel({ steps, options, set, ...rest }: PanelProps<RunOptions> & { steps: Step[] }) {
  const t = WORKFLOW_WORDS[rest.lang];
  return (
    <>
      <h3 className="part">{t.steps}</h3>
      <ol className="run-steps">
        {steps.map((step, i) => {
          const { words, Panel } = toolById(step.tool)!;
          const own = options.steps[i];
          return (
            <li key={i}>
              <span>{words[rest.lang].name}{step.pages && <small>{t.pages}: {step.pages}</small>}</span>
              {own && Panel && <Panel {...rest} options={own} set={(patch) => set({ steps: { ...options.steps, [i]: { ...own, ...patch } } })} />}
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Makes a tool from a saved workflow. Null: this version of OwnPDF does not know one of its steps. */
export function workflowTool(workflow: Workflow): ToolDef | null {
  const logic = chainLogic(workflow, logicById);
  if (!logic) return null;
  const [first, last] = [toolById(workflow.steps[0]!.tool)!, toolById(workflow.steps.at(-1)!.tool)!];
  const words = Object.fromEntries(LANGS.map((lang): [Lang, ToolWords] => {
    const t = WORKFLOW_WORDS[lang];
    return [lang, { name: workflow.name, keywords: '', start: first.words[lang].start, done: t.done, suffix: last.words[lang].suffix, action: () => t.run }];
  })) as Record<Lang, ToolWords>;
  const Panel = (props: PanelProps<object>) => <RunPanel {...(props as unknown as PanelProps<RunOptions>)} steps={workflow.steps} />;
  return { logic: logic as unknown as ToolLogic<object>, words, Icon: SavedIcon, Panel };
}
