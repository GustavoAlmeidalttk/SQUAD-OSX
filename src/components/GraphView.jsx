import { useState, useMemo } from "react";
import * as d3 from "d3";
import { Radio, Share2, Info, X, ArrowDownToLine, ArrowUpFromLine, ArrowRight } from "lucide-react";
import { C, STATE_COLOR } from "../data/tokens";
import { VOZ_NODES, VOZ_LINKS, PEER_NODES, PEER_LINKS } from "../data/mockGraphData";
import { ALERTA_POR_NO } from "../data/mockAlerts";
import Badge from "./Badge";
import AssistantPanel from "./AssistantPanel";

function alertaDoSelecionado(selecionado) {
  if (!selecionado) return null;
  if (selecionado.tipo === "no") return ALERTA_POR_NO[selecionado.dado.id] || null;
  return ALERTA_POR_NO[selecionado.dado.source.id] || ALERTA_POR_NO[selecionado.dado.target.id] || null;
}

function computeLayout(nodes, links, width, height) {
  const n = nodes.map((d) => ({ ...d }));
  const l = links.map((d) => ({ ...d }));
  const margin = 34;
  const sim = d3
    .forceSimulation(n)
    .force("link", d3.forceLink(l).id((d) => d.id).distance((d) => (d.source.type === "core" || d.source === "CORE" || d.source === "AS65000" ? 95 : 62)).strength(0.9))
    .force("charge", d3.forceManyBody().strength(-190))
    .force("center", d3.forceCenter(width / 2, height / 2))
    .force("collide", d3.forceCollide().radius((d) => d.r + 12))
    .force("boundX", d3.forceX(width / 2).strength(0.04))
    .force("boundY", d3.forceY(height / 2).strength(0.04))
    .stop();
  for (let i = 0; i < 350; i++) {
    sim.tick();
    n.forEach((d) => {
      d.x = Math.max(d.r + margin, Math.min(width - d.r - margin, d.x));
      d.y = Math.max(d.r + margin, Math.min(height - d.r - margin, d.y));
    });
  }
  return { nodes: n, links: l };
}

const UNIDADE = { voz: "Erlang", peering: "Mbps" };
const PPI_IDS = VOZ_NODES.filter((n) => n.type === "ppi").map((n) => n.id);

