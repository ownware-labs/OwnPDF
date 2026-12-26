import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openssl } from '../openssl.ts';

/** Makes certificates for the tests, with their keys. They are made on each machine, so no key is in the repository. */

export const KEY_PASSWORD = 'let me sign';
const PEOPLE = { rsa: 'Aminah Yusof', ec: '陈小明', p384: 'Ravi Kumar', p521: 'Mei Ling', expired: 'Old Name', web: 'example.test', ed: 'Other Key', legacy: 'Aminah Yusof' };
type Who = keyof typeof PEOPLE;
const KEYS: Record<Who, string[]> = {
  rsa: ['RSA', '-pkeyopt', 'rsa_keygen_bits:2048'], ec: ['EC', '-pkeyopt', 'ec_paramgen_curve:P-256'], p384: ['EC', '-pkeyopt', 'ec_paramgen_curve:P-384'], p521: ['EC', '-pkeyopt', 'ec_paramgen_curve:P-521'],
  expired: ['EC', '-pkeyopt', 'ec_paramgen_curve:P-256'], web: ['EC', '-pkeyopt', 'ec_paramgen_curve:P-256'], ed: ['ED25519'], legacy: ['EC', '-pkeyopt', 'ec_paramgen_curve:P-256'],
};
const OLD = ['-keypbe', 'PBE-SHA1-3DES', '-certpbe', 'PBE-SHA1-3DES', '-macalg', 'sha1'];
const config = (name: string, usage: string) => `[req]\ndistinguished_name=dn\nprompt=no\nstring_mask=utf8only\nutf8=yes\n[dn]\nC=MY\nO=Meranti Trading\nCN=${name}\n[ext]\n${usage}\n`;

export function makeCertificates(folder: string): void {
  mkdirSync(folder, { recursive: true });
  const run = (...args: string[]) => openssl(folder, ...args);
  const newKey = (name: string, kind: string[]) => run('genpkey', '-algorithm', ...kind, '-out', `${name}.key`);
  const ask = (name: string, title: string, usage: string) => {
    writeFileSync(join(folder, `${name}.cnf`), config(title, usage));
    run('req', '-new', '-utf8', '-config', `${name}.cnf`, '-key', `${name}.key`, '-out', `${name}.csr`);
  };
  const give = (name: string, by: string) => run('x509', '-req', '-in', `${name}.csr`, '-CA', `${by}.pem`, '-CAkey', `${by}.key`, '-days', '9000', '-extfile', `${name}.cnf`, '-extensions', 'ext', '-out', `${name}.pem`);
  /** A certificate of the past. Some versions of "x509" refuse a negative number of days, but "ca" takes exact dates in all of them. */
  const giveOld = (name: string, by: string) => {
    writeFileSync(join(folder, 'ca.txt'), '');
    writeFileSync(join(folder, 'ca.cnf'), '[ca]\ndefault_ca=old\n[old]\ndatabase=ca.txt\nnew_certs_dir=.\ndefault_md=sha256\nrand_serial=yes\npolicy=any\n[any]\ncountryName=optional\norganizationName=optional\ncommonName=supplied\n');
    run('ca', '-batch', '-notext', '-config', 'ca.cnf', '-in', `${name}.csr`, '-cert', `${by}.pem`, '-keyfile', `${by}.key`, '-startdate', '20200101000000Z', '-enddate', '20210101000000Z', '-extfile', `${name}.cnf`, '-extensions', 'ext', '-out', `${name}.pem`);
  };

  newKey('root', KEYS.ec);
  ask('root', 'Test Root', 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign');
  run('x509', '-req', '-in', 'root.csr', '-key', 'root.key', '-days', '9000', '-extfile', 'root.cnf', '-extensions', 'ext', '-out', 'root.pem');
  newKey('office', KEYS.rsa);
  ask('office', 'Test Office', 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign');
  give('office', 'root');
  writeFileSync(join(folder, 'chain.pem'), Buffer.concat([readFileSync(join(folder, 'office.pem')), readFileSync(join(folder, 'root.pem'))]));
  for (const who of Object.keys(PEOPLE) as Who[]) {
    newKey(who, KEYS[who]);
    ask(who, PEOPLE[who], `basicConstraints=CA:FALSE\nkeyUsage=critical,${who === 'web' ? 'keyAgreement' : 'digitalSignature,nonRepudiation'}`);
    (who === 'expired' ? giveOld : give)(who, 'office');
    run('pkcs12', '-export', '-inkey', `${who}.key`, '-in', `${who}.pem`, '-certfile', 'chain.pem', '-passout', `pass:${KEY_PASSWORD}`, ...(who === 'legacy' ? OLD : []), '-out', `${who}.p12`);
  }
  run('pkcs12', '-export', '-nokeys', '-in', 'rsa.pem', '-passout', `pass:${KEY_PASSWORD}`, '-out', 'no-key.p12');
  writeFileSync(join(folder, 'broken.p12'), 'This is not a certificate');
}
