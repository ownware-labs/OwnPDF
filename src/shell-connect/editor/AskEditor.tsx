import { PLACE_KINDS } from '../../core/marks.ts';
import { dressed, type AskOptions } from '../../core/request/ask.ts';
import type { MarkTool } from '../../core/tool.ts';
import { askWords } from '../../i18n/request.ts';
import { MarksEditor } from './MarksEditor.tsx';
import type { EditorProps } from './props.ts';

const TOOLS = PLACE_KINDS.map((kind): MarkTool => `place-${kind}`);

/** The sender puts places on the pages in the same way as any other mark. */
export function AskEditor(props: EditorProps<AskOptions>) {
  const words = askWords(props.lang);
  return <MarksEditor {...props} tools={TOOLS} dress={(mark) => (mark.kind === 'place' ? dressed(mark, props.options.people, words) : mark)} />;
}
