import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync, type Zippable } from 'fflate';

/**
 * Packs the built app and its launchers into release/OwnPDF-<version>.zip. Run "npm run build" first.
 * A build with the Office pack also gives OwnPDF-<version>-full.zip. The Office tools work only in that one.
 */

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const folder = `OwnPDF-${version}`;
// The time of the last commit, so that the same commit always gives the same ZIP file.
const mtime = new Date(Number(execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' })) * 1000);
const UNIX = 3;

const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
const app = walk('dist').map((path) => ({ path, name: relative('dist', path).replaceAll('\\', '/') }));
const office = app.filter(({ name }) => name.startsWith('office/'));

function pack(parts: typeof app, target: string): void {
  const files: Zippable = {};
  const add = (name: string, path: string, mode = 0o644) => {
    // The parts of the Office pack are already compressed.
    files[`${folder}/${name}`] = [new Uint8Array(readFileSync(path)), { mtime, os: UNIX, attrs: ((0o100000 | mode) << 16) >>> 0, level: name.endsWith('.pack') ? 0 : 9 }];
  };
  for (const { name, path } of parts) add(`app/${name}`, path);
  for (const name of ['OwnPDF.cmd', 'serve.ps1', 'README.txt']) add(name, join('launcher', name));
  add('OwnPDF.command', join('launcher', 'OwnPDF.command'), 0o755);
  for (const name of ['LICENSE', 'THIRD_PARTY_LICENSES.md']) add(name, name);
  const zip = zipSync(files);
  writeFileSync(join('release', target), zip);
  writeFileSync(join('release', `${target}.sha256`), `${createHash('sha256').update(zip).digest('hex')}  ${target}\n`);
  console.log(`release/${target}: ${Object.keys(files).length} files, ${(zip.length / 1e6).toFixed(1)} MB`);
}

mkdirSync('release', { recursive: true });
pack(app.filter((file) => !office.includes(file)), `${folder}.zip`);
if (office.length) pack(app, `${folder}-full.zip`);
else console.log('No full ZIP: this build has no Office pack. Run "npm run office" before the build to get it.');
