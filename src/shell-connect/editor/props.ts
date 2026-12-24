import type { Lang } from '../../core/tool.ts';
import type { Doc } from '../../core/types.ts';
import type { PanelProps } from '../../shell/toolDef.ts';

export interface EditorProps<O extends object> { lang: Lang; doc: Doc; options: O; set: (patch: Partial<O>) => void; pickPicture: PanelProps<O>['pickPicture'] }
