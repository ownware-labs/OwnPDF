import { Box, Lines, Stroke, Tag, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={4} y={4} /><Lines x={8} y={9} w={11} n={3} /><Box x={14} y={22} w={28} h={23} paint="g" /><Stroke d="M14 29h28" /><Tag x={18} y={34} text="A" /></ToolIcon>;
