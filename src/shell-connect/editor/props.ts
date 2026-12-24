import type { Action } from '../../core/session.ts';
import type { Lang } from '../../core/tool.ts';
import type { Doc } from '../../core/types.ts';
import type { PanelProps } from '../../shell/toolDef.ts';

export interface EditorProps<O extends object> { lang: Lang; doc: Doc; options: O; set: (patch: Partial<O>) => void; pickPicture: PanelProps<O>['pickPicture'] }
/** For the editor that shows two files. */
export interface PairProps<O extends object> { lang: Lang; docs: Doc[]; options: O; set: (patch: Partial<O>) => void; send: (action: Action) => void }
