import { Box, Lines, Stroke, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={5} y={6} w={25} h={35} /><Lines x={10} y={13} w={15} n={4} /><Stroke d="M26 27v-4a5.5 5.5 0 0 1 11 0v4" /><Box x={22} y={27} w={19} h={15} paint="g" /><Stroke d="M31.500 33v4" /></ToolIcon>;
