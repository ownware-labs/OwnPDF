import { describe, expect, it } from 'vitest';
import { eachCommand, type Operand } from './commands.ts';

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const read = (text: string) => {
  const out: [string, ...Operand[]][] = [];
  eachCommand(bytes(text), (command, operands) => out.push([command, ...operands]));
  return out;
};

describe('commands of a page', () => {
  it('reads numbers, names and lists', () => {
    expect(read('q 1 0 0 1 -72.5 .5 cm /F1 12 Tf [(A) -120 <4243>] TJ Q')).toEqual([
      ['q'], ['cm', 1, 0, 0, 1, -72.5, 0.5], ['Tf', '/F1', 12], ['TJ', [{ bytes: 'A' }, -120, { bytes: 'BC' }]], ['Q'],
    ]);
  });
  it('reads strings with signs, brackets and line ends', () => {
    expect(read('(a\\(b\\)(c)\\101\\\nd\\n) Tj <4> Tj')).toEqual([['Tj', { bytes: 'a(b)(c)Ad\n' }], ['Tj', { bytes: '@' }]]);
  });
  it('reads names with numbers in them, and dictionaries', () => {
    expect(read('/A#20B <</MCID 3/L[1 2]/In<</X true>>>> BDC')).toEqual([['BDC', '/A B', { dict: { '/MCID': 3, '/L': [1, 2], '/In': { dict: { '/X': true } } } }]]);
  });
  it('steps over notes and strange numbers', () => {
    expect(read('% a note (\n--5 +3 4.0-2 w')).toEqual([['w', -5, 3, 4]]);
  });
  it('steps over the data of a small picture, also when it holds the end mark', () => {
    expect(read('BI /W 2 /H 1 /BPC 8 /CS /G ID \x01 EI \x02\x03 EI Q\nq')).toEqual([['BI', { dict: { '/W': 2, '/H': 1, '/BPC': 8, '/CS': '/G' } }], ['Q'], ['q']]);
  });
  it('ends without a fault when the data is cut', () => {
    expect(read('q (abc')).toEqual([['q']]);
    expect(read('q [1 2')).toEqual([['q']]);
  });
});
