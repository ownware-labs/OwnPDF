import { Problem } from '../core/errors.ts';
import type { CertificateFacts, KeyKind } from '../core/sign/certificate.ts';

/** The browser's own cryptography. */

/** The browser signs only on a safe page: with HTTPS, or on this computer. */
export function subtle(): SubtleCrypto {
  if (!crypto.subtle) throw new Problem('needs-https');
  return crypto.subtle;
}

export const signing = (key: KeyKind) => (key.kind === 'rsa' ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } : { name: 'ECDSA', hash: 'SHA-256', namedCurve: key.curve });
export const publicKeyOf = ({ publicKey }: CertificateFacts, key: KeyKind): Promise<CryptoKey> => subtle().importKey('spki', publicKey.slice(), signing(key), false, ['verify']);
