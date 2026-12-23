import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync, type Zippable } from 'fflate';

/** Packs the built app and its launchers into release/OwnPDF-<version>.zip. Run "npm run build" first. */

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const folder = `OwnPDF-${version}`;
// The time of the last commit, so that the same commit always gives the same ZIP file.
const mtime = new Date(Number(execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' })) * 1000);
const files: Zippable = {};
const UNIX = 3;
const add = (name: string, path: string, mode = 0o644) => {
  files[`${folder}/${name}`] = [new Uint8Array(readFileSync(path)), { mtime, os: UNIX, attrs: ((0o100000 | mode) << 16) >>> 0 }];
};

const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
for (const path of walk('dist')) add(`app/${relative('dist', path).replaceAll('\\', '/')}`, path);
for (const name of ['OwnPDF.cmd', 'serve.ps1', 'README.txt']) add(name, join('launcher', name));
add('OwnPDF.command', join('launcher', 'OwnPDF.command'), 0o755);
for (const name of ['LICENSE', 'THIRD_PARTY_LICENSES.md']) add(name, name);

const zip = zipSync(files, { level: 9 });
mkdirSync('release', { recursive: true });
const target = join('release', `${folder}.zip`);
writeFileSync(target, zip);
writeFileSync(`${target}.sha256`, `${createHash('sha256').update(zip).digest('hex')}  ${folder}.zip\n`);
console.log(`${target}: ${Object.keys(files).length} files, ${(zip.length / 1e6).toFixed(1)} MB`);
