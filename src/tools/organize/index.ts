import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { Panel } from './Panel.tsx';
import { organize } from './tool.ts';
import { words } from './words.ts';

export default defineTool({ logic: organize, words, Icon, Panel: Panel });
