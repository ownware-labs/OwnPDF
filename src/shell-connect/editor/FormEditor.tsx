import { useEffect, useEffectEvent, type CSSProperties } from 'react';
import { answerOf, type Answer, type FillOptions, type FormField } from '../../core/forms.ts';
import { view } from '../../engines/viewClient.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import type { EditorProps } from './props.ts';
import { Stage } from './Stage.tsx';

/** Real input fields over the page, at the places where the form has them. */
export function FormEditor({ lang, doc, options, set }: EditorProps<FillOptions>) {
  const { page, fields, answers } = options;
  const facts = doc.pages[page - 1]!;
  const found = useEffectEvent((list: FormField[]) => set({ fields: list, page: list[0]?.page ?? 1 }));
  useEffect(() => {
    let live = true;
    // A form that cannot be read counts as a file without fields, and the panel says so.
    void view.fields(doc.id).catch(() => []).then((list) => { if (live) found(list); });
    return () => { live = false; };
  }, [doc.id]);
  return (
    <div className="editor">
      <Stage lang={lang} doc={doc} page={page} onPage={(next) => set({ page: next })}>
        {(scale) => (
          <div className="surface form">
            {fields?.filter((field) => field.page === page).map((field) => (
              <FieldInput key={field.key} field={field} answer={answerOf(field, answers)} none={EDITOR_WORDS[lang].noAnswer} onAnswer={(answer) => set({ answers: { ...answers, [field.name]: answer } })}
                style={{ left: `${(field.x / facts.width) * 100}%`, top: `${(field.y / facts.height) * 100}%`, width: field.width * scale, height: field.height * scale, fontSize: Math.min(12, Math.max(6, field.multiline ? 11 : field.height * 0.62)) * scale }} />
            ))}
          </div>
        )}
      </Stage>
    </div>
  );
}

function FieldInput({ field, answer, none, style, onAnswer }: { field: FormField; answer: Answer; none: string; style: CSSProperties; onAnswer: (answer: Answer) => void }) {
  const common = { style, disabled: field.readOnly, 'aria-label': field.label, title: field.label, 'aria-required': field.required || undefined, className: 'answer' };
  switch (field.type) {
    case 'check': return <input {...common} type="checkbox" checked={answer === true} onChange={(event) => onAnswer(event.target.checked)} />;
    case 'radio': return <input {...common} type="radio" name={field.name} checked={answer === field.index} aria-label={`${field.label} ${field.index + 1}`} onChange={() => onAnswer(field.index)} />;
    case 'choice': {
      const text = String(answer);
      if (field.open) {
        const list = `choices-${field.key}`;
        return <><input {...common} type="text" list={list} value={text} onChange={(event) => onAnswer(event.target.value)} /><datalist id={list}>{field.options.map((option) => <option key={option} value={option} />)}</datalist></>;
      }
      return (
        <select {...common} value={text} onChange={(event) => onAnswer(event.target.value)}>
          {!field.options.includes('') && <option value="">{none}</option>}
          {field.options.map((option, i) => <option key={i} value={option}>{option}</option>)}
        </select>
      );
    }
    case 'list': return (
      <select {...common} multiple value={answer as string[]} onChange={(event) => {
        const lines = [...event.target.selectedOptions].map((option) => option.value);
        onAnswer(field.open ? lines : lines.slice(-1));
      }}>{field.options.map((option, i) => <option key={i} value={option}>{option}</option>)}</select>
    );
    case 'text': return field.multiline
      ? <textarea {...common} value={String(answer)} onChange={(event) => onAnswer(event.target.value)} />
      : <input {...common} type={field.secret ? 'password' : 'text'} autoComplete="off" value={String(answer)} onChange={(event) => onAnswer(event.target.value)} />;
  }
}
