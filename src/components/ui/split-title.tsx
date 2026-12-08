type Props = { lead: string; rest: string; level?: 1 | 2 };
export function SplitTitle({ lead, rest, level = 2 }: Props) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <Heading>
      {lead} <span>{rest}</span>
    </Heading>
  );
}
