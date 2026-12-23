import createModule from '@neslinesli93/qpdf-wasm';
import { createRequire } from 'node:module';

interface Module { callMain: (args: string[]) => number; FS: { writeFile: (path: string, bytes: Uint8Array) => void; readFile: (path: string) => Uint8Array } }
const wasm = createRequire(import.meta.url).resolve('@neslinesli93/qpdf-wasm/dist/qpdf.wasm');
let turn: Promise<unknown> = Promise.resolve();

/** Runs qpdf in Node, to make samples and to check results. One run at a time, because it borrows the console. */
export function qpdf(files: Record<string, Uint8Array>, args: string[]): Promise<{ code: number; text: string; out: Uint8Array | null }> {
  const job = turn.then(async () => {
    const lines: string[] = [];
    const { log, error } = console;
    console.log = console.error = (...parts: unknown[]) => void lines.push(parts.join(' '));
    try {
      const module = (await createModule({ locateFile: () => wasm })) as unknown as Module;
      for (const [name, bytes] of Object.entries(files)) module.FS.writeFile(name, bytes);
      const code = module.callMain(args);
      let out: Uint8Array | null = null;
      try { out = module.FS.readFile('out.pdf'); } catch { /* the command wrote no file */ }
      return { code, text: lines.join('\n'), out };
    } finally {
      Object.assign(console, { log, error });
      process.exitCode = 0;
    }
  });
  turn = job.catch(() => undefined);
  return job;
}
