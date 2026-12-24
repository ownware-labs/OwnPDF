import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { Panel } from './Panel.tsx';
import { powerpointToPdf } from './tool.ts';
import { words } from './words.ts';

export default defineTool({ logic: powerpointToPdf, words, Icon, Panel });
