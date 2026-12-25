import { useCallback, useEffect, useState } from 'react';
import { Problem } from '../core/errors.ts';
import { finishDraft, type Draft } from '../core/workflow/draft.ts';
import { readParts, readWorkflow, workflowFileName, writeWorkflow } from '../core/workflow/file.ts';
import { picturesOf } from '../core/workflow/steps.ts';
import type { Workflow } from '../core/workflow/workflow.ts';
import { saveFile } from '../engines/saveFile.ts';
import { dataBlob, readPicture } from '../engines/userPicture.ts';
import { loadWorkflows, newWorkflowId, removeWorkflow, storeWorkflow } from '../storage/workflows.ts';
import { logicById } from '../tools/registry.ts';

const byName = (list: Workflow[]): Workflow[] => [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

/** Gives the stored workflows. One that this version cannot read stays in the store and is not shown. */
function readStored(values: unknown[]): Workflow[] {
  return values.flatMap((value) => {
    try {
      return [{ id: (value as Workflow).id, ...readParts(value, logicById) }];
    } catch (error) {
      if (error instanceof Problem) return [];
      throw error;
    }
  });
}

/** Joins the list on the screen to the store of the browser. "draft" is the workflow that somebody makes now: it survives a visit to another page. */
export function useWorkflows() {
  const [list, setList] = useState<Workflow[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failure, setFailure] = useState<Problem | null>(null);

  useEffect(() => void loadWorkflows().then((values) => setList(byName(readStored(values))), () => setList([])), []);

  /** Runs one step of the user's work and shows what goes wrong. True: it is done. */
  const attempt = useCallback(async (work: () => Promise<void>): Promise<boolean> => {
    setFailure(null);
    try {
      await work();
      return true;
    } catch (error) {
      setFailure(error instanceof Problem ? error : new Problem('job-failed', String(error)));
      return false;
    }
  }, []);
  /** Shows the workflow when it is stored. When the browser cannot store it, it lasts until the page closes, and a message says so. */
  const put = useCallback((workflow: Workflow) => attempt(async () => {
    await storeWorkflow(workflow).finally(() => setList((old) => byName([...(old ?? []).filter((item) => item.id !== workflow.id), workflow])));
  }), [attempt]);
  /** Null: the browser did not store it. */
  const save = useCallback(async (made: Draft): Promise<string | null> => {
    const workflow = finishDraft(made, made.id ?? newWorkflowId(), logicById);
    const stored = await put(workflow);
    setDraft(null);
    return stored ? workflow.id : null;
  }, [put]);
  const remove = useCallback((id: string) => attempt(async () => {
    await removeWorkflow(id).finally(() => setList((old) => (old ?? []).filter((item) => item.id !== id)));
  }), [attempt]);

  const exportFile = useCallback((workflow: Workflow) => saveFile(workflowFileName(workflow.name), new Blob([writeWorkflow(workflow, logicById)], { type: 'application/json' })), []);
  const importFile = useCallback((file: File) => attempt(async () => {
    const parts = readWorkflow(await file.text(), logicById);
    // The browser must be able to read each picture. A broken one would only show at the first run.
    for (const step of parts.steps) for (const { src } of picturesOf(step)) await readPicture(dataBlob(src)).catch(() => { throw new Problem('workflow-broken', 'picture'); });
    setDraft(null);
    if (!(await put({ id: newWorkflowId(), ...parts }))) throw new Problem('storage-blocked');
  }), [attempt, put]);

  return { list, draft, setDraft, failure, setFailure, attempt, put, save, remove, exportFile, importFile };
}

export type Workflows = ReturnType<typeof useWorkflows>;
