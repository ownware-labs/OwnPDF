import { readFileSync } from 'node:fs';
import fontkit from '@cantoo/fontkit';
import { expect, it } from 'vitest';
import { LETTER_WIDTHS } from '../src/core/letterWidths.ts';

const FILES = {
  hand: 'caveat/700Bold/Caveat_700Bold.ttf',
  script: 'dancing-script/600SemiBold/DancingScript_600SemiBold.ttf',
  brush: 'ma-shan-zheng/400Regular/MaShanZheng_400Regular.ttf',
} as const;

it.each(Object.entries(FILES) as [keyof typeof FILES, string][])('knows the letter widths of the font "%s"', (name, file) => {
  const font = fontkit.create(readFileSync(`node_modules/@expo-google-fonts/${file}`)) as unknown as { unitsPerEm: number; glyphForCodePoint: (code: number) => { advanceWidth: number } };
  expect(LETTER_WIDTHS[name]).toEqual(Array.from({ length: 95 }, (_, i) => Math.round((font.glyphForCodePoint(32 + i).advanceWidth * 1000) / font.unitsPerEm)));
});
