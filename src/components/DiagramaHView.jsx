import { useState } from "react";
import { Info, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { C } from "../data/tokens";
import { CENARIOS_H, NODOS_H } from "../data/mockDiagramaH";
import AssistantPanel from "./AssistantPanel";

const noPorId = (id) => NODOS_H.find((n) => n.id === id);

export default function DiagramaHView({ assistant }) {
  const [selecionado, setSelecionado] = useState({ tipo: "cenario", dado: CENARIOS_H.find((c) => c.id === "saida") });

  const ativo = selecionado.tipo === "cenario" ? selecionado.dado.id : null;

  function selecionarCenario(c) {
    setSelecionado({ tipo: "cenario", dado: c });
  }
  function selecionarNo(id) {
    setSelecionado({ tipo: "no", dado: noPorId(id) });
  }

  return (
    <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-5">
      <div className="rounded-lg p-3 lg:col-span-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
        <svg width="100%" viewBox="0 0 640 260" style={{ backgroundColor: C.canvas, borderRadius: 8 }}>
          <defs>
            {CENARIOS_H.map((c) => (
              <marker key={c.id} id={`arrow-${c.id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M1 1L9 5L1 9" fill="none" stroke={c.cor} strokeWidth="1.6" />
              </marker>
            ))}
          </defs>

          {/* Rede Própria */}
          <rect x="30" y="20" width="140" height="170" rx="9" fill={C.panel2} stroke={C.border} strokeWidth="1.5" />
          <text x="100" y="38" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={C.text}>Rede Própria (ISP)</text>

          <g className="cursor-pointer" onClick={() => selecionarNo("pop-a")}>
            <circle cx="68" cy="75" r="11" fill={C.canvasFill} stroke={selecionado.dado?.id === "pop-a" ? C.accent : C.muted} strokeWidth={selecionado.dado?.id === "pop-a" ? 2 : 1.2} />
            <text x="68" y="96" textAnchor="middle" fontSize="8" fill={C.muted} fontFamily="ui-monospace, monospace">POP-A</text>
          </g>
          <g className="cursor-pointer" onClick={() => selecionarNo("pop-b")}>
            <circle cx="130" cy="75" r="11" fill={C.canvasFill} stroke={selecionado.dado?.id === "pop-b" ? C.accent : C.muted} strokeWidth={selecionado.dado?.id === "pop-b" ? 2 : 1.2} />
            <text x="130" y="96" textAnchor="middle" fontSize="8" fill={C.muted} fontFamily="ui-monospace, monospace">POP-B</text>
          </g>
          <g className="cursor-pointer" onClick={() => selecionarNo("as-isp")}>
            <circle cx="100" cy="165" r="11" fill={C.canvasFill} stroke={selecionado.dado?.id === "as-isp" ? C.accent : C.muted} strokeWidth={selecionado.dado?.id === "as-isp" ? 2 : 1.2} />
            <text x="100" y="184" textAnchor="middle" fontSize="8" fill={C.muted} fontFamily="ui-monospace, monospace">AS ISP</text>
          </g>

          {/* Tráfego interno */}
          <path onClick={() => selecionarCenario(CENARIOS_H[0])} className="cursor-pointer" d="M 68 86 Q 45 130 92 156" fill="none" stroke={C.voz}
            strokeWidth={ativo === "interno" ? 2.6 : 1.4} opacity={ativo === "interno" ? 1 : 0.35} markerEnd="url(#arrow-interno)" />

          <line x1="170" y1="130" x2="294" y2="130" stroke={C.borderSoft} strokeWidth="7" />
          <polygon className="cursor-pointer" onClick={() => selecionarNo("poi")} points="330,104 366,130 330,156 294,130" fill={C.canvasFill} stroke={selecionado.dado?.id === "poi" ? C.accent : C.text} strokeWidth={selecionado.dado?.id === "poi" ? 2 : 1.4} />
          <text x="330" y="134" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={C.text} pointerEvents="none">POI</text>
          <line x1="366" y1="130" x2="490" y2="130" stroke={C.borderSoft} strokeWidth="7" />

          {/* Rede Integrada */}
          <rect x="470" y="20" width="140" height="170" rx="9" fill={C.panel2} stroke={C.border} strokeWidth="1.5" />
          <text x="540" y="38" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={C.text}>Rede Integrada</text>

          <g className="cursor-pointer" onClick={() => selecionarNo("as-peer")}>
            <circle cx="540" cy="75" r="11" fill={C.canvasFill} stroke={selecionado.dado?.id === "as-peer" ? C.accent : C.muted} strokeWidth={selecionado.dado?.id === "as-peer" ? 2 : 1.2} />
            <text x="540" y="96" textAnchor="middle" fontSize="8" fill={C.muted} fontFamily="ui-monospace, monospace">AS Peer</text>
          </g>
          <g className="cursor-pointer" onClick={() => selecionarNo("upstream")}>
            <circle cx="540" cy="165" r="11" fill={C.canvasFill} stroke={selecionado.dado?.id === "upstream" ? C.accent : C.muted} strokeWidth={selecionado.dado?.id === "upstream" ? 2 : 1.2} />
            <text x="540" y="184" textAnchor="middle" fontSize="8" fill={C.muted} fontFamily="ui-monospace, monospace">Upstream</text>
          </g>

          {/* Tráfego de saída: AS ISP -> POI -> Upstream */}
          <path onClick={() => selecionarCenario(CENARIOS_H[1])} className="cursor-pointer" d="M 100 154 Q 190 145 294 135" fill="none" stroke={C.atencao}
            strokeWidth={ativo === "saida" ? 2.6 : 1.4} opacity={ativo === "saida" ? 1 : 0.35} markerEnd="url(#arrow-saida)" />
          <path onClick={() => selecionarCenario(CENARIOS_H[1])} className="cursor-pointer" d="M 366 135 Q 450 150 528 154" fill="none" stroke={C.atencao}
            strokeWidth={ativo === "saida" ? 2.6 : 1.4} opacity={ativo === "saida" ? 1 : 0.35} markerEnd="url(#arrow-saida)" />

          {/* Tráfego de entrada: AS Peer -> POI -> POP-B */}
          <path onClick={() => selecionarCenario(CENARIOS_H[2])} className="cursor-pointer" d="M 540 86 Q 450 108 366 125" fill="none" stroke={C.normal}
            strokeWidth={ativo === "entrada" ? 2.6 : 1.4} opacity={ativo === "entrada" ? 1 : 0.35} markerEnd="url(#arrow-entrada)" />
          <path onClick={() => selecionarCenario(CENARIOS_H[2])} className="cursor-pointer" d="M 294 125 Q 190 108 138 86" fill="none" stroke={C.normal}
            strokeWidth={ativo === "entrada" ? 2.6 : 1.4} opacity={ativo === "entrada" ? 1 : 0.35} markerEnd="url(#arrow-entrada)" />

          {/* Rede C — trânsito */}
          <g className="cursor-pointer" onClick={() => selecionarNo("rede-c")}>
            <rect x="250" y="210" width="160" height="30" rx="7" fill={C.panel2} stroke={selecionado.dado?.id === "rede-c" ? C.accent : C.peering} strokeWidth={selecionado.dado?.id === "rede-c" ? 2 : 1.2} strokeDasharray="3 3" />
            <text x="330" y="229" textAnchor="middle" fontSize="9" fill={C.peering}>Rede C (terceira)</text>
          </g>
          <path onClick={() => selecionarCenario(CENARIOS_H[3])} className="cursor-pointer" d="M 330 156 L 330 210" fill="none" stroke={C.peering}
            strokeWidth={ativo === "transito" ? 2.6 : 1.4} opacity={ativo === "transito" ? 1 : 0.3} strokeDasharray="5 4" markerEnd="url(#arrow-transito)" />
        </svg>
      </div>

      <div className="flex min-h-0 flex-col gap-3 lg:col-span-2">
        <div className="grid grid-cols-2 gap-1.5">
          {CENARIOS_H.map((c) => (
            <button
              key={c.id}
              onClick={() => selecionarCenario(c)}
              className="rounded-md px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors"
              style={{
                backgroundColor: ativo === c.id ? `${c.cor}1A` : C.panel,
                border: `1px solid ${ativo === c.id ? c.cor + "66" : C.border}`,
                color: ativo === c.id ? c.cor : C.muted,
              }}
            >
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.cor }} />
                {c.nome}
              </span>
            </button>
          ))}
        </div>

        <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
          {selecionado.tipo === "cenario" ? (
            <>
              <div className="mb-1.5 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: selecionado.dado.cor }} />
                <p className="text-sm font-semibold" style={{ color: C.text }}>{selecionado.dado.nome}</p>
              </div>
              <p className="mb-2 text-xs" style={{ color: C.muted }}>{selecionado.dado.def}</p>
              <div className="mb-2 flex items-start gap-2 rounded-md p-2 text-xs" style={{ backgroundColor: C.panel2, color: C.mutedSoft }}>
                <Info size={12} className="mt-0.5 shrink-0" />
                <span><span style={{ color: C.muted }}>Exemplo: </span>{selecionado.dado.exemplo}</span>
              </div>
              {selecionado.dado.traf && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-between rounded-md px-2 py-1.5" style={{ backgroundColor: C.panel2 }}>
                    <span className="flex items-center gap-1 text-[11px]" style={{ color: C.normal }}><ArrowDownToLine size={11} /> Ent.</span>
                    <span className="font-mono text-[11px]" style={{ color: C.text }}>{selecionado.dado.traf.entrante.toLocaleString("pt-BR")}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md px-2 py-1.5" style={{ backgroundColor: C.panel2 }}>
                    <span className="flex items-center gap-1 text-[11px]" style={{ color: C.atencao }}><ArrowUpFromLine size={11} /> Sai.</span>
                    <span className="font-mono text-[11px]" style={{ color: C.text }}>{selecionado.dado.traf.sainte.toLocaleString("pt-BR")}</span>
                  </div>
                </div>
              )}
              {selecionado.dado.id === "transito" && assistant && (
                <button
                  onClick={() => assistant.onQuickPrompt("Temos algum tráfego de trânsito hoje sem cobertura contratual clara?", { cenarioH: "transito" })}
                  className="mt-2 w-full rounded-md px-3 py-2 text-xs font-medium transition-colors"
                  style={{ backgroundColor: `${C.peering}14`, color: C.peering, border: `1px solid ${C.peering}44` }}
                >
                  Perguntar ao Assistente
                </button>
              )}
            </>
          ) : (
            <>
              <p className="mb-2 text-sm font-semibold" style={{ color: C.text }}>{selecionado.dado.label}</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between rounded-md px-2 py-1.5" style={{ backgroundColor: C.panel2 }}>
                  <span className="flex items-center gap-1 text-[11px]" style={{ color: C.normal }}><ArrowDownToLine size={11} /> Ent.</span>
                  <span className="font-mono text-[11px]" style={{ color: C.text }}>{selecionado.dado.traf.entrante.toLocaleString("pt-BR")}</span>
                </div>
                <div className="flex items-center justify-between rounded-md px-2 py-1.5" style={{ backgroundColor: C.panel2 }}>
                  <span className="flex items-center gap-1 text-[11px]" style={{ color: C.atencao }}><ArrowUpFromLine size={11} /> Sai.</span>
                  <span className="font-mono text-[11px]" style={{ color: C.text }}>{selecionado.dado.traf.sainte.toLocaleString("pt-BR")}</span>
                </div>
              </div>
            </>
          )}
        </div>

        <AssistantPanel {...assistant} className="flex-1" />
      </div>
    </div>
  );
}
