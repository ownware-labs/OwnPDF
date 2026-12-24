import type { Run } from '../layout/lines.ts';
import type { Paragraph } from '../layout/paragraphs.ts';
import type { Block, Table } from '../layout/story.ts';
import { gridOf } from './text.ts';

/** Writes a document as Markdown, with the table form that GitHub uses. */

const escaped = (text: string): string => text.replaceAll('\t', ' ').replaceAll(/[\\`*_[\]<>|]/g, '\\$&');
/** Signs that mean something only at the start of a line. */
const startEscaped = (text: string): string => text.replace(/^(\s*)([#+-]|\d+(?=[.)]\s))/, (_, space: string, sign: string) => (/\d/.test(sign) ? `${space}${sign}\\` : `${space}\\${sign}`));

/** Marks must touch the word, so spaces go outside. */
function wrapped(text: string, mark: string): string {
  const [, before = '', inner = '', after = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  return inner ? `${before}${mark}${inner}${mark}${after}` : text;
}

function runsText(runs: Run[], plainStyle: boolean): string {
  return runs.map(({ text, style, url, raise }) => {
    const own = raise && !plainStyle ? `<${raise === 'up' ? 'sup' : 'sub'}>${escaped(text)}</${raise === 'up' ? 'sup' : 'sub'}>` : escaped(text);
    const styled = plainStyle ? own : wrapped(wrapped(own, style.italic ? '*' : ''), style.bold ? '**' : '');
    return url ? `[${styled.trim()}](<${url.replaceAll(/[<>\s]/g, encodeURIComponent)}>)${/\s$/.test(styled) ? ' ' : ''}` : styled;
  }).join('').replaceAll('****', '');
}

function item(paragraph: Paragraph): string {
  const { marker, depth, runs } = paragraph;
  const text = runsText(runs, false);
  if (!marker) return startEscaped(text);
  const number = /\d+/.exec(marker.text)?.[0];
  // Markdown knows only numbers. A letter stays in the text of the item.
  const sign = !marker.ordered ? '-' : number ? `${number}.` : `- ${marker.text}`;
  return `${'    '.repeat(depth)}${sign} ${text}`;
}

function table(value: Table): string {
  const rows = gridOf(value, (paragraphs) => paragraphs.map((paragraph) => (paragraph.marker ? `${escaped(paragraph.marker.text)} ` : '') + runsText(paragraph.runs, false)).join('<br>'));
  const line = (row: string[]) => `| ${row.join(' | ')} |`;
  return [line(rows[0]!), line(rows[0]!.map(() => '---')), ...rows.slice(1).map(line)].join('\n');
}

export function markdown(blocks: Block[]): string {
  let [out, listed] = ['', false];
  for (const block of blocks) {
    if (block.kind === 'picture') continue;
    const inList = block.kind === 'paragraph' && block.paragraph.marker !== null;
    const text = block.kind === 'table' ? table(block.table) : block.paragraph.heading ? `${'#'.repeat(block.paragraph.heading)} ${runsText(block.paragraph.runs, true).trim()}` : item(block.paragraph);
    out += `${out ? (inList && listed ? '\n' : '\n\n') : ''}${text}`;
    listed = inList;
  }
  return out ? `${out}\n` : '';
}
