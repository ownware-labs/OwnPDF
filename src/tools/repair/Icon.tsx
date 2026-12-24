import { Box, Cut, Lines, Stroke, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={3} y={8} /><Lines x={6} y={13} w={11} n={2} /><Cut d="M3 23l5-2.500 4 4 4-4 4 2.500" /><Box x={25} y={17} paint="g" /><Lines x={28} y={22} w={11} n={4} /><Stroke d="M26 7h7v5m0 0l-3-3m3 3l3-3" /></ToolIcon>;