export default function GraphView({ onGoToAlert, assistant }) {
  const [layer, setLayer] = useState("voz");
  const [selecionado, setSelecionado] = useState(null); // { tipo: "no"|"aresta", dado }
  const [ppisSelecionados, setPpisSelecionados] = useState(() => new Set(PPI_IDS));
  const W = 640, H = 360;
  const alertaId = alertaDoSelecionado(selecionado);

  const layout = useMemo(() => {
    if (layer === "voz") {
      const nodes = VOZ_NODES.filter(
        (n) => n.type === "core" || ppisSelecionados.has(n.id) || ppisSelecionados.has(n.id.split("-ROTA")[0])
      );
      const idSet = new Set(nodes.map((n) => n.id));
      const links = VOZ_LINKS.filter((l) => idSet.has(l.source) && idSet.has(l.target));
      return computeLayout(nodes, links, W, H);
    }
    return computeLayout(PEER_NODES, PEER_LINKS, W, H);
  }, [layer, ppisSelecionados]);

  const accent = layer === "voz" ? C.voz : C.peering;
  const unidade = UNIDADE[layer];

  function trocarCamada(v) {
    setLayer(v);
    setSelecionado(null);
  }

  function togglePpi(id) {
    setSelecionado(null);
    setPpisSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size ? next : prev; // sempre ao menos um PPI selecionado
    });
  }

  return (
    <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-5">
      <div className="rounded-lg p-3 lg:col-span-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
        <div className="mb-2 flex items-center justify-between">
          <div className="inline-flex rounded-md p-0.5" style={{ backgroundColor: C.panel2 }}>
            {["voz", "peering"].map((v) => (
              <button
                key={v}
                onClick={() => trocarCamada(v)}
                className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: layer === v ? (v === "voz" ? C.vozDim : C.peeringDim) : "transparent",
                  color: layer === v ? (v === "voz" ? C.voz : C.peering) : C.muted,
                }}
              >
                {v === "voz" ? <Radio size={12} /> : <Share2 size={12} />}
                Camada de {v === "voz" ? "Voz" : "Peering"}
              </button>
            ))}
          </div>
          <p className="text-[10px]" style={{ color: C.mutedSoft }}>Clique em um nó ou aresta</p>
        </div>

        {layer === "voz" && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px]" style={{ color: C.mutedSoft }}>PPIs:</span>
            {PPI_IDS.map((id) => {
              const ativo = ppisSelecionados.has(id);
              return (
                <button
                  key={id}
                  onClick={() => togglePpi(id)}
                  className="rounded px-2 py-0.5 text-[10px] font-medium transition-colors"
                  style={{
                    backgroundColor: ativo ? `${C.voz}1A` : "transparent",
                    border: `1px solid ${ativo ? C.voz + "66" : C.border}`,
                    color: ativo ? C.voz : C.mutedSoft,
                  }}
                >
                  {id}
                </button>
              );
            })}
          </div>
        )}

        <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="rounded-lg" style={{ backgroundColor: C.canvas }}>
          {layout.links.map((l, i) => {
            const isSelected = selecionado?.tipo === "aresta" && selecionado.dado === l;
            return (
              <g key={i} className="cursor-pointer" onClick={() => setSelecionado({ tipo: "aresta", dado: l })}>
                {/* área de clique invisível, mais larga que a linha visível */}
                <line x1={l.source.x} y1={l.source.y} x2={l.target.x} y2={l.target.y} stroke="transparent" strokeWidth={14} />
                <line
                  x1={l.source.x} y1={l.source.y} x2={l.target.x} y2={l.target.y}
                  stroke={STATE_COLOR[l.state] || C.borderSoft}
                  strokeWidth={isSelected ? (l.state === "Normal" ? 2.6 : 3.4) : (l.state === "Normal" ? 1.4 : 2.2)}
                  opacity={isSelected ? 1 : l.state === "Normal" ? 0.4 : 0.85}
                />
              </g>
            );
          })}
          {layout.nodes.map((n) => {
            const isCore = n.type === "core";
            const color = isCore ? accent : STATE_COLOR[n.state] || C.muted;
            const isSelected = selecionado?.tipo === "no" && selecionado.dado === n;
            return (
              <g key={n.id} onClick={() => setSelecionado({ tipo: "no", dado: n })} className="cursor-pointer">
                {n.type === "ppi" || n.type === "core" ? (
                  <rect
                    x={n.x - n.r} y={n.y - n.r} width={n.r * 2} height={n.r * 2} rx={5}
                    fill={isCore ? `${accent}22` : C.canvasFill} stroke={color} strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                ) : (
                  <circle cx={n.x} cy={n.y} r={n.r} fill={C.canvasFill} stroke={color} strokeWidth={isSelected ? 2.5 : 1.5} />
                )}
                <text x={n.x} y={n.y + n.r + 11} textAnchor="middle" fontSize={8.5} fill={C.muted} fontFamily="ui-monospace, monospace">
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex min-h-0 flex-col gap-3 lg:col-span-2">
      <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, minHeight: 150 }}>
        {selecionado ? (
          selecionado.tipo === "no" ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold" style={{ color: C.text }}>{selecionado.dado.label}</p>
                <button onClick={() => setSelecionado(null)} style={{ color: C.mutedSoft }}><X size={14} /></button>
              </div>
              <p className="mb-2 text-xs" style={{ color: C.muted }}>Tipo: {selecionado.dado.type} · ID: {selecionado.dado.id}</p>
              {selecionado.dado.state && <div className="mb-2"><Badge state={selecionado.dado.state} /></div>}
              {selecionado.dado.traf && (
                <div className="mb-2 space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: C.mutedSoft }}>Tráfego ({unidade})</p>
                  <div className="flex items-center justify-between rounded-md px-2.5 py-1.5" style={{ backgroundColor: C.panel2 }}>
                    <span className="flex items-center gap-1.5 text-xs" style={{ color: C.normal }}><ArrowDownToLine size={12} /> Entrante</span>
                    <span className="font-mono text-xs" style={{ color: C.text }}>{selecionado.dado.traf.entrante.toLocaleString("pt-BR")}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md px-2.5 py-1.5" style={{ backgroundColor: C.panel2 }}>
                    <span className="flex items-center gap-1.5 text-xs" style={{ color: C.atencao }}><ArrowUpFromLine size={12} /> Sainte</span>
                    <span className="font-mono text-xs" style={{ color: C.text }}>{selecionado.dado.traf.sainte.toLocaleString("pt-BR")}</span>
                  </div>
                </div>
              )}
              {!alertaId && (
                <div className="rounded-md p-2.5 text-xs" style={{ backgroundColor: C.panel2, color: C.muted }}>
                  {selecionado.dado.type === "core"
                    ? "Nó central — ponto de agregação de todas as rotas/sessões desta camada."
                    : "Nenhum alerta ativo associado a este nó no momento."}
                </div>
              )}
              {alertaId && onGoToAlert && (
                <button
                  onClick={() => onGoToAlert(alertaId)}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-xs font-medium transition-colors"
                  style={{ backgroundColor: `${C.accent}14`, color: C.accent, border: `1px solid ${C.accent}44` }}
                >
                  Ir para Alertas & Diagnóstico ({alertaId})
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          ) : (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold" style={{ color: C.text }}>{selecionado.dado.source.label} ↔ {selecionado.dado.target.label}</p>
                <button onClick={() => setSelecionado(null)} style={{ color: C.mutedSoft }}><X size={14} /></button>
              </div>
              <div className="mb-2"><Badge state={selecionado.dado.state} /></div>
              {selecionado.dado.traf && (
                <div className="mb-2 space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: C.mutedSoft }}>Tráfego nesta aresta ({unidade})</p>
                  <div className="flex items-center justify-between rounded-md px-2.5 py-1.5" style={{ backgroundColor: C.panel2 }}>
                    <span className="flex items-center gap-1.5 text-xs" style={{ color: C.normal }}><ArrowDownToLine size={12} /> Entrada</span>
                    <span className="font-mono text-xs" style={{ color: C.text }}>{selecionado.dado.traf.entrada.toLocaleString("pt-BR")}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md px-2.5 py-1.5" style={{ backgroundColor: C.panel2 }}>
                    <span className="flex items-center gap-1.5 text-xs" style={{ color: C.atencao }}><ArrowUpFromLine size={12} /> Saída</span>
                    <span className="font-mono text-xs" style={{ color: C.text }}>{selecionado.dado.traf.saida.toLocaleString("pt-BR")}</span>
                  </div>
                </div>
              )}
              {alertaId && onGoToAlert && (
                <button
                  onClick={() => onGoToAlert(alertaId)}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-xs font-medium transition-colors"
                  style={{ backgroundColor: `${C.accent}14`, color: C.accent, border: `1px solid ${C.accent}44` }}
                >
                  Ir para Alertas & Diagnóstico ({alertaId})
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          )
        ) : (
          <div className="flex flex-col items-center justify-center py-4 text-center" style={{ color: C.mutedSoft }}>
            <Info size={20} className="mb-2" />
            <p className="text-xs">Clique em um nó ou aresta do grafo para ver detalhes.</p>
          </div>
        )}
      </div>

      <AssistantPanel {...assistant} className="flex-1" />
      </div>
    </div>
  );
}
