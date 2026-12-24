import { Box, Lines, Stroke, Tag, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={8} y={1} w={19} h={27} /><Box x={4} y={4} w={19} h={27} /><Lines x={7.5} y={10} w={11} /><Tag x={1} y={24} text="ZIP" /><Box x={28} y={15} w={16} h={23} paint="g" /><Stroke d="M31.5 21h9M31.5 25.5h9M31.5 30h5" /></ToolIcon>;
