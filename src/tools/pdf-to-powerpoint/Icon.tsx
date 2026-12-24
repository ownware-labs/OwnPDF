import { Box, Lines, Stroke, Tag, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={4} y={4} w={16} h={23} /><Lines x={7.5} y={10} w={9} /><Box x={19} y={13} w={24} h={19} paint="g" /><Stroke d="M26 28v-5M31 28v-10M36 28v-7" /><Tag x={17} y={31} text="PPT" /></ToolIcon>;
