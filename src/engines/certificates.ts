import forge from 'node-forge/lib/forge.js';
import 'node-forge/lib/pkcs12.js';
import 'node-forge/lib/sha256.js';
import 'node-forge/lib/sha512.js';
import { Problem } from '../core/errors.ts';
import { chainOf, readCertificate, type CertificateFacts } from '../core/sign/certificate.ts';
import { publicKeyOf, signing, subtle } from './keys.ts';
import type { OpenKey } from './protocol.ts';

/** Opens certificate files (.p12 and .pfx) and makes new ones. The browser keeps the key, and gives nobody its content. */

const KEY_SIZE = 2048;
const YEARS = 5;
const ROUNDS = 100_000;

const der = (value: object): Uint8Array<ArrayBuffer> => forge.util.binary.raw.decode(forge.asn1.toDer(value).getBytes());

function unpack(bytes: Uint8Array, password: string): { keys: Uint8Array<ArrayBuffer>[]; certificates: Uint8Array<ArrayBuffer>[] } {
  let file: object;
  try {
    file = forge.asn1.fromDer(forge.util.binary.raw.encode(bytes), { strict: false });
  } catch {
    throw new Problem('certificate-broken');
  }
  const { oids, wrapRsaPrivateKey, privateKeyToAsn1, certificateToAsn1 } = forge.pki;
  try {
    const packed = forge.pkcs12.pkcs12FromAsn1(file, false, password);
    const bags = (type: string) => packed.getBags({ bagType: type })[type] ?? [];
    return {
      keys: [...bags(oids.pkcs8ShroudedKeyBag), ...bags(oids.keyBag)].flatMap(({ key, asn1 }) => (key ? [der(wrapRsaPrivateKey(privateKeyToAsn1(key)))] : asn1 ? [der(asn1)] : [])),
      certificates: bags(oids.certBag).flatMap(({ cert, asn1 }) => (cert ? [der(certificateToAsn1(cert))] : asn1 ? [der(asn1)] : [])),
    };
  } catch (error) {
    throw new Problem(/password|MAC/i.test(String(error)) ? 'certificate-password' : 'certificate-broken');
  }
}

/** The key that fits a certificate. A file can hold several of both. */
async function keyFor(facts: CertificateFacts, keys: Uint8Array<ArrayBuffer>[]): Promise<CryptoKey | null> {
  if (!facts.key) return null;
  const [how, sample] = [signing(facts.key), new Uint8Array(32)];
  const known = await publicKeyOf(facts, facts.key).catch(() => null);
  if (!known) return null;
  for (const bytes of keys) {
    const key = await subtle().importKey('pkcs8', bytes, how, false, ['sign']).catch(() => null);
    if (key && (await subtle().verify(how, known, await subtle().sign(how, key, sample), sample))) return key;
  }
  return null;
}

export async function openCertificate(bytes: Uint8Array, password: string): Promise<OpenKey> {
  subtle();
  const { keys, certificates } = unpack(bytes, password);
  if (!keys.length || !certificates.length) throw new Problem('certificate-no-key');
  const all = certificates.map((own) => ({ own, facts: readCertificate(own) }));
  let stop = new Problem(all.every(({ facts }) => facts.key) ? 'certificate-no-key' : 'certificate-key');
  for (const { own, facts } of all) {
    const key = await keyFor(facts, keys);
    if (!key) continue;
    if (!facts.signs) {
      stop = new Problem('certificate-not-for-signing');
      continue;
    }
    const now = new Date().toISOString();
    const { name, issuer, from, to, ownMade } = facts;
    return { certificate: { name, issuer, from, to, ownMade, current: from <= now && now <= to }, chain: chainOf(own, certificates).map((part) => part.slice()), key };
  }
  throw stop;
}

/** A certificate that its owner gave to themself. It proves that a file did not change, but nobody else vouches for the name. */
export async function makeCertificate(name: string, password: string): Promise<Blob> {
  const { privateKey } = await subtle().generateKey({ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: KEY_SIZE, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  const key = forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(forge.util.binary.raw.encode(new Uint8Array(await subtle().exportKey('pkcs8', privateKey)))));
  const certificate = forge.pki.createCertificate();
  const until = new Date();
  // Another device can have a clock that is a little late.
  const from = new Date(until.getTime() - 60 * 60 * 1000);
  until.setFullYear(until.getFullYear() + YEARS);
  certificate.publicKey = forge.pki.setRsaPublicKey(key.n, key.e);
  certificate.serialNumber = `01${Array.from(crypto.getRandomValues(new Uint8Array(15)), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  certificate.validity = { notBefore: from, notAfter: until };
  const names = [{ name: 'commonName', value: name, valueTagClass: forge.asn1.Type.UTF8 }];
  certificate.setSubject(names);
  certificate.setIssuer(names);
  certificate.setExtensions([{ name: 'basicConstraints', cA: false, critical: true }, { name: 'keyUsage', digitalSignature: true, nonRepudiation: true, critical: true }, { name: 'subjectKeyIdentifier' }]);
  certificate.sign(key, forge.md.sha256.create());
  return new Blob([der(forge.pkcs12.toPkcs12Asn1(key, [certificate], password, { algorithm: 'aes256', count: ROUNDS, prfAlgorithm: 'sha256', friendlyName: 'OwnPDF' }))], { type: 'application/x-pkcs12' });
}
