import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { deletePages } from './tool.ts';
import { words } from './words.ts';

export default defineTool({ logic: deletePages, words, Icon, Panel: null });
