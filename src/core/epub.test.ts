import { describe, expect, it } from 'vitest';
import { readBook } from './epub.ts';

const book = (extra: Record<string, string> = {}) => new Map(Object.entries({
  'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="x"/></rootfiles></container>',
  'OEBPS/book.opf': `<package><metadata><dc:title>Tea &amp; Rice</dc:title></metadata><manifest><item id="b" href="text/two.xhtml"/><item id="a" href="text/one%20a.xhtml"/><item id="p" href="p.png"/></manifest>
    <spine><itemref idref="a"/><itemref idref="b"/><itemref idref="lost"/></spine></package>`,
  'OEBPS/text/one a.xhtml': '<html><head><style>p{}</style></head><body><h1 id="top">One</h1><img alt="A &quot;cup&quot;" src="../p.png"/><a href="two.xhtml#x">next</a><script>run()</script></body></html>',
  'OEBPS/text/two.xhtml': '<html><body class="c"><p id=\'x\'>Two</p><svg viewBox="0 0 1 1"><image xlink:href="../p.png"/></svg><a href="https://example.org/">web</a><a href="one%20a.xhtml">back</a><img src="lost.png"/></body></html>',
  'OEBPS/p.png': '\u0001\u0002', ...extra,
}).map(([name, text]) => [name, new TextEncoder().encode(text)]));

describe('EPUB books', () => {
  it('joins the chapters in reading order, with pictures and links', () => {
    const result = readBook(book());
    const html = 'html' in result ? result.html : '';
    expect(html.indexOf('One')).toBeLessThan(html.indexOf('Two'));
    expect(html).toContain('<title>Tea &amp; Rice</title>');
    expect(html.match(/<img src="data:image\/png;base64,AQI="/g)).toHaveLength(2);
    expect(html).toContain('alt="A &quot;cup&quot;"');
    expect(html).toContain('href="#c1-x"');
    expect(html).toContain('id="c1-x"');
    expect(html).toContain('href="#c0"');
    expect(html).toContain('href="https://example.org/"');
    expect(html).not.toMatch(/script|<svg|lost\.png/);
    expect(html.match(/page-break-before/g)).toHaveLength(1);
  });
  it('says when the book is damaged or has copy protection', () => {
    expect(readBook(new Map())).toEqual({ problem: 'damaged' });
    expect(readBook(book({ 'META-INF/encryption.xml': '<enc:CipherReference URI="OEBPS/fonts/a.otf"/>' }))).toHaveProperty('html');
    expect(readBook(book({ 'META-INF/encryption.xml': '<enc:CipherReference URI="OEBPS/text/two.xhtml"/>' }))).toEqual({ problem: 'copy-protected' });
  });
});
