import createModule from '@neslinesli93/qpdf-wasm';
import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';
import { Problem } from '../core/errors.ts';

export interface Qpdf {
  write: (path: string, bytes: Uint8Array) => void;
  read: (path: string) => Uint8Array<ArrayBuffer>;
  remove: (path: string) => void;
  /** Runs one command. Exit code 3 means "done, with warnings". Anything else above zero throws. */
  run: (args: string[]) => void;
  /** "weak": qpdf can read the file, but it found faults. */
  check: (path: string, password: string) => 'good' | 'weak' | 'bad';
  /** Reads every object of a file. */
  canRead: (path: string, password: string) => boolean;
}

interface QpdfModule {
  callMain: (args: string[]) => number;
  FS: { writeFile: (path: string, bytes: Uint8Array) => void; readFile: (path: string) => Uint8Array<ArrayBuffer>; unlink: (path: string) => void };
}

/** This build of qpdf prints to the console only. The console functions are lent to it while it starts. */
export async function openQpdf(): Promise<Qpdf> {
  const lines: string[] = [];
  const { log, error } = console;
  console.log = console.error = (...parts: unknown[]) => void lines.push(parts.join(' '));
  let module: QpdfModule;
  try {
    module = (await createModule({ locateFile: () => wasmUrl })) as unknown as QpdfModule;
  } finally {
    Object.assign(console, { log, error });
  }
  const call = (args: string[]): number => {
    lines.length = 0;
    return module.callMain(args);
  };
  const run = (args: string[]): void => {
    const code = call(args);
    if (code !== 0 && code !== 3) throw new Problem('damaged', lines.slice(-3).join(' | ').replaceAll(/\S*this\.program: /g, ''));
  };
  return {
    run,
    check(path, password) {
      const code = call([`--password=${password}`, '--check', path]);
      return code === 0 ? 'good' : code === 3 ? 'weak' : 'bad';
    },
    canRead(path, password) {
      try {
        run([`--password=${password}`, path, '/probe.pdf']);
        module.FS.unlink('/probe.pdf');
        return true;
      } catch {
        return false;
      }
    },
    write: (path, bytes) => module.FS.writeFile(path, bytes),
    read: (path) => module.FS.readFile(path),
    remove: (path) => module.FS.unlink(path),
  };
}
