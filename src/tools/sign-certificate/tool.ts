import { newSealOptions, planSeal, type SealOptions } from '../../core/sign/options.ts';
import type { ToolLogic } from '../../core/tool.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';

export const signCertificate: ToolLogic<SealOptions> = {
  manifest: { id: 'sign-certificate', category: 'protect', order: 5, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true, editor: { kind: 'seal' }, keeps: ['certificate'] },
  defaults: newSealOptions(),
  plan: (input) => planSeal(input, EDITOR_WORDS[input.lang].seal.look),
};
