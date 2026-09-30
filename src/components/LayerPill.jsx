import { Radio, Share2 } from "lucide-react";
import { C } from "../data/tokens";

export default function LayerPill({ camada }) {
  const isVoz = camada === "voz";
  const color = isVoz ? C.voz : C.peering;
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
      style={{ color, backgroundColor: `${color}14` }}
    >
      {isVoz ? <Radio size={11} /> : <Share2 size={11} />}
      {isVoz ? "Voz" : "Peering"}
    </span>
  );
}
