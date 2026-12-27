import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOOLS } from '../src/tools/registry.ts';

/** The documents that people read. Plans are history and stay as they were. */
const DOCS = ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md', 'docs/GUIDE.md', 'docs/FEATURES.md', 'docs/ARCHITECTURE.md', 'docs/RELEASING.md'];
const read = (path: string) => readFileSync(path, 'utf8');
const headings = (text: string) => [...text.matchAll(/^#+ (.+)$/gm)].map((match) => match[1]!.trim());
/** The address that GitHub gives to a heading. */
const anchor = (heading: string) => heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replaceAll(' ', '-');

describe('the documents', () => {
  it('explain every tool in the user guide', () => {
    const known = headings(read('docs/GUIDE.md'));
    expect(TOOLS.map((tool) => tool.words.en.name).filter((name) => !known.includes(name))).toEqual([]);
  });

  it.each(DOCS)('%s has no dead link', (doc) => {
    const text = read(doc);
    const links = [...text.matchAll(/\]\(([^)\s]+)\)|src="([^"]+)"/g)].map((match) => (match[1] ?? match[2])!).filter((link) => !/^[a-z]+:/.test(link));
    const dead = links.filter((link) => {
      const [path, place] = link.split('#');
      const target = path ? join(dirname(doc), path) : doc;
      return !existsSync(target) || (place && !headings(read(target)).map(anchor).includes(place));
    });
    expect(dead).toEqual([]);
  });
});
