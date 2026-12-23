import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

export const Panel = ({ lang }: PanelProps<object>) => <p className="help">{words[lang].help}</p>;
