import { useState, useEffect, useMemo } from "react";
import { ChevronRight, X, EyeOff, Eye } from "lucide-react";
import { C, STATE_COLOR } from "../data/tokens";
import { ALERTS } from "../data/mockAlerts";
import Badge from "./Badge";
import LayerPill from "./LayerPill";
import ProbBar from "./ProbBar";
import AssistantPanel from "./AssistantPanel";

const STATUS_OPCOES = [
  { id: "novo", label: "Novo", cor: C.mutedSoft },
  { id: "reconhecido", label: "Reconhecido", cor: C.atencao },
  { id: "em_tratamento", label: "Em tratamento", cor: C.peering },
  { id: "resolvido", label: "Resolvido", cor: C.normal },
];

const selectStyle = { backgroundColor: C.panel2, border: `1px solid ${C.border}`, color: C.text };

export default function AlertsView({ assistant, focusAlertId, onConsumeFocus }) {
  const [open, setOpen] = useState(ALERTS[0]?.id);
  const [classe, setClasse] = useState("todas");
  const [camada, setCamada] = useState("todas");
  const [ocultarResolvidos, setOcultarResolvidos] = useState(true);
  const [statusPorAlerta, setStatusPorAlerta] = useState({});

  const classes = useMemo(() => [...new Set(ALERTS.map((a) => a.causas[0][0]))].sort(), []);

  useEffect(() => {
    if (focusAlertId) {
      setOpen(focusAlertId);
      onConsumeFocus?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusAlertId]);

  function statusDe(id) {
    return statusPorAlerta[id] || "novo";
  }
  function setStatus(id, status) {
    setStatusPorAlerta((prev) => ({ ...prev, [id]: status }));
  }

  const todosFiltrados = ALERTS.filter((a) => {
    if (classe !== "todas" && a.causas[0][0] !== classe) return false;
    if (camada !== "todas" && a.camada !== camada) return false;
    return true;
  });
  const nResolvidosOcultos = todosFiltrados.filter((a) => statusDe(a.id) === "resolvido").length;
  const visiveis = ocultarResolvidos
    ? todosFiltrados.filter((a) => statusDe(a.id) !== "resolvido")
    : todosFiltrados;

  const filtrosAtivos = classe !== "todas" || camada !== "todas";

  return (
    <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-5">
      <div className="flex min-h-0 flex-col gap-2 lg:col-span-3">
        <div className="rounded-lg p-2.5" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Filtros</p>
            {filtrosAtivos && (
              <button
                onClick={() => { setClasse("todas"); setCamada("todas"); }}
                className="inline-flex items-center gap-1 text-[11px]"
                style={{ color: C.mutedSoft }}
              >
                <X size={11} /> Limpar
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="text-xs">
              <span className="mb-1 block" style={{ color: C.muted }}>Classe do alerta</span>
              <select value={classe} onChange={(e) => setClasse(e.target.value)}
                className="w-full rounded-md px-2 py-1.5 text-xs outline-none" style={selectStyle}>
                <option value="todas">Todas</option>
                {classes.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block" style={{ color: C.muted }}>Camada</span>
              <select value={camada} onChange={(e) => setCamada(e.target.value)}
                className="w-full rounded-md px-2 py-1.5 text-xs outline-none" style={selectStyle}>
                <option value="todas">Todas</option>
                <option value="voz">Voz</option>
                <option value="peering">Peering</option>
              </select>
            </label>
            <label className="flex items-end gap-1.5 text-xs" style={{ color: C.muted }}>
              <input type="checkbox" checked={ocultarResolvidos} onChange={(e) => setOcultarResolvidos(e.target.checked)} />
              Ocultar resolvidos
            </label>
          </div>
          {ocultarResolvidos && nResolvidosOcultos > 0 && (
            <button
              onClick={() => setOcultarResolvidos(false)}
              className="mt-1.5 inline-flex items-center gap-1.5 text-[11px]"
              style={{ color: C.mutedSoft }}
            >
              <EyeOff size={12} /> {nResolvidosOcultos} alerta(s) resolvido(s) oculto(s) — reexibir
            </button>
          )}
          {!ocultarResolvidos && nResolvidosOcultos > 0 && (
            <button
              onClick={() => setOcultarResolvidos(true)}
              className="mt-1.5 inline-flex items-center gap-1.5 text-[11px]"
              style={{ color: C.mutedSoft }}
            >
              <Eye size={12} /> ocultar {nResolvidosOcultos} resolvido(s) de novo
            </button>
          )}
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto pr-1" style={{ minHeight: 0 }}>
          {visiveis.length === 0 && (
            <div className="rounded-lg p-4 text-center text-xs" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}`, color: C.mutedSoft }}>
              Nenhum alerta no filtro atual.
            </div>
          )}

          {visiveis.map((a) => {
            const isOpen = open === a.id;
            const topCause = a.causas[0];
            const status = statusDe(a.id);
            const statusInfo = STATUS_OPCOES.find((s) => s.id === status);
            return (
              <div key={a.id} className="rounded-lg" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
                <button
                  onClick={() => setOpen(isOpen ? null : a.id)}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <LayerPill camada={a.camada} />
                    <div className="min-w-0">
                      <p className="truncate text-xs" style={{ color: C.text }}>{a.objeto}</p>
                      <p className="truncate font-mono text-[10px]" style={{ color: C.mutedSoft }}>{a.id} · {topCause[0]} ({Math.round(topCause[1] * 100)}%)</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9px] font-medium"
                      style={{ color: statusInfo.cor, backgroundColor: `${statusInfo.cor}1A`, border: `1px solid ${statusInfo.cor}44` }}
                    >
                      {statusInfo.label}
                    </span>
                    <Badge state={a.estado} />
                    <ChevronRight size={14} style={{ color: C.mutedSoft, transform: isOpen ? "rotate(90deg)" : "none", transition: "transform .15s" }} />
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t px-2.5 py-2.5" style={{ borderColor: C.borderSoft }}>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <p className="mb-1 text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Score de causa provável (Bayes)</p>
                        {a.causas.map(([label, v]) => (
                          <ProbBar key={label} label={label} value={v} color={STATE_COLOR[a.estado]} />
                        ))}
                      </div>
                      <div>
                        <p className="mb-1 text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Antecipação (Markov)</p>
                        {a.prob != null ? (
                          <>
                            <p className="font-mono text-xl" style={{ color: C.atencao }}>{Math.round(a.prob * 100)}%</p>
                            <p className="text-[11px]" style={{ color: C.muted }}>probabilidade de transição para Crítico na próxima janela</p>
                          </>
                        ) : (
                          <p className="text-[11px]" style={{ color: C.mutedSoft }}>Já em estado crítico — sem previsão de transição.</p>
                        )}
                        <div className="mt-1.5 rounded-md p-2 text-[11px]" style={{ backgroundColor: C.panel2, color: C.muted }}>{a.nota}</div>
                      </div>
                    </div>

                    <div className="mt-2.5">
                      <p className="mb-1 text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Status de tratamento</p>
                      <div className="flex flex-wrap gap-1.5">
                        {STATUS_OPCOES.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => setStatus(a.id, s.id)}
                            className="rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
                            style={{
                              backgroundColor: status === s.id ? `${s.cor}1A` : "transparent",
                              border: `1px solid ${status === s.id ? s.cor + "66" : C.border}`,
                              color: status === s.id ? s.cor : C.muted,
                            }}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {assistant && (
                      <button
                        onClick={() => assistant.onQuickPrompt(`Por que ${a.objeto} está em estado ${a.estado}?`, { alertId: a.id })}
                        className="mt-2.5 w-full rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:w-auto"
                        style={{ backgroundColor: `${C.peering}14`, color: C.peering, border: `1px solid ${C.peering}44` }}
                      >
                        Perguntar ao Assistente
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <AssistantPanel {...assistant} className="lg:col-span-2" />
    </div>
  );
}
