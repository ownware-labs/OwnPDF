import { newAsk, planAsk, type AskOptions } from '../../core/request/ask.ts';
import type { ToolLogic } from '../../core/tool.ts';
import { askWords } from '../../i18n/request.ts';

export const requestSignatures: ToolLogic<AskOptions> = {
  manifest: { id: 'request-signatures', category: 'protect', order: 6, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true, editor: { kind: 'ask' } },
  defaults: newAsk(),
  plan: (input) => planAsk(input, askWords(input.lang)),
};
