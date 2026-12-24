import { Box, Lines, Stroke, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={5} y={6} w={25} h={35} paint="g" /><Lines x={10} y={13} w={15} n={4} /><Stroke d="M31 27v-6a5.500 5.500 0 0 1 11 0v2" /><Box x={20} y={27} w={19} h={15} paint="y" /><Stroke d="M29.500 33v4" /></ToolIcon>;
