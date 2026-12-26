import { expect, it } from 'vitest';
import { printCopy } from './print.ts';

it('only a file that asks for a password needs a copy for the printer', () => {
  expect(printCopy({ id: 'f1', name: 'a.pdf', guard: 'none' })).toBeNull();
  expect(printCopy({ id: 'f1', name: 'a.pdf', guard: 'restricted' })).toBeNull();
  expect(printCopy({ id: 'f1', name: 'a.pdf', guard: 'password' })).toEqual({ kind: 'security', lock: null, archive: 'a.pdf', outputs: [{ fileId: 'f1', name: 'a.pdf' }] });
});
