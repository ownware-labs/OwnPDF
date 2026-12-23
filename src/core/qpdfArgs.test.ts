import { describe, expect, it } from 'vitest';
import { fingerprint, jpegChannels } from './jpeg.ts';
import { assembleArgs, outlineUpdate, pageArgs, rotateArgs } from './qpdfArgs.ts';

describe('qpdf commands', () => {
  it('joins neighbour pages and gives each file its password', () => {
    const pages = [1, 2, 3].map((page) => ({ path: 'a', page })).concat({ path: 'b', page: 1 }, { path: 'a', page: 3 });
    expect(pageArgs(pages, new Map([['a', 'x y']]))).toEqual(['a', '--password=x y', '1-3', 'b', '1', 'a', '--password=x y', '3']);
  });
  it('turns pages by their place in the new file', () => {
    const page = (turn: 0 | 90 | 270) => ({ fileId: 'a', page: 9, turn });
    expect(rotateArgs([page(0), page(90), { blank: { width: 1, height: 1 } }, page(90), page(270)])).toEqual(['--rotate=+90:2,4', '--rotate=+270:5']);
  });
  it('always writes a file without the old password', () => {
    expect(assembleArgs({ path: 'a', password: 'p' }, ['a', '1'], [], 'o').slice(0, 3)).toEqual(['--password=p', '--decrypt', 'a']);
    expect(assembleArgs(null, ['a', '1'], [], 'o')[0]).toBe('--empty');
  });
  it('links bookmarks to each other and keeps the document root', () => {
    const json = { pages: [{ object: '3 0 R' }, { object: '4 0 R' }], qpdf: [{ maxobjectid: 9 }, { trailer: { value: { '/Root': '1 0 R' } }, 'obj:1 0 R': { value: { '/Pages': '2 0 R' } } }] as [{ maxobjectid: number }, object] };
    const update = outlineUpdate(json as Parameters<typeof outlineUpdate>[0], [{ title: '甲', page: 1 }, { title: 'B', page: 2 }]) as { qpdf: [object, Record<string, { value: Record<string, unknown> }>] };
    const objects = update.qpdf[1];
    expect(objects['obj:1 0 R']!.value).toEqual({ '/Pages': '2 0 R', '/Outlines': '10 0 R' });
    expect(objects['obj:11 0 R']!.value).toMatchObject({ '/Title': 'u:甲', '/Next': '12 0 R', '/Dest': ['3 0 R', '/Fit'] });
    expect(objects['obj:12 0 R']!.value).toMatchObject({ '/Prev': '11 0 R', '/Parent': '10 0 R' });
    expect(objects['obj:12 0 R']!.value).not.toHaveProperty('/Next');
  });
});

describe('stored pictures', () => {
  it('counts the colour channels of a JPEG', () => {
    const frame = (channels: number) => Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc2, 0, 17, 8, 0, 9, 0, 9, channels, 1, 1);
    expect(jpegChannels(frame(3))).toBe(3);
    expect(jpegChannels(frame(4))).toBe(4);
    expect(jpegChannels(Uint8Array.of(1, 2))).toBe(0);
  });
  it('tells different pictures apart', () => expect(fingerprint(Uint8Array.of(1, 2))).not.toBe(fingerprint(Uint8Array.of(2, 1))));
});
