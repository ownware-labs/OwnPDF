import { newRedactOptions, planRedact, type RedactOptions } from '../../core/redact/options.ts';
import type { ToolLogic } from '../../core/tool.ts';

export const redact: ToolLogic<RedactOptions> = {
  manifest: { id: 'redact', category: 'protect', order: 3, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true, editor: { kind: 'redact' } },
  defaults: newRedactOptions(),
  plan: planRedact,
};
