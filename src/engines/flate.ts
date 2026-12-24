import { Inflate, unzlibSync, zlibSync } from 'fflate';
import type { Flate } from '../core/repair/objects.ts';

function unpack(data: Uint8Array): { data: Uint8Array; whole: boolean } {
  try {
    return { data: unzlibSync(data), whole: true };
  } catch { /* There is a fault. The slow way below keeps all that comes before it. */ }
  const parts: Uint8Array[] = [];
  const inflate = new Inflate((part) => parts.push(part));
  try {
    // The first two bytes only name the method.
    for (let at = 2; at < data.length; at += 1024) inflate.push(data.subarray(at, at + 1024), false);
  } catch { /* The parts before the fault are good. */ }
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return { data: out, whole: false };
}

export const flate: Flate = { unpack, pack: (data) => zlibSync(data) };
