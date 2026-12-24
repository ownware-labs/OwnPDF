import { Box, Stroke, Tag, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={2} y={6} w={23} h={18} /><path className="i-s" d="M8 21v-5M12 21v-9M16 21v-7" /><Tag x={1} y={24} text="PPT" /><Box x={28} y={15} w={16} h={23} paint="g" /><Stroke d="M31.5 21h9M31.5 25.5h9M31.5 30h5" /></ToolIcon>;
