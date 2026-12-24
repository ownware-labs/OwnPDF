/** Reads text files of unknown origin. Old Windows programs write other encodings than UTF-8. */

const decode = (bytes: Uint8Array, encoding: string): string | null => {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
};

export const decodeName = (bytes: Uint8Array): string => decode(bytes, 'utf-8') ?? decode(bytes, 'gb18030') ?? new TextDecoder('windows-1252').decode(bytes);

/** GB18030 accepts almost any pair of high bytes. Real Chinese text has mostly common characters, which start with B0 to F7. */
function looksChinese(bytes: Uint8Array): boolean {
  let [pairs, common] = [0, 0];
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i]! < 0x80) continue;
    pairs += 1;
    const [lead, trail] = [bytes[i]!, bytes[i + 1] ?? 0];
    if (((lead >= 0xb0 && lead <= 0xf7) || (lead >= 0xa1 && lead <= 0xa9)) && trail >= 0xa1) common += 1;
    i += 1;
  }
  return pairs > 0 && common / pairs > 0.9;
}

export function decodeText(bytes: Uint8Array, declared: string | null = null): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  const utf8 = decode(bytes, 'utf-8');
  if (utf8 !== null) return utf8;
  if (declared) {
    const text = decode(bytes, declared);
    if (text !== null) return text;
  }
  return (looksChinese(bytes) ? decode(bytes, 'gb18030') : null) ?? new TextDecoder('windows-1252').decode(bytes);
}

/** A text file has no control characters, except in UTF-16, which starts with a mark. */
export function isPlainText(bytes: Uint8Array): boolean {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return true;
  return bytes.subarray(0, 65_536).every((byte) => byte > 31 || byte === 9 || byte === 10 || byte === 12 || byte === 13);
}

/** The sign between the columns: the one that splits the first lines into the same number of parts, and into the most parts. */
export function csvSeparator(text: string): ',' | ';' | '\t' | '|' {
  const lines = text.split(/\r?\n/, 20).map((line) => line.replace(/"(?:[^"]|"")*"/g, '')).filter(Boolean);
  let best: { sign: ',' | ';' | '\t' | '|'; score: number } = { sign: ',', score: 0 };
  for (const sign of [',', ';', '\t', '|'] as const) {
    const counts = lines.map((line) => line.split(sign).length - 1);
    const even = counts.filter((count) => count === counts[0]).length / Math.max(counts.length, 1);
    const score = (counts[0] ?? 0) > 0 ? even * 100 + counts[0]! : 0;
    if (score > best.score) best = { sign, score };
  }
  return best.sign;
}

/** The encoding that a web page names for itself. */
export function declaredCharset(bytes: Uint8Array): string | null {
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 2048));
  return /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ?? /<\?xml[^>]+encoding\s*=\s*["']([\w-]+)/i.exec(head)?.[1] ?? null;
}

/** Makes a web page say that it is UTF-8. */
export function asUtf8Page(html: string): string {
  const meta = '<meta http-equiv="content-type" content="text/html; charset=utf-8">';
  const plain = html.replace(/^\uFEFF?\s*<\?xml[^>]*\?>/i, '').replace(/<meta[^>]+charset[^>]*>/gi, '');
  return /<head[^>]*>/i.test(plain) ? plain.replace(/<head[^>]*>/i, (head) => head + meta) : `${meta}${plain}`;
}
