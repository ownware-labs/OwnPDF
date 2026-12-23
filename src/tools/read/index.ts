import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { read } from './tool.ts';
import { words } from './words.ts';

export default defineTool({ logic: read, words, Icon, Panel: null });
