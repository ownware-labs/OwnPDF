import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

/** OpenSSL makes the test certificates and checks the signatures. It is on Linux and macOS, and on Windows it comes with Git. */

const PLACES = ['C:/Program Files/Git/mingw64/bin/openssl.exe', 'C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/OpenSSL/bin/openssl.exe'];
let program: string | null = null;

function find(): string {
  for (const place of ['openssl', ...PLACES.filter((path) => existsSync(path))]) {
    try {
      // The LibreSSL of macOS cannot check this kind of signature.
      if (execFileSync(place, ['version'], { encoding: 'utf8', stdio: 'pipe' }).startsWith('OpenSSL 3')) return place;
    } catch { /* look in the next place */ }
  }
  throw new Error('The tests need OpenSSL 3. On Windows it comes with Git, on macOS: brew install openssl.');
}

/** Runs one command. It throws with the message of OpenSSL when the command fails. */
export const openssl = (cwd: string, ...args: string[]): Buffer => execFileSync((program ??= find()), args, { cwd, stdio: 'pipe' });
