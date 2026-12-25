import type { ComponentType } from 'react';
import type { Picture } from '../core/marks.ts';
import type { Action } from '../core/session.ts';
import type { Certificate } from '../core/sign/certificate.ts';
import type { Lang, ToolLogic, ToolWords } from '../core/tool.ts';
import type { Doc } from '../core/types.ts';

/** A tool is one folder in src/tools. Its index.ts exports one ToolDef. */

export interface PanelProps<O extends object> {
  options: O;
  set: (patch: Partial<O>) => void;
  lang: Lang;
  docs: Doc[];
  send: (action: Action) => void;
  /** Asks the user for a picture file. The function runs only when a picture was chosen and could be read. */
  pickPicture: (done: (picture: Picture) => void) => void;
  /** Asks the user for a certificate and its password. */
  pickCertificate: (done: (certificate: Certificate) => void) => void;
  /** The settings are for a step of a workflow. No file is open, and any number of files can come. */
  step?: boolean;
}

export interface ToolDef {
  logic: ToolLogic<object>;
  words: Record<Lang, ToolWords>;
  Icon: ComponentType;
  Panel: ComponentType<PanelProps<object>> | null;
}

/** Checks the types of one tool, then forgets the exact option type so that all tools fit in one list. */
export function defineTool<O extends object>(tool: {
  logic: ToolLogic<O>; words: Record<Lang, ToolWords>; Icon: ComponentType; Panel: ComponentType<PanelProps<O>> | null;
}): ToolDef {
  return tool as unknown as ToolDef;
}
