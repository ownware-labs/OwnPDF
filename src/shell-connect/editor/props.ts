import type { Action } from '../../core/session.ts';
import type { Certificate } from '../../core/sign/certificate.ts';
import type { Lang } from '../../core/tool.ts';
import type { Doc } from '../../core/types.ts';
import type { PanelProps } from '../../shell/toolDef.ts';

/** "signer" gives the certificate that the user opened last. */
export interface EditorProps<O extends object> { lang: Lang; doc: Doc; options: O; set: (patch: Partial<O>) => void; pickPicture: PanelProps<O>['pickPicture']; signer: () => Certificate | null }
/** For the editor that shows two files. */
export interface PairProps<O extends object> { lang: Lang; docs: Doc[]; options: O; set: (patch: Partial<O>) => void; send: (action: Action) => void }
