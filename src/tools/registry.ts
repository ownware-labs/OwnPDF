import { CATEGORIES, type ToolLogic } from '../core/tool.ts';
import type { ToolDef } from '../shell/toolDef.ts';

/** Every folder in src/tools with an index.ts is a tool. A new tool needs no other change. */
const found = import.meta.glob<ToolDef>('./*/index.ts', { eager: true, import: 'default' });

export const TOOLS: ToolDef[] = Object.values(found).sort((a, b) => {
  const [x, y] = [a.logic.manifest, b.logic.manifest];
  return CATEGORIES.indexOf(x.category) - CATEGORIES.indexOf(y.category) || x.order - y.order;
});

export const toolById = (id: string | null): ToolDef | null => TOOLS.find((tool) => tool.logic.manifest.id === id) ?? null;
export const logicById = (id: string): ToolLogic<object> | null => toolById(id)?.logic ?? null;
