export type FileFormat = 'pdf' | 'jpg' | 'png' | 'gif' | 'bmp' | 'webp' | 'tiff';

const starts = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((value, i) => bytes[at + i] === value);
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

/** Reads the format from the first bytes. The file name is never trusted. */
export function sniffFormat(head: Uint8Array): FileFormat | null {
  if (starts(head, [0xff, 0xd8, 0xff])) return 'jpg';
  if (starts(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (starts(head, ascii('GIF87a')) || starts(head, ascii('GIF89a'))) return 'gif';
  if (starts(head, ascii('RIFF')) && starts(head, ascii('WEBP'), 8)) return 'webp';
  if (starts(head, [0x49, 0x49, 0x2a, 0x00]) || starts(head, [0x4d, 0x4d, 0x00, 0x2a])) return 'tiff';
  // The PDF header may sit anywhere in the first 1024 bytes.
  const mark = ascii('%PDF-');
  for (let i = 0; i <= Math.min(head.length, 1024) - mark.length; i += 1) if (starts(head, mark, i)) return 'pdf';
  if (starts(head, ascii('BM')) && head.length >= 18 && starts(head, [0, 0, 0, 0], 6)) return 'bmp';
  return null;
}
