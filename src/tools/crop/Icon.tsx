import { Box, Cut, Lines, Stroke, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={7} y={4} w={31} h={41} /><Box x={13} y={12} w={19} h={24} paint="g" /><Lines x={17} y={19} w={11} n={3} /><Cut d="M13 4v41M32 4v41M7 12h31M7 36h31" /><Stroke d="M13 12h5m-5 0v5M32 36h-5m5 0v-5" /></ToolIcon>;
