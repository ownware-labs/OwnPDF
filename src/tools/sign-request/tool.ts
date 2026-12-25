import { answerName, newAnswers, planAnswer, requestOf, type AnswerOptions } from '../../core/request/answer.ts';
import type { ToolLogic } from '../../core/tool.ts';
import { REQUEST_WORDS } from '../../i18n/request.ts';

export const signRequest: ToolLogic<AnswerOptions> = {
  manifest: { id: 'sign-request', category: 'protect', order: 7, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true, editor: { kind: 'answer' } },
  defaults: newAnswers(),
  plan: (input) => planAnswer(input, REQUEST_WORDS[input.lang].partly),
  outputName: (docs, suffix, lang) => {
    const request = requestOf(docs[0]);
    return request && answerName(request, suffix, REQUEST_WORDS[lang].partly);
  },
};
