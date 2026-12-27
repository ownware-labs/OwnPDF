import { execFileSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Builds the app for Android and signs it: npm run android:release -- <key file>
 * The key file is a key store, or a key without a password (.pk8) with its certificate (.x509.pem) beside it.
 * Android's own tool asks for the password of a key store. This script never sees it, and the key stays on the computer of its owner.
 * A phone takes an update only with the same key, so the first release writes the fingerprint of the key into FINGERPRINT, and later ones compare it.
 */

const FINGERPRINT = 'android/release-key.sha256';
const TOOLS = '36.0.0';
const WINDOWS = process.platform === 'win32';

const [keyFile] = process.argv.slice(2);
if (!keyFile || !existsSync(keyFile)) throw new Error('Give the file with your key: npm run android:release -- <key file>. docs/RELEASING.md says how to make one.');
const certificate = keyFile.endsWith('.pk8') ? keyFile.replace(/\.pk8$/, '.x509.pem') : null;
if (certificate && !existsSync(certificate)) throw new Error(`The certificate of this key is missing: ${certificate}`);
const signWith = certificate ? ['--key', resolve(keyFile), '--cert', resolve(certificate)] : ['--ks', resolve(keyFile)];
const sdk = process.env.ANDROID_HOME ?? (WINDOWS ? join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk') : '');
const signer = join(sdk, 'build-tools', TOOLS, 'lib', 'apksigner.jar');
if (!existsSync(signer)) throw new Error(`Android's build tools ${TOOLS} are missing. Set ANDROID_HOME to the folder of the Android SDK.`);
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';

execSync('npm run android:web', { stdio: ['ignore', 'inherit', 'inherit'] });
const [command, ...start] = WINDOWS ? ['cmd', '/c', '.\\gradlew.bat'] : ['./gradlew'];
execFileSync(command!, [...start, 'clean', 'testReleaseUnitTest', 'lintRelease', 'assembleRelease', '-q'], { cwd: 'android', stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, ANDROID_HOME: sdk } });

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const name = `OwnPDF-${version}.apk`;
const target = join('release', name);
mkdirSync('release', { recursive: true });
rmSync(target, { force: true });
execFileSync(java, ['-jar', signer, 'sign', ...signWith, '--v4-signing-enabled', 'false', '--out', target, 'android/app/build/outputs/apk/release/app-release-unsigned.apk'], { stdio: 'inherit' });

const report = execFileSync(java, ['-jar', signer, 'verify', '--print-certs', target], { encoding: 'utf8' });
const key = /certificate SHA-256 digest: ([0-9a-f]{64})/.exec(report)?.[1];
const known = existsSync(FINGERPRINT) ? readFileSync(FINGERPRINT, 'utf8').trim() : null;
if (!key || (known && known !== key)) {
  rmSync(target);
  throw new Error(`This is not the key of the earlier releases, so no phone would take the update. Expected ${known}, found ${key}.`);
}
if (!known) {
  writeFileSync(FINGERPRINT, `${key}\n`);
  console.log(`First release with this key. Commit ${FINGERPRINT}, and keep a copy of the key in a safe place.`);
}
const sum = createHash('sha256').update(readFileSync(target)).digest('hex');
writeFileSync(`${target}.sha256`, `${sum}  ${name}\n`);
console.log(`${target}\nSHA-256 of the file: ${sum}\nSHA-256 of the key:  ${key}`);
