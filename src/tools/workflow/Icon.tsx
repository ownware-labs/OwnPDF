import { Box, Stroke, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => (
  <ToolIcon>
    <Box x={3} y={6} w={14} h={19} /><Box x={28} y={6} w={14} h={19} paint="y" /><Box x={15} y={27} w={15} h={20} paint="g" />
    <Stroke d="M19 13h6M22.500 10.500l2.500 2.500-2.500 2.500" /><Stroke d="M35 29v7h-3" />
  </ToolIcon>
);
/** A workflow that is ready to use. */
export const SavedIcon = () => (
  <ToolIcon>
    <Box x={4} y={5} w={15} h={20} /><Box x={15} y={14} w={15} h={20} paint="y" /><Box x={26} y={23} w={15} h={20} paint="g" />
  </ToolIcon>
);
