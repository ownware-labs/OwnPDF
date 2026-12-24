import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';

/** Extracts the release ZIP, starts the launcher for this system and reads some files through it. */

const PORT = 5237;
const zips = readdirSync('release').filter((name) => name.endsWith('.zip')).sort();
// The full ZIP has everything that the small one has.
const zip = zips.filter((name) => name.endsWith('-full.zip')).at(-1) ?? zips.at(-1);
if (!zip) throw new Error('Run "npm run release" first.');
const dir = mkdtempSync(join(tmpdir(), 'ownpdf-'));
for (const [name, bytes] of Object.entries(unzipSync(new Uint8Array(readFileSync(join('release', zip)))))) {
  mkdirSync(dirname(join(dir, name)), { recursive: true });
  writeFileSync(join(dir, name), bytes);
}
const root = join(dir, zip.replace(/(-full)?\.zip$/, ''));
const windows = process.platform === 'win32';
const launcher = windows
  ? spawn('cmd.exe', ['/d', '/c', '.\\OwnPDF.cmd', '-Port', String(PORT), '-NoBrowser'], { cwd: root, stdio: 'inherit' })
  : spawn('sh', ['OwnPDF.command', String(PORT)], { cwd: root, stdio: 'inherit', env: { ...process.env, OWNPDF_NO_BROWSER: '1' }, detached: true });

const get = (path: string) => fetch(`http://localhost:${PORT}/${path}`);
const expect = (ok: boolean, what: string) => {
  if (!ok) throw new Error(`Failed: ${what}`);
  console.log(`ok: ${what}`);
};
try {
  let page: Response | null = null;
  for (let i = 0; i < 60 && !page; i += 1) page = await get('').catch(() => new Promise<null>((resolve) => { setTimeout(() => resolve(null), 250); }));
  expect((await page?.text())?.includes('<title>OwnPDF') === true, 'the page opens');
  const script = readdirSync(join(root, 'app/assets')).find((name) => /^index-.*\.js$/.test(name))!;
  expect((await get(`assets/${script}`)).headers.get('content-type')?.includes('javascript') === true, 'scripts have the right type');
  const wasm = readdirSync(join(root, 'app/assets')).find((name) => /^qpdf-.*\.wasm$/.test(name))!;
  expect((await (await get(`assets/${wasm}`)).arrayBuffer()).byteLength === readFileSync(join(root, 'app/assets', wasm)).length, 'large files arrive whole');
  if (zip.endsWith('-full.zip')) {
    const pack = await get('office/soffice.wasm.pack');
    expect((await pack.arrayBuffer()).byteLength === readFileSync(join(root, 'app/office/soffice.wasm.pack')).length, 'the Office pack arrives whole');
    // The service worker adds these headers where the launcher cannot.
    if (windows) expect(pack.headers.get('cross-origin-embedder-policy') === 'require-corp', 'the headers for the Office tools are there');
  }
  expect((await get('missing.txt')).status === 404, 'a missing file gives 404');
  const outside = await get('..%2fREADME.txt');
  expect(!outside.ok && !(await outside.text()).includes('OwnPDF.cmd'), 'files outside the app folder stay closed');
} finally {
  if (windows) spawnSync('taskkill', ['/pid', String(launcher.pid), '/t', '/f']);
  else process.kill(-launcher.pid!);
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  rmSync(dir, { recursive: true, force: true });
}
process.exit(0);
