import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { annotations, colorsAt, expectSound, tags } from '../check.ts';
import { archiveFaults } from '../pdfa.ts';
import { qpdf } from '../qpdf.ts';
import { expect, pdf, test } from './app.ts';

/** Set KEEP_PDFA to a folder to keep the files for veraPDF. */
const keep = (name: string, level: string, bytes: Uint8Array): void => {
  const folder = process.env.KEEP_PDFA;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}-${level}.pdf`), bytes);
};

const SAMPLES: [string, number][] = [['small', 5], ['chinese', 2], ['chinese-no-font', 1], ['mixed', 4], ['form', 2], ['questions', 2], ['boxes', 5], ['shared', 3], ['heavy', 2], ['colours', 9], ['comments', 1], ['scanned', 3], ['contract-new', 3], ['long', 240]];

for (const [name, count] of SAMPLES) {
  test(`${name} follows the rules of PDF/A`, async ({ app }) => {
    await app.open('pdf-to-pdfa', pdf(name));
    await app.run('Make PDF/A');
    const { name: file, bytes } = await app.file();
    expect(file).toBe(`${name} PDF-A.pdf`);
    expect((await expectSound(bytes)).sizes).toHaveLength(count);
    expect(await archiveFaults(bytes, '2b')).toEqual([]);
    keep(name, '2b', bytes);
  });
}

test('text, title and look stay the same', async ({ app }) => {
  await app.open('pdf-to-pdfa', pdf('small'));
  await app.run('Make PDF/A');
  const { bytes } = await app.file();
  const facts = await expectSound(bytes);
  expect(tags(facts)).toEqual(['SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5']);
  expect(facts.title).toBe('SMALL title');
});

for (const level of ['2b', '2u', '3b'] as const) {
  test(`a file with scripts, an attached file and a lost font, level ${level}`, async ({ app }) => {
    await app.open('pdf-to-pdfa', pdf('risky'));
    await app.page.getByLabel(`PDF/A-${level}`).check();
    await app.run('Make PDF/A');
    await expect(app.page.getByText('Some pages became pictures')).toBeVisible();
    await expect(app.page.getByText('File: risky.pdf, Pages: 3')).toBeVisible();
    await expect(app.page.getByText('Attached files were left out')).toHaveCount(level === '3b' ? 0 : 1);
    const { bytes } = await app.file();
    keep('risky', level, bytes);
    const facts = await expectSound(bytes);
    expect(tags(facts)).toEqual(['RISKY-1', 'RISKY-2', 'RISKY-3', 'RISKY-4']);
    expect(facts.text[0]).toContain('Résumé with an own font');
    // Page 3 is a picture now. Its words can still be found.
    expect(facts.text[2]!.replace(/\s+/g, ' ')).toContain('LOSTFONT words');
    expect(await archiveFaults(bytes, level)).toEqual([]);
    expect((await annotations(bytes)).flat().map(({ type }) => type)).toEqual(['Link']);
    const spots: [number, number][] = [[0.14, 1 - 230 / 842]];
    expect(await colorsAt(bytes, 4, spots)).toEqual(await colorsAt(new Uint8Array(readFileSync(pdf('risky'))), 4, spots));
    const { text } = await qpdf({ 'in.pdf': bytes }, ['--list-attachments', 'in.pdf']);
    expect(text.includes('->')).toBe(level === '3b');
  });
}
