import { readCertificate, type KeyKind } from './certificate.ts';
import { TAG, der, id, join, octets, sequence, setOf, whole } from './der.ts';

/** Builds the signature that stands in the file: a CMS message without its content, in the form "PAdES B-B". */

const DATA = id('1.2.840.113549.1.7.1');
const SIGNED_DATA = id('1.2.840.113549.1.7.2');
const SHA256 = sequence(id('2.16.840.1.101.3.4.2.1'));
const [CONTENT_TYPE, DIGEST, SIGNER] = [id('1.2.840.113549.1.9.3'), id('1.2.840.113549.1.9.4'), id('1.2.840.113549.1.9.16.2.47')];
const WITH: Record<KeyKind['kind'], Uint8Array> = { rsa: sequence(id('1.2.840.113549.1.1.11'), der(TAG.nothing)), ec: sequence(id('1.2.840.10045.4.3.2')) };
const [ONE, DIGEST_SIZE] = [whole(new Uint8Array([1])), 32];

const fact = (name: Uint8Array, value: Uint8Array): Uint8Array => sequence(name, setOf(value));
/** What the key signs: the digest of the file, and the digest of the certificate, so that nobody can put another one in its place. */
export const signedFacts = (fileDigest: Uint8Array, certificateDigest: Uint8Array): Uint8Array<ArrayBuffer> =>
  setOf(fact(CONTENT_TYPE, DATA), fact(DIGEST, octets(fileDigest)), fact(SIGNER, sequence(sequence(sequence(octets(certificateDigest))))));

/** The browser gives an EC signature as two numbers in a row. */
function settled(signature: Uint8Array, key: KeyKind): Uint8Array {
  if (key.kind === 'rsa') return signature;
  const half = signature.length / 2;
  return sequence(whole(signature.subarray(0, half)), whole(signature.subarray(half)));
}

/** "chain" starts with the certificate of the signer. "facts" come from "signedFacts". */
export function signatureOf(chain: Uint8Array[], key: KeyKind, facts: Uint8Array, signature: Uint8Array): Uint8Array<ArrayBuffer> {
  const { issuedBy, serial } = readCertificate(chain[0]!);
  // Inside the message the same set has another tag.
  const inside = join(new Uint8Array([0xa0]), facts.subarray(1));
  const signer = sequence(ONE, sequence(issuedBy, serial), SHA256, inside, WITH[key.kind], octets(settled(signature, key)));
  return sequence(SIGNED_DATA, der(0xa0, sequence(ONE, setOf(SHA256), sequence(DATA), der(0xa0, ...chain), setOf(signer))));
}

const HALF = { 'P-256': 32, 'P-384': 48, 'P-521': 66 };
/** The most bytes that the signature can have. The file keeps this place free before it is signed. */
export function roomFor(chain: Uint8Array[], key: KeyKind): number {
  const empty = new Uint8Array(DIGEST_SIZE);
  const longest = new Uint8Array(key.kind === 'rsa' ? readCertificate(chain[0]!).publicKey.length : 2 * HALF[key.curve]).fill(0xff);
  return signatureOf(chain, key, signedFacts(empty, empty), longest).length;
}
