import { AlertTriangle, Landmark, Cable, Package, Compass } from "lucide-react";
import { C } from "../data/tokens";

const CONFIG = {
  "S/P Problem/Issue Management": { icon: AlertTriangle, color: C.critico },
  "S/P Settlements & Billing Management": { icon: Landmark, color: C.atencao },
  "S/P Interface Management": { icon: Cable, color: C.peering },
  "S/P Development & Management": { icon: Package, color: C.voz },
  "S/P Strategy & Planning": { icon: Compass, color: C.normal },
};

export default function IntentBadge({ subprocesso }) {
  const cfg = CONFIG[subprocesso] || { icon: Compass, color: C.muted };
  const Icon = cfg.icon;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
      style={{ backgroundColor: `${cfg.color}14`, color: cfg.color, border: `1px solid ${cfg.color}44` }}
      title="Subprocesso eTOM S/PRM identificado pelo classificador de intenção"
    >
      <Icon size={11} />
      {subprocesso}
    </span>
  );
}
