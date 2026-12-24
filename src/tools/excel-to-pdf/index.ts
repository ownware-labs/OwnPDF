import { defineTool } from '../../shell/toolDef.ts';
import { Icon } from './Icon.tsx';
import { Panel } from './Panel.tsx';
import { excelToPdf } from './tool.ts';
import { words } from './words.ts';

export default defineTool({ logic: excelToPdf, words, Icon, Panel });
