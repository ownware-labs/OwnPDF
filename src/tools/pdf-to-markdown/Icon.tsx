import { Box, Lines, Stroke, Tag, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={4} y={4} w={16} h={23} /><Lines x={7.5} y={10} w={9} /><Box x={23} y={11} w={19} h={27} paint="g" /><Stroke d="M27 16v8M30.500 16v8M25.500 18.500h7M25.500 21.500h7M35 20h4.500M26.500 28h12" /><Tag x={17} y={31} text="MD" /></ToolIcon>;
