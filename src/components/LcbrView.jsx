import { Info, ArrowRight } from "lucide-react";
import { C } from "../data/tokens";
import { LCBR_RECS } from "../data/mockLcbr";
import LayerPill from "./LayerPill";
import AssistantPanel from "./AssistantPanel";

export default function LcbrView({ assistant }) {
  return (
    <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-5">
      <div className="flex min-h-0 flex-col gap-2 lg:col-span-3">
        <div className="flex items-center gap-2 text-xs" style={{ color: C.mutedSoft }}>
          <Info size={13} />
          Modo consultivo — recomendações exibidas para validação do operador, sem aplicação automática.
        </div>
        <div className="flex-1 space-y-1.5 overflow-y-auto pr-1" style={{ minHeight: 0 }}>
          {LCBR_RECS.map((r, i) => (
            <div key={i} className="rounded-lg p-2.5" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
              <div className="mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <LayerPill camada={r.camada} />
                  <p className="text-xs" style={{ color: C.text }}>{r.destino}</p>
                </div>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-mono"
                  style={{ color: C.normal, backgroundColor: `${C.normal}14`, border: `1px solid ${C.normal}44` }}
                >
                  {r.economia}
                </span>
              </div>
              <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center">
                <div className="flex-1 rounded-md p-2" style={{ backgroundColor: C.panel2 }}>
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: C.mutedSoft }}>Rota atual</p>
                  <p className="mt-0.5 text-xs" style={{ color: C.text }}>{r.atual}</p>
                  <p className="mt-0.5 font-mono text-[11px]" style={{ color: C.muted }}>{r.custoAtual}</p>
                </div>
                <ArrowRight size={14} className="mx-auto shrink-0" style={{ color: C.mutedSoft }} />
                <div className="flex-1 rounded-md p-2" style={{ backgroundColor: `${C.normal}0E`, border: `1px solid ${C.normal}33` }}>
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: C.normal }}>Rota recomendada</p>
                  <p className="mt-0.5 text-xs" style={{ color: C.text }}>{r.recomendada}</p>
                  <p className="mt-0.5 font-mono text-[11px]" style={{ color: C.muted }}>{r.custoRec}</p>
                </div>
              </div>
              <p className="mt-1.5 text-[11px]" style={{ color: C.muted }}><span style={{ color: C.mutedSoft }}>Motivo: </span>{r.motivo}</p>
              {assistant && (
                <button
                  onClick={() => assistant.onQuickPrompt(`Por que a rota para ${r.destino} foi recomendada?`, { lcbrIndex: i })}
                  className="mt-1.5 w-full rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:w-auto"
                  style={{ backgroundColor: `${C.peering}14`, color: C.peering, border: `1px solid ${C.peering}44` }}
                >
                  Perguntar ao Assistente
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <AssistantPanel {...assistant} className="lg:col-span-2" />
    </div>
  );
}
