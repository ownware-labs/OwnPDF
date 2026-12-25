/** The few parts of node-forge that this app uses. The package has no types of its own. */
declare module 'node-forge/lib/forge.js' {
  type Asn1 = object;
  interface PrivateKey { n: unknown; e: unknown }
  interface ForgeCertificate {
    publicKey: object; serialNumber: string; validity: { notBefore: Date; notAfter: Date };
    setSubject: (names: object[]) => void; setIssuer: (names: object[]) => void; setExtensions: (list: object[]) => void; sign: (key: PrivateKey, digest: object) => void;
  }
  interface Bag { key?: PrivateKey | null; cert?: ForgeCertificate | null; asn1?: Asn1 }
  const forge: {
    util: { binary: { raw: { encode: (bytes: Uint8Array) => string; decode: (text: string) => Uint8Array<ArrayBuffer> } } };
    asn1: { fromDer: (text: string, options?: { strict: boolean }) => Asn1; toDer: (value: Asn1) => { getBytes: () => string }; Type: { UTF8: number } };
    md: { sha256: { create: () => object } };
    pki: {
      oids: Record<'keyBag' | 'pkcs8ShroudedKeyBag' | 'certBag', string>;
      privateKeyFromAsn1: (value: Asn1) => PrivateKey; privateKeyToAsn1: (key: PrivateKey) => Asn1; wrapRsaPrivateKey: (value: Asn1) => Asn1;
      certificateToAsn1: (certificate: ForgeCertificate) => Asn1; createCertificate: () => ForgeCertificate; setRsaPublicKey: (n: unknown, e: unknown) => object;
    };
    pkcs12: {
      pkcs12FromAsn1: (value: Asn1, strict: boolean, password: string) => { getBags: (filter: { bagType: string }) => Record<string, Bag[] | undefined> };
      toPkcs12Asn1: (key: PrivateKey, chain: ForgeCertificate[], password: string, options: object) => Asn1;
    };
  };
  export default forge;
}
declare module 'node-forge/lib/pkcs12.js';
declare module 'node-forge/lib/sha256.js';
declare module 'node-forge/lib/sha512.js';
