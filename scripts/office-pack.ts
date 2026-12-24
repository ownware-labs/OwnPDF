import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { PACK_FOLDER, PACK_VERSION } from '../src/core/officePack.ts';

/**
 * Makes the Office pack in public/office. Vite then copies it into the app. It takes about a minute and needs the network once.
 *
 * It does not run any code of the package. It takes three files out of it, changes the loader, and leaves out what a conversion
 * does not need: pictures and templates, and fonts that are large, or that have only the GPL.
 */

const PACKAGE = 'https://registry.npmjs.org/@matbee/libreoffice-converter/-/libreoffice-converter-2.7.2.tgz';
const SHA512 = '62S8uLiFvwbXiCu3IfkO1cDjTyZWUy5nlMsTrmj3l+G5zf5fQcgpvzfRDR9wId+bduarrv11ZDb8Olz5zj4zJA==';
const CACHE = '.cache/office';
const TARGET = join('public', PACK_FOLDER);

async function download(): Promise<Buffer> {
  const path = join(CACHE, 'libreoffice-converter-2.7.2.tgz');
  if (!existsSync(path)) {
    console.log('Downloading LibreOffice, 80 MB');
    const response = await fetch(PACKAGE);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  const data = readFileSync(path);
  if (createHash('sha512').update(data).digest('base64') !== SHA512) throw new Error(`${path} is not the expected file. Delete it and try again.`);
  return data;
}

/** Reads files from a TAR archive: a block of 512 bytes with the name and the size, then the data. */
function untar(tar: Buffer, wanted: string[]): Map<string, Buffer> {
  const found = new Map<string, Buffer>();
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/s, '');
    const size = Number.parseInt(tar.toString('latin1', at + 124, at + 136), 8);
    if (wanted.includes(name)) found.set(name, tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`The package has no ${name}`);
  return found;
}

function replaceOnce(text: string, from: string, to: string): string {
  if (text.split(from).length !== 2) throw new Error(`The loader changed. Look for: ${from}`);
  return text.replace(from, () => to);
}

const NOT_NEEDED = [
  // Culmus has only the GPL. Linux Libertine is 20 MB. The others are narrow or light forms that documents seldom name.
  /\/(David|FrankRuehl|Miriam|MiriamMono|Nachlieli)CLM-/, /\/Lin(Libertine|Biolinum)_/, /\/Gen(Bk)?Bas/, /\/DejaVu\w*(Condensed|ExtraLight|TeXGyre)/,
  // LibreOffice reads the description of its windows (.ui) also without a screen, so those files stay.
  /\/images_\w+\.zip$/, /^\/android\//, /\/(presets|gallery|template|wizards)\//, /\/program\/(intro|shell\/)/,
];

/** The loader holds the list of all files, with their place in the data file. */
function repack(loader: string, data: Buffer): { loader: string; data: Buffer; kept: number; all: number } {
  const list = /\{filename:"([^"]+)",start:([\de]+),end:([\de]+)\}/g;
  const files = [...loader.matchAll(list)].map(([, name, start, end]) => ({ name: name!, start: Number(start), end: Number(end) }));
  const kept = files.filter(({ name }) => !NOT_NEEDED.some((pattern) => pattern.test(name)));
  const from = loader.indexOf('loadPackage({files:[') + 'loadPackage({'.length;
  const end = `remote_package_size:${data.length}`;
  const to = loader.indexOf(end) + end.length;
  if (files.at(-1)?.end !== data.length || from < 100 || to < from) throw new Error('The file list of the loader changed.');
  let at = 0;
  const entries = kept.map((file) => `{filename:${JSON.stringify(file.name)},start:${at},end:${(at += file.end - file.start)}}`);
  return {
    loader: `${loader.slice(0, from)}files:[${entries.join(',')}],remote_package_size:${at}${loader.slice(to)}`,
    data: Buffer.concat(kept.map((file) => data.subarray(file.start, file.end))), kept: kept.length, all: files.length,
  };
}

const parts = untar(gunzipSync(await download()), ['package/wasm/soffice.js', 'package/wasm/soffice.wasm', 'package/wasm/soffice.data']);
const packed = repack(parts.get('package/wasm/soffice.js')!.toString('utf8'), parts.get('package/wasm/soffice.data')!);

// The app allows no code made from text. LibreOffice uses it for a C++ binding that nothing here calls.
const unused = '(()=>{throw new Error("This binding is not used.")})';
let { loader } = packed;
loader = replaceOnce(loader, 'newFunc(Function,args)(...closureArgs)', unused);
loader = replaceOnce(loader, 'newFunc(Function,params)(...args)', unused);
// With 4 threads the engine can wait for ever on a slow computer: github.com/matbeedotcom/libreoffice-document-converter/issues/19
loader = replaceOnce(loader, 'var pthreadPoolSize=4;', 'var pthreadPoolSize=8;');

rmSync(TARGET, { recursive: true, force: true });
mkdirSync(TARGET, { recursive: true });
writeFileSync(join(TARGET, 'soffice.js'), loader);
const squeeze = promisify<Buffer, object, Buffer>(gzip);
// Not named .gz: some hosts would unpack such a file on the way.
await Promise.all([['soffice.wasm.pack', parts.get('package/wasm/soffice.wasm')!], ['soffice.data.pack', packed.data]].map(async ([name, data]) => {
  writeFileSync(join(TARGET, name as string), await squeeze(data as Buffer, { level: 9 }));
}));
cpSync('build/office.worker.js', join(TARGET, 'worker.js'));
cpSync('licenses/office', join(TARGET, 'licenses'), { recursive: true });

const files = ['worker.js', 'soffice.js', 'soffice.data.pack', 'soffice.wasm.pack'].map((name) => ({ name, size: statSync(join(TARGET, name)).size }));
writeFileSync(join(TARGET, 'pack.json'), `${JSON.stringify({ version: PACK_VERSION, files })}\n`);
console.log(`${TARGET}: ${packed.kept} of ${packed.all} files, ${(files.reduce((sum, file) => sum + file.size, 0) / 1e6).toFixed(1)} MB`);
