import { Problem } from '../../core/errors.ts';
import { withExtension } from '../../core/fileNames.ts';
import { mustRepeat } from '../../core/password.ts';
import { eachPdfName, type ToolLogic } from '../../core/tool.ts';
import type { Lock } from '../../core/types.ts';

export interface ProtectOptions {
  /** Ask for a password to open the file. */
  ask: boolean; password: string; repeat: string;
  /** Limit what a reader allows. The owner password lifts the limits. */
  limit: boolean; owner: string; print: boolean; copy: boolean; change: boolean;
}

/** The PDF standard uses no more bytes of a password. */
const MAX_BYTES = 127;
const byteLength = (text: string): number => Array.from(text).reduce((sum, letter) => {
  const code = letter.codePointAt(0)!;
  return sum + (code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4);
}, 0);

export function makeLock({ ask, password, repeat, limit, owner, print, copy, change }: ProtectOptions): Lock {
  if (!ask && !limit) throw new Problem('password-missing');
  if (ask) {
    if (!password) throw new Problem('password-missing');
    mustRepeat(password, repeat);
  }
  const open = ask ? password : '';
  if (limit) {
    if (print && copy && change) throw new Problem('limits-missing');
    if (!owner) throw new Problem('owner-missing');
    if (owner === open) throw new Problem('owner-same');
  }
  if (Math.max(byteLength(open), byteLength(limit ? owner : '')) > MAX_BYTES) throw new Problem('password-long');
  return limit ? { open, owner, print, copy, change } : { open, owner: open, print: true, copy: true, change: true };
}

export const protect: ToolLogic<ProtectOptions> = {
  manifest: { id: 'protect', category: 'protect', order: 1, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, step: { makes: 'pdf', only: 'last', secrets: { password: 'open', repeat: 'open', owner: 'owner' } } },
  defaults: { ask: true, password: '', repeat: '', limit: false, owner: '', print: true, copy: false, change: false },
  plan(input) {
    const names = eachPdfName(input);
    return { kind: 'security', lock: makeLock(input.options), archive: withExtension(input.suffix, 'zip'), outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })) };
  },
};
