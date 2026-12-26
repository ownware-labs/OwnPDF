import { Problem } from '../errors.ts';
import { TAG, compareBytes, idText, partAt, partsOf, type Part } from './der.ts';

/** Reads what a certificate (X.509) says about a person and a key. */

/** What the screen shows. "id" names the key that the job uses. The key itself is never here. */
export interface Certificate { id: string; name: string; issuer: string; from: string; to: string; ownMade: boolean; current: boolean }

export type KeyKind = { kind: 'rsa' } | { kind: 'ec'; curve: 'P-256' | 'P-384' | 'P-521' };

export interface CertificateFacts {
  name: string; issuer: string;
  /** Times such as "2026-03-04T10:15:00Z". */
  from: string; to: string;
  /** The holder is also the one who gave it out. */
  ownMade: boolean;
  /** The certificate allows signatures on documents. */
  signs: boolean;
  key: KeyKind | null;
  /** Parts as they stand in the certificate. */
  subject: Uint8Array; issuedBy: Uint8Array; serial: Uint8Array; publicKey: Uint8Array;
}

const NAMES = ['2.5.4.3', '2.5.4.10', '2.5.4.11', '1.2.840.113549.1.9.1'];
const RSA = '1.2.840.113549.1.1.1';
const EC = '1.2.840.10045.2.1';
const CURVES: Record<string, 'P-256' | 'P-384' | 'P-521'> = { '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384', '1.3.132.0.35': 'P-521' };
const KEY_USAGE = '2.5.29.15';
/** The first two bits: "digital signature" and "content commitment". */
const SIGNS = 0b1100_0000;

/** A part that must be there. */
function must(part: Part | undefined): Part {
  if (!part) throw new Problem('certificate-broken');
  return part;
}

function textOf({ tag, body }: Part): string {
  if (tag === 0x1e) return Array.from({ length: Math.floor(body.length / 2) }, (_, i) => String.fromCharCode(body[2 * i]! * 256 + body[2 * i + 1]!)).join('');
  return new TextDecoder(tag === TAG.text ? 'utf-8' : 'latin1').decode(body);
}

/** The name of a person, or else of a company. */
function nameIn(name: Part): string {
  const facts = new Map(partsOf(name.body).flatMap((set) => partsOf(set.body)).map((entry) => {
    const [key, value] = partsOf(entry.body);
    return [key ? idText(key.body) : '', value ? textOf(value).trim() : ''] as const;
  }));
  return NAMES.map((key) => facts.get(key)).find(Boolean) ?? '';
}

function timeOf(part: Part): string {
  const text = textOf(part);
  // The short form has two digits for the year. The standard gives them this meaning.
  const long = part.tag === 0x17 ? `${Number(text.slice(0, 2)) >= 50 ? '19' : '20'}${text}` : text;
  const [, year, month, day, hour, minute, second = '00'] = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?/.exec(long) ?? [];
  if (!minute) throw new Problem('certificate-broken');
  return `${year}-${month}-${day}T${hour}:${minute}:${second}Z`;
}

function keyOf(publicKey: Part): KeyKind | null {
  const [kind, curve] = partsOf(must(partsOf(publicKey.body)[0]).body);
  const name = kind ? idText(kind.body) : '';
  if (name === RSA) return { kind: 'rsa' };
  const known = name === EC && curve ? CURVES[idText(curve.body)] : undefined;
  return known ? { kind: 'ec', curve: known } : null;
}

export function readCertificate(bytes: Uint8Array): CertificateFacts {
  const parts = partsOf(must(partsOf(partAt(bytes).body)[0]).body);
  // Old certificates have no version in front.
  const [serial, , issuer, times, subject, publicKey, ...rest] = parts[0]?.tag === 0xa0 ? parts.slice(1) : parts;
  if (!serial || !issuer || !times || !subject || !publicKey) throw new Problem('certificate-broken');
  const [from, to] = partsOf(times.body);
  if (!from || !to) throw new Problem('certificate-broken');
  const more = rest.find((part) => part.tag === 0xa3);
  const usage = more && partsOf(partAt(more.body).body).map((entry) => partsOf(entry.body)).find(([key]) => key && idText(key.body) === KEY_USAGE)?.at(-1);
  return {
    name: nameIn(subject), issuer: nameIn(issuer), from: timeOf(from), to: timeOf(to), ownMade: compareBytes(subject.raw, issuer.raw) === 0,
    signs: !usage || ((partAt(usage.body).body[1] ?? 0) & SIGNS) !== 0, key: keyOf(publicKey),
    subject: subject.raw, issuedBy: issuer.raw, serial: serial.raw, publicKey: publicKey.raw,
  };
}

/** "now" is a time such as "2026-03-04T10:15:00.000Z". */
export const isCurrent = ({ from, to }: Pick<CertificateFacts, 'from' | 'to'>, now: string): boolean => from <= now && now <= to;

/** The size of a new key in bits. */
export const KEY_SIZE = 2048;
const HOUR = 60 * 60 * 1000;
const YEAR = 365.25 * 24 * HOUR;
/** A new certificate is good for five years. It starts an hour ago, because another device can have a clock that is a little late. Times are in milliseconds. */
export const lifeFrom = (now: number): { from: number; to: number } => ({ from: now - HOUR, to: now + 5 * YEAR });

/** The certificate of the signer, then the one that vouches for it, and so on. Others are left out. */
export function chainOf(own: Uint8Array, others: Uint8Array[]): Uint8Array[] {
  const chain = [own];
  const left = others.filter((other) => compareBytes(other, own) !== 0).map((bytes) => ({ bytes, facts: readCertificate(bytes) }));
  for (;;) {
    const last = readCertificate(chain.at(-1)!);
    const i = last.ownMade ? -1 : left.findIndex(({ facts }) => compareBytes(facts.subject, last.issuedBy) === 0);
    if (i < 0) return chain;
    chain.push(left.splice(i, 1)[0]!.bytes);
  }
}
