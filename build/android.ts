import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

const ALL = "'./*/index.ts'";

/** WebView has no shared memory for LibreOffice. So the Android app is built without the tools that need it, and shows no button that cannot work. */
export function withoutOffice(): Plugin {
  return {
    name: 'ownpdf-without-office',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/tools/registry.ts')) return null;
      const tools = resolve('src/tools');
      const office = readdirSync(tools).filter((name) => existsSync(join(tools, name, 'tool.ts')) && readFileSync(join(tools, name, 'tool.ts'), 'utf8').includes('needsOffice: true'));
      if (!office.length || !code.includes(ALL)) throw new Error('The Office tools were not found.');
      return { code: code.replace(ALL, `[${[ALL, ...office.map((name) => `'!./${name}/index.ts'`)].join(', ')}]`), map: null };
    },
  };
}

const PASS_ON = `// Android asks the app for the files of the page and of the service worker, but not for those of a worker inside a worker (OCR).
// So every request goes through here. It keeps no copies: all files are in the app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => event.respondWith(fetch(event.request)));
`;

/** The service worker of the Android app. */
export function passOnWorker(): Plugin {
  return {
    name: 'ownpdf-pass-on-worker',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: PASS_ON });
    },
  };
}
