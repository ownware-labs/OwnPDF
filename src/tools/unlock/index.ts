import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { Panel } from './Panel.tsx';
import { unlock } from './tool.ts';
import { words } from './words.ts';

export default defineTool<object>({ logic: unlock, words, Icon, Panel });
