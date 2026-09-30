import { C, STATE_COLOR } from "../data/tokens";

export default function Badge({ state }) {
  const color = STATE_COLOR[state] || C.muted;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={{ backgroundColor: `${color}1A`, color, border: `1px solid ${color}55` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      {state}
    </span>
  );
}
