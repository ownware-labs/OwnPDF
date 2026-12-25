import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CERTIFICATES } from './fixtures/make.ts';
import { openssl } from './openssl.ts';
import { qpdf } from './qpdf.ts';

/** Checks the signatures of a file with OpenSSL, which did not make them. */

export interface FoundSignature { field: string; name: string; reason: string; location: string; date: string; form: string; whole: boolean; rect: number[]; page: number; look: string | null }

interface Raw { value?: Record<string, unknown>; stream?: { dict: Record<string, unknown> } }

/** "trusted" is the certificate that the reader trusts. It throws when a signature does not fit the file, or when nobody vouches for it. */
export async function signaturesOf(bytes: Uint8Array, trusted: Uint8Array = readFileSync(join(CERTIFICATES, 'root.pem'))): Promise<FoundSignature[]> {
  const { text } = await qpdf({ 'in.pdf': bytes }, ['--json=2', '--json-key=qpdf', '--json-key=pages', 'in.pdf']);
  const json = JSON.parse(text.slice(text.indexOf('{'))) as { qpdf: [object, Record<string, Raw>]; pages: { object: string }[] };
  const [, objects] = json.qpdf;
  const get = (value: unknown): unknown => (typeof value === 'string' && /^\d+ \d+ R$/.test(value) ? (objects[`obj:${value}`]?.value ?? objects[`obj:${value}`]?.stream?.dict) : value);
  const string = (value: unknown) => String(get(value) ?? '').replace(/^u:/, '');
  const folder = mkdtempSync(join(tmpdir(), 'ownpdf-sign-'));
  try {
    writeFileSync(join(folder, 'trusted.pem'), trusted);
    return Object.entries(objects).flatMap(([key, { value: field }]) => {
      const signature = field?.['/FT'] === '/Sig' ? (get(field['/V']) as Record<string, unknown> | undefined) : undefined;
      if (!field || !signature?.['/ByteRange']) return [];
      const [start, first, second, rest] = signature['/ByteRange'] as [number, number, number, number];
      if (start !== 0 || bytes[first] !== 0x3c || bytes[second - 1] !== 0x3e) throw new Error(`The range of ${string(field['/T'])} does not go around the signature`);
      writeFileSync(join(folder, 'data'), Buffer.concat([bytes.subarray(0, first), bytes.subarray(second, second + rest)]));
      writeFileSync(join(folder, 'signature'), Buffer.from(Buffer.from(bytes.subarray(first + 1, second - 1)).toString('latin1'), 'hex'));
      openssl(folder, 'cms', '-verify', '-cades', '-binary', '-inform', 'DER', '-in', 'signature', '-content', 'data', '-out', 'copy', '-purpose', 'any', '-CAfile', 'trusted.pem');
      const look = (get(field['/AP']) as Record<string, unknown> | undefined)?.['/N'];
      const page = json.pages.findIndex(({ object }) => (get((get(object) as Record<string, unknown>)['/Annots']) as string[] | undefined)?.includes(key.slice(4))) + 1;
      return [{
        field: string(field['/T']), name: string(signature['/Name']), reason: string(signature['/Reason']), location: string(signature['/Location']), date: string(signature['/M']), form: string(signature['/SubFilter']),
        whole: second + rest === bytes.length, rect: field['/Rect'] as number[], page, look: typeof look === 'string' ? look : null,
      }];
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** The certificate inside a .p12 file, opened by OpenSSL. */
export function certificateIn(file: Uint8Array, password: string): Buffer {
  const folder = mkdtempSync(join(tmpdir(), 'ownpdf-p12-'));
  try {
    writeFileSync(join(folder, 'own.p12'), file);
    writeFileSync(join(folder, 'password'), password);
    return openssl(folder, 'pkcs12', '-in', 'own.p12', '-nokeys', '-passin', 'file:password');
  } finally {
    rmSync(folder, { recursive: true });
  }
}
