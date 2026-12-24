import { Box, Lines, Stroke, Tag, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => <ToolIcon><Box x={4} y={4} w={16} h={23} /><Lines x={7.5} y={10} w={9} /><Box x={23} y={11} w={19} h={27} paint="g" /><Stroke d="M26.500 17h12M26.500 21.500h12M26.500 26h7" /><Tag x={17} y={31} text="TXT" /></ToolIcon>;
