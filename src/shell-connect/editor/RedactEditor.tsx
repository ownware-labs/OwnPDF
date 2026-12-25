import { useEffect, useEffectEvent, useState } from 'react';
import { markFound, searchPage, wordMarks, type PageFinds, type RedactOptions } from '../../core/redact/options.ts';
import type { Ask } from '../../core/redact/search.ts';
import type { Letter } from '../../core/layout/page.ts';
import type { Unit } from '../../core/marks.ts';
import type { MarkTool } from '../../core/tool.ts';
import { view } from '../../engines/viewClient.ts';
import { MarksEditor } from './MarksEditor.tsx';
import type { EditorProps } from './props.ts';

const TOOLS: MarkTool[] = ['words', 'area'];

/** The marks editor, with the letters of the page below the pointer, and with the search of the panel. */
export function RedactEditor(props: EditorProps<RedactOptions>) {
  const { doc, options, set } = props;
  const { page, ask } = options;
  const facts = doc.pages[page - 1]!;
  const [known, setKnown] = useState<{ page: number; letters: Letter[] } | null>(null);
  useEffect(() => {
    let live = true;
    // Without the letters, a drag marks a plain area.
    void view.letters(doc.id, page).catch(() => []).then((letters) => { if (live) setKnown({ page, letters }); });
    return () => { live = false; };
  }, [doc.id, page]);

  const show = useEffectEvent((finds: PageFinds[]) => set(markFound(options, finds, doc.pages)));
  const pages = doc.pages.length;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    const search = async (wanted: Ask) => {
      const finds: PageFinds[] = [];
      for (let number = 1; live && number <= pages; number += 1) finds.push(searchPage(await view.letters(doc.id, number).catch(() => []), wanted));
      if (live) show(finds);
    };
    void search(ask);
    return () => { live = false; };
  }, [ask, doc.id, pages]);

  const snap = (from: Unit, to: Unit) => (known?.page === page
    ? wordMarks(page, facts, known.letters, from, to)
    : view.letters(doc.id, page).catch(() => []).then((letters) => wordMarks(page, facts, letters, from, to)));
  return <MarksEditor {...props} tools={TOOLS} snap={snap} />;
}
