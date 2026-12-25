import type { Doc } from '../core/types.ts';
import type { JobFile } from '../engines/protocol.ts';
import { view } from '../engines/viewClient.ts';

/** A document of the screen, as a job needs it. */
export const jobFile = (doc: Doc): JobFile => ({ ...view.source(doc.id)!, id: doc.id, name: doc.name, kind: doc.kind, format: doc.format, guarded: doc.guard !== 'none' });
