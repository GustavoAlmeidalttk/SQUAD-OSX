import { C } from "../data/tokens";

export default function ProbBar({ label, value, color }) {
  return (
    <div className="mb-1.5">
      <div className="mb-0.5 flex items-center justify-between text-[11px]" style={{ color: C.muted }}>
        <span>{label}</span>
        <span className="font-mono" style={{ color: C.text }}>{Math.round(value * 100)}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full" style={{ backgroundColor: C.borderSoft }}>
        <div className="h-1.5 rounded-full" style={{ width: `${value * 100}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
