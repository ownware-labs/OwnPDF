import { Box, Lines, Mark, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={3} y={10} w={18} h={28} /><Box x={24} y={10} w={18} h={28} /><Mark x={6} y={21} w={9} paint="y" /><Mark x={27} y={21} w={12} paint="g" /><Lines x={6} y={17} w={12} n={5} gap={5} /><Lines x={27} y={17} w={12} n={5} gap={5} /></ToolIcon>;
