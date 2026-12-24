import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { applePdf, fileFormat } from './fileKinds.ts';
import { asUtf8Page, csvSeparator, decodeText, declaredCharset } from './textFile.ts';
import { packedBytes, zipEntries } from './zipList.ts';

const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, [strToU8(text), { level: 0 }]])));
const utf16 = (text: string) => Array.from(text).flatMap((char) => [char.charCodeAt(0), 0]);

/** A small OLE file: header, one sector table, one directory, and the content of the first stream. */
function ole(names: string[], content: number[] = []): Uint8Array {
  const file = new Uint8Array(512 * 12);
  const view = new DataView(file.buffer);
  file.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  view.setUint16(30, 9, true);
  view.setUint32(48, 1, true);
  view.setUint32(76, 0, true);
  view.setUint32(512 + 4, 0xfffffffe, true);
  names.forEach((name, i) => {
    const at = 1024 + i * 128;
    file.set(utf16(name), at);
    view.setUint16(at + 64, name.length * 2 + 2, true);
    file[at + 66] = 2;
    view.setUint32(at + 116, 2, true);
    view.setUint32(at + 120, 4096, true);
  });
  file.set(content, 512 * 3);
  return file;
}

describe('file type of any file', () => {
  it.each([
    [{ '[Content_Types].xml': '', 'word/document.xml': '' }, 'docx'], [{ '[Content_Types].xml': '', 'xl/workbook.xml': '' }, 'xlsx'], [{ '[Content_Types].xml': '', 'ppt/presentation.xml': '' }, 'pptx'],
    [{ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': '' }, 'odt'], [{ mimetype: 'application/vnd.oasis.opendocument.spreadsheet' }, 'ods'], [{ mimetype: 'application/epub+zip' }, 'epub'],
    [{ 'Index/Document.iwa': '' }, 'pages'], [{ 'a.pdf': '', 'b.pdf': '' }, 'zip'], [{ mimetype: 'application/hwp+zip' }, null],
  ])('reads the content of a ZIP file: %j', (files, format) => expect(fileFormat(zip(files as Record<string, string>), 'wrong.txt')).toBe(format));

  it('finds the PDF inside an Apple file', () => {
    expect(applePdf(zipEntries(zip({ 'QuickLook/Preview.pdf': '%PDF-1.4', 'index.xml.gz': '' }))!)?.name).toBe('QuickLook/Preview.pdf');
    expect(applePdf(zipEntries(zip({ 'Index/Document.iwa': '', 'preview.jpg': '' }))!)).toBeNull();
  });
  it('sees a cut ZIP file', () => expect(fileFormat(zip({ 'word/document.xml': 'x'.repeat(500) }).subarray(0, 300), 'a.docx')).toBe('damaged'));

  it.each([[['WordDocument'], 'doc'], [['Workbook'], 'xls'], [['PowerPoint Document'], 'ppt'], [['EncryptionInfo', 'EncryptedPackage'], 'locked'], [['FileHeader', 'DocInfo'], null]])(
    'reads old Office files: %j', (names, format) => expect(fileFormat(ole(names as string[]), 'x')).toBe(format));
  it('sees a password on old Office files', () => {
    expect(fileFormat(ole(['WordDocument'], [0xec, 0xa5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), 'a.doc')).toBe('locked');
    expect(fileFormat(ole(['Workbook'], [0x09, 0x08, 2, 0, 0, 0, 0x2f, 0, 4, 0]), 'a.xls')).toBe('locked');
  });

  it('uses the name only for plain text', () => {
    expect(fileFormat(strToU8('a,b\n1,2'), 'a.csv')).toBe('csv');
    expect(fileFormat(strToU8('hello'), 'Notes.TXT')).toBe('txt');
    expect(fileFormat(strToU8('hello'), 'hello.exe')).toBeNull();
    expect(fileFormat(strToU8('<!DOCTYPE html><p>x'), 'saved')).toBe('html');
    expect(fileFormat(strToU8('{\\rtf1 hello}'), 'a.doc')).toBe('rtf');
    expect(fileFormat(strToU8('<?xml version="1.0"?>\n<office:document office:mimetype="application/vnd.oasis.opendocument.text">'), 'a.xml')).toBe('odt');
    expect(fileFormat(Uint8Array.of(0, 1, 2, 3, 200), 'random.txt')).toBeNull();
  });
});

describe('ZIP list', () => {
  it('gives names, sizes and the bytes', () => {
    const file = zip({ 'folder/合同.txt': 'hello' });
    const [entry] = zipEntries(file)!;
    expect(entry).toMatchObject({ name: 'folder/合同.txt', size: 5, method: 0, locked: false });
    expect(new TextDecoder().decode(packedBytes(file, entry!)!)).toBe('hello');
  });
  it('refuses a table that points outside the file', () => expect(packedBytes(zip({ a: 'x' }), { name: 'a', size: 1, packedSize: 9999, method: 0, locked: false, offset: 0 })).toBeNull());
});

describe('text of unknown encoding', () => {
  it('reads UTF-8, UTF-16, Chinese and Western Windows text', () => {
    expect(decodeText(strToU8('价格 é'))).toBe('价格 é');
    expect(decodeText(Uint8Array.of(0xff, 0xfe, ...utf16('ab')))).toBe('ab');
    expect(decodeText(Uint8Array.of(0xd6, 0xd0, 0xce, 0xc4, 0x31))).toBe('中文1');
    expect(decodeText(Uint8Array.from(Array.from('café à la carte'), (char) => char.charCodeAt(0)))).toBe('café à la carte');
  });
  it('uses the encoding that a web page names', () => {
    const page = Uint8Array.from([...strToU8('<meta charset="big5"><p>'), 0xa4, 0xa4]);
    expect(declaredCharset(page)).toBe('big5');
    expect(decodeText(page, 'big5')).toContain('中');
    expect(asUtf8Page('<html><head><meta charset=big5><title>x')).toBe('<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"><title>x');
  });
  it.each([['a,b,c\n1,2,3', ','], ['a;b\n1,5;2', ';'], ['a\tb\n1\t2', '\t'], ['"x;y",b\n"1;2",3', ','], ['only one column', ',']])('finds the column sign in %j', (text, sign) => expect(csvSeparator(text)).toBe(sign));
});
