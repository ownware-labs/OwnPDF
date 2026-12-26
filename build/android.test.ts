import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kindsTaken } from '../src/core/tool.ts';
import { TOOLS } from '../src/tools/registry.ts';
import { withoutOffice } from './android.ts';

describe('the Android app', () => {
  const office = TOOLS.filter(({ logic }) => logic.manifest.needsOffice).map(({ logic }) => logic.manifest.id);

  it('is built without the tools that need LibreOffice, and with all others', () => {
    const { transform } = withoutOffice() as unknown as { transform: (code: string, id: string) => { code: string } | null };
    const { code } = transform(readFileSync('src/tools/registry.ts', 'utf8'), 'D:\\x\\src\\tools\\registry.ts')!;
    expect(office.length).toBe(5);
    expect([...code.matchAll(/'!\.\/([\w-]+)\/index\.ts'/g)].map(([, name]) => name).sort()).toEqual([...office].sort());
    expect(transform('x', 'D:\\x\\src\\core\\tool.ts')).toBeNull();
  });
  it('asks only for files that one of its tools takes', () => {
    expect(kindsTaken(TOOLS)).toEqual(['pdf', 'image', 'text', 'sheet', 'slides', 'web']);
    expect(kindsTaken(TOOLS.filter(({ logic }) => !logic.manifest.needsOffice))).toEqual(['pdf', 'image']);
  });
});
