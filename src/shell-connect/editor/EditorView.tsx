import type { CropOptions } from '../../core/cropping.ts';
import type { EditState } from '../../core/editing.ts';
import type { FillOptions } from '../../core/forms.ts';
import type { Editor } from '../../core/tool.ts';
import type { CompareOptions } from '../../core/compare/options.ts';
import type { TextEditOptions } from '../../core/edit/options.ts';
import type { RedactOptions } from '../../core/redact/options.ts';
import type { AnswerOptions } from '../../core/request/answer.ts';
import type { AskOptions } from '../../core/request/ask.ts';
import type { SealOptions } from '../../core/sign/options.ts';
import { AnswerEditor } from './AnswerEditor.tsx';
import { AskEditor } from './AskEditor.tsx';
import { CompareEditor } from './CompareEditor.tsx';
import { CropEditor } from './CropEditor.tsx';
import { FormEditor } from './FormEditor.tsx';
import { MarksEditor } from './MarksEditor.tsx';
import type { EditorProps, PairProps } from './props.ts';
import { RedactEditor } from './RedactEditor.tsx';
import { SealEditor } from './SealEditor.tsx';
import { TextEditor } from './TextEditor.tsx';

/** Opens the editor that the manifest of the tool names. The options of that tool then have the type that the editor needs. */
export default function EditorView({ editor, docs, send, ...rest }: Omit<EditorProps<object>, 'doc'> & PairProps<object> & { editor: Editor }) {
  if (editor.kind === 'compare') return <CompareEditor key={docs.map((doc) => doc.id).join()} {...({ ...rest, docs, send } as PairProps<CompareOptions>)} />;
  const props = { ...rest, doc: docs[0]! };
  const key = props.doc.id;
  switch (editor.kind) {
    case 'marks': return <MarksEditor key={key} {...(props as EditorProps<EditState>)} tools={editor.tools} />;
    case 'text': return <TextEditor key={key} {...(props as EditorProps<TextEditOptions>)} />;
    case 'redact': return <RedactEditor key={key} {...(props as EditorProps<RedactOptions>)} />;
    case 'crop': return <CropEditor key={key} {...(props as EditorProps<CropOptions>)} />;
    case 'seal': return <SealEditor key={key} {...(props as EditorProps<SealOptions>)} />;
    case 'ask': return <AskEditor key={key} {...(props as EditorProps<AskOptions>)} />;
    case 'answer': return <AnswerEditor key={key} {...(props as EditorProps<AnswerOptions>)} />;
    case 'form': return <FormEditor key={key} {...(props as EditorProps<FillOptions>)} />;
  }
}
