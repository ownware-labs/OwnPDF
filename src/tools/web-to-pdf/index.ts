import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { webToPdf } from './tool.ts';
import { words } from './words.ts';

export default defineTool({ logic: webToPdf, words, Icon, Panel: null });
