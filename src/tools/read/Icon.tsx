import { Lines, ToolIcon } from '../../shell/iconParts.tsx';

export const Icon = () => (
  <ToolIcon>
    <path className="i-p" d="M22.5 12c-5-4-11-4-17-3v27c6-1 12-1 17 3z" /><path className="i-p" d="M22.5 12c5-4 11-4 17-3v27c-6-1-12-1-17 3z" />
    <Lines x={9} y={16} w={10} n={4} gap={5} /><Lines x={26} y={16} w={10} n={4} gap={5} />
  </ToolIcon>
);
