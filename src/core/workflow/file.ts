import { Problem } from '../errors.ts';
import { safeName } from '../fileNames.ts';
import type { StepRule } from '../tool.ts';
import { hideSecrets, isPicture, type FindTool } from './steps.ts';
import { MAX_NAME, MAX_STEPS, type Step, type Workflow } from './workflow.ts';

/** Reads and writes the file of a workflow. The file can come from anybody, so nothing in it is trusted. */

const FORMAT = 'ownpdf-workflow';
const VERSION = 1;
const MAX_TEXT = 1000;
const MAX_NUMBER = 1_000_000;

export const workflowFileName = (name: string): string => `${safeName(name, 'workflow')}.workflow.json`;

export const writeWorkflow = ({ name, steps }: Workflow, find: FindTool): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, name, steps: steps.map((step) => hideSecrets(step, find)) }, null, 2);

const broken = (detail: string): Problem => new Problem('workflow-broken', detail);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, longest = MAX_TEXT): value is string => typeof value === 'string' && value.length <= longest;
const isLength = (value: unknown): boolean => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 10_000;

const PICTURE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const readPicture = (value: unknown): unknown => {
  if (!isPicture(value) || typeof value.src !== 'string' || !PICTURE.test(value.src) || !isLength(value.width) || !isLength(value.height)) throw broken('picture');
  return { asset: 'picture', src: value.src, width: value.width, height: value.height };
};

/** A setting must look like its default. A setting with a fixed list must be from that list. */
function readOption(name: string, value: unknown, usual: unknown, { choices }: StepRule): unknown {
  const list = choices?.[name];
  const known = (item: unknown): boolean => list!.some((choice) => choice === item);
  if (value === null && usual === null) return null;
  if (Array.isArray(value)) {
    if (!list || usual !== null || !value.every(known)) throw broken(name);
    return [...new Set(value)];
  }
  if (list) {
    if (!known(value)) throw broken(name);
    return value;
  }
  if (usual === null) return readPicture(value);
  if (typeof value !== typeof usual) throw broken(name);
  if (typeof value === 'number' && !(Number.isFinite(value) && Math.abs(value) <= MAX_NUMBER)) throw broken(name);
  if (typeof value === 'string' && !isText(value)) throw broken(name);
  if (typeof usual === 'string' && usual.startsWith('#') && !/^#[0-9a-f]{6}$/i.test(value as string)) throw broken(name);
  return value;
}

function readStep(value: unknown, find: FindTool): Step {
  if (!isRecord(value) || !isText(value.tool, 40)) throw broken('step');
  const tool = find(value.tool);
  const rule = tool?.manifest.step;
  if (!tool || !rule) throw new Problem('step-unknown', value.tool);
  const { options, pages, turn } = value;
  if (!isRecord(options) || !isText(pages) || (turn !== 0 && turn !== 90 && turn !== 180 && turn !== 270)) throw broken(value.tool);
  // A setting that the file does not have gets its usual value. A setting that the tool does not have is left out.
  const usual = { ...tool.defaults, ...rule.start };
  const read = Object.entries(tool.defaults).map(([name, first]) => [name, Object.hasOwn(options, name) ? readOption(name, options[name], first, rule) : (usual as Record<string, unknown>)[name]]);
  return hideSecrets({ tool: value.tool, options: Object.fromEntries(read) as object, pages, turn }, find);
}

/** Checks the parts of a workflow, from a file or from the store of the browser. */
export function readParts(value: unknown, find: FindTool): Omit<Workflow, 'id'> {
  if (!isRecord(value) || !isText(value.name, MAX_NAME) || !value.name.trim() || !Array.isArray(value.steps)) throw broken('name');
  if (!value.steps.length || value.steps.length > MAX_STEPS) throw broken('steps');
  return { name: value.name, steps: value.steps.map((step) => readStep(step, find)) };
}

/** The workflows from the store of the browser. One that this version cannot read stays in the store and is not shown. */
export function readStored(values: unknown[], find: FindTool): Workflow[] {
  return values.flatMap((value) => {
    try {
      const parts = readParts(value, find);
      const { id } = value as { id?: unknown };
      return typeof id === 'string' ? [{ id, ...parts }] : [];
    } catch (error) {
      if (error instanceof Problem) return [];
      throw error;
    }
  });
}

export function readWorkflow(text: string, find: FindTool): Omit<Workflow, 'id'> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw broken('json');
  }
  if (!isRecord(value) || value.format !== FORMAT) throw broken('format');
  if (value.version !== VERSION) throw broken('version');
  return readParts(value, find);
}
