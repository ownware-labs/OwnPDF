import { Bytes } from '../fonts/program.ts';

/** Checks a JPEG 2000 picture. An archive file takes only the common forms of this format. */

const ALLOWED_PARTS = new Set([1, 3, 4]);
const CIE_JAB = 19;
const name = (bytes: Bytes, at: number): string => String.fromCharCode(...bytes.data.subarray(at, at + 4));

function boxes(bytes: Bytes, from: number, to: number): { type: string; at: number; end: number }[] {
  const out: { type: string; at: number; end: number }[] = [];
  for (let at = from; at + 8 <= to;) {
    const size = bytes.u32(at);
    const [head, length] = size === 1 ? [16, bytes.u32(at + 8) * 2 ** 32 + bytes.u32(at + 12)] : [8, size || to - at];
    out.push({ type: name(bytes, at + 4), at: at + head, end: Math.min(to, at + length) });
    at += Math.max(8, length);
  }
  return out;
}

export function isPlainJpx(data: Uint8Array): boolean {
  const bytes = new Bytes(data);
  if (data.length < 24 || name(bytes, 4) !== 'jP  ') return false;
  const head = boxes(bytes, 0, data.length).find(({ type }) => type === 'jp2h');
  const inner = head ? boxes(bytes, head.at, head.end) : [];
  const size = inner.find(({ type }) => type === 'ihdr');
  const colors = inner.filter(({ type }) => type === 'colr').map(({ at }) => ({ method: bytes.u8(at), best: bytes.u8(at + 2) === 1, space: bytes.u8(at) === 1 ? bytes.u32(at + 3) : 0 }));
  if (!size || !colors.length || inner.some(({ type }) => type === 'bpcc')) return false;
  return ALLOWED_PARTS.has(bytes.u16(size.at + 8)) && bytes.u8(size.at + 10) !== 255 && (colors.length === 1 || colors.filter(({ best }) => best).length === 1)
    && colors.every(({ method, space }) => method >= 1 && method <= 3 && space !== CIE_JAB);
}
