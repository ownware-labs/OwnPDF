import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { workflow } from './tool.ts';
import { words } from './words.ts';

export default defineTool({ logic: workflow, words, Icon, Panel: null });
