import { expect, test } from 'vitest';
import { stored } from './stored.ts';

test('a file that the browser could not keep is a problem, and not a result', async () => {
  const good = new Blob(['PDF']);
  expect(await stored(good)).toBe(good);
  expect((await stored(new Blob([]))).size).toBe(0);
  // Chromium with full storage: the file has a size, but nobody can read it.
  const lost = Object.assign(new Blob(['PDF']), { slice: () => ({ arrayBuffer: () => Promise.reject(new DOMException('The requested file could not be read', 'NotReadableError')) }) as unknown as Blob });
  await expect(stored(lost)).rejects.toMatchObject({ code: 'no-space', detail: '' });
});
