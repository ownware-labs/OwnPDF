import type { CropOptions } from '../../core/cropping.ts';
import type { EditState } from '../../core/editing.ts';
import type { FillOptions } from '../../core/forms.ts';
import type { Editor } from '../../core/tool.ts';
import { CropEditor } from './CropEditor.tsx';
import { FormEditor } from './FormEditor.tsx';
import { MarksEditor } from './MarksEditor.tsx';
import type { EditorProps } from './props.ts';

/** Opens the editor that the manifest of the tool names. The options of that tool then have the type that the editor needs. */
export default function EditorView({ editor, ...props }: EditorProps<object> & { editor: Editor }) {
  const key = props.doc.id;
  switch (editor.kind) {
    case 'marks': return <MarksEditor key={key} {...(props as EditorProps<EditState>)} tools={editor.tools} />;
    case 'crop': return <CropEditor key={key} {...(props as EditorProps<CropOptions>)} />;
    case 'form': return <FormEditor key={key} {...(props as EditorProps<FillOptions>)} />;
  }
}
