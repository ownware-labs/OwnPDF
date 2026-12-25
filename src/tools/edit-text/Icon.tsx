import { Box, Lines, Mark, Stroke, ToolIcon } from '../../shell/iconParts.tsx';

/** A page with one line that is written again, and the cursor at its end. */
export const Icon = () => <ToolIcon><Box x={7} y={5} w={31} h={39} /><Lines x={12} y={13} w={21} n={2} /><Mark x={12} y={25} w={14} paint="g" /><Lines x={12} y={33} w={21} n={2} /><Stroke d="M30.500 18.500v13M28 17.500q2.500 0 2.500 2q0-2 2.500-2M28 32.500q2.500 0 2.500-2q0 2 2.500 2" /></ToolIcon>;
