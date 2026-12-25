import { Box, Cut, Lines, Mark, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={7} y={5} w={31} h={39} /><Lines x={12} y={13} w={21} n={7} /><Mark x={12} y={17} w={21} paint="y" /><Mark x={12} y={29} w={13} paint="y" /><Cut d="M11 18.500h23M11 30.500h15" /></ToolIcon>;
