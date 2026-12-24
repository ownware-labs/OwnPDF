import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

const listFiles = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? listFiles(path) : [path];
});

/** pdf.js loads these by name at run time, so they are copied as they are. */
export function pdfjsFiles(): Plugin {
  return {
    name: 'ownpdf-pdfjs-files',
    buildStart() {
      const from = resolve('node_modules/pdfjs-dist');
      const to = resolve('public/vendor/pdfjs');
      rmSync(to, { recursive: true, force: true });
      for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
        mkdirSync(join(to, dir), { recursive: true });
        cpSync(join(from, dir), join(to, dir), { recursive: true });
      }
    },
  };
}

/** Writes sw.js after the build, with every file of the app and a version made from their contents. */
export function serviceWorker(): Plugin {
  return {
    name: 'ownpdf-service-worker',
    apply: 'build',
    enforce: 'post',
    writeBundle(options) {
      const dir = options.dir!;
      if (!statSync(join(dir, 'index.html'), { throwIfNoEntry: false })) return;
      // The Office pack is large, so it is stored only when the user asks for it.
      const files = listFiles(dir).filter((path) => !path.endsWith('sw.js') && !path.startsWith(join(dir, 'office'))).sort();
      const hash = createHash('sha256');
      for (const path of files) hash.update(relative(dir, path)).update(readFileSync(path));
      const names = files.map((path) => `./${relative(dir, path).replaceAll('\\', '/')}`).filter((name) => name !== './index.html');
      const source = readFileSync(resolve('build/sw.template.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 16)).replace('__FILES__', JSON.stringify(['./', ...names]));
      writeFileSync(join(dir, 'sw.js'), source);
    },
  };
}
