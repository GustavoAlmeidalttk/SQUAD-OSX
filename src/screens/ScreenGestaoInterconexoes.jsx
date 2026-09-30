import { useState, useMemo } from "react";
import { Radio, Route, Cable, Share2, TrendingDown, X, Info } from "lucide-react";
import { C, STATE_COLOR } from "../data/tokens";
import { ALERTS, OPERADORAS, PERIODOS } from "../data/mockAlerts";
import { LCBR_RECS } from "../data/mockLcbr";
import { META, DATA_MIN, DATA_MAX } from "../data/tensorAdapter";
import TrafegoEvolucaoChart from "../components/TrafegoEvolucaoChart";
import AssistantPanel from "../components/AssistantPanel";

const selectStyle = { backgroundColor: C.panel2, border: `1px solid ${C.border}`, color: C.text };

const PENALIDADE_ESTADO = { "Crítico": 8, "Exceção": 10, "Atenção": 4, "Normal": 0 };

// Média de penalidade por alerta (0-10), não soma bruta — a soma satura em
// 0 sempre que o volume de alertas no escopo passa de ~10-12, o que deixa
// de ser um sinal útil quando o escopo tem dezenas de alertas reais.
function calcularSaude(alertas) {
  if (!alertas.length) return 100;
  const mediaPenal = alertas.reduce((acc, a) => acc + (PENALIDADE_ESTADO[a.estado] || 0), 0) / alertas.length;
  return Math.max(0, Math.round(100 - mediaPenal * 10));
}

export default function ScreenGestaoInterconexoes({ assistant }) {
  const [dia, setDia] = useState("");
  const [periodoId, setPeriodoId] = useState("todos");
  const [hora, setHora] = useState("todas");
  const [operadora, setOperadora] = useState("todas");

  const periodo = PERIODOS.find((p) => p.id === periodoId) || PERIODOS[0];
  const horasDisponiveis = useMemo(() => {
    const [ini, fim] = periodo.faixa;
    return Array.from({ length: fim - ini }, (_, i) => ini + i);
  }, [periodo]);

  function handlePeriodoChange(id) {
    setPeriodoId(id);
    setHora("todas");
  }

  function limparFiltros() {
    setDia(""); setPeriodoId("todos"); setHora("todas"); setOperadora("todas");
  }

  const filtrosAtivos = dia !== "" || periodoId !== "todos" || hora !== "todas" || operadora !== "todas";

  function passaFiltro(item) {
    if (dia && item.data !== dia) return false;
    if (item.hora < periodo.faixa[0] || item.hora >= periodo.faixa[1]) return false;
    if (hora !== "todas" && item.hora !== Number(hora)) return false;
    if (operadora !== "todas" && item.operadora !== operadora) return false;
    return true;
  }

  const alertasFiltrados = useMemo(() => ALERTS.filter(passaFiltro), [dia, periodo, hora, operadora]);
  const recsFiltrados = useMemo(() => LCBR_RECS.filter(passaFiltro), [dia, periodo, hora, operadora]);

  const alertCounts = { Crítico: 0, Atenção: 0, Exceção: 0, Normal: 0 };
  alertasFiltrados.forEach((a) => (alertCounts[a.estado] = (alertCounts[a.estado] || 0) + 1));
  const maxCount = Math.max(1, ...Object.values(alertCounts));

  const saudeGeral = calcularSaude(alertasFiltrados);
  const saudeVoz = calcularSaude(alertasFiltrados.filter((a) => a.camada === "voz"));
  const saudePeering = calcularSaude(alertasFiltrados.filter((a) => a.camada === "peering"));

  const economiaMensalRs = recsFiltrados.reduce((acc, r) => acc + (r.economiaRs || 0), 0);
  const economiaAnualRs = economiaMensalRs * 12;
  const naoMonetarias = recsFiltrados.filter((r) => r.economiaRs == null).length;

  return (
    <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-5">
      {/* Coluna esquerda: filtros + KPIs */}
      <div className="space-y-3 lg:col-span-3">
        <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Filtros</p>
            {filtrosAtivos && (
              <button onClick={limparFiltros} className="inline-flex items-center gap-1 text-[11px]" style={{ color: C.mutedSoft }}>
                <X size={11} /> Limpar
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="text-xs">
              <span className="mb-1 block" style={{ color: C.muted }}>Dia</span>
              <input type="date" value={dia} onChange={(e) => setDia(e.target.value)} min={DATA_MIN} max={DATA_MAX}
                className="w-full rounded-md px-2 py-1.5 text-xs outline-none" style={selectStyle} />
            </label>
            <label className="text-xs">
              <span className="mb-1 block" style={{ color: C.muted }}>Período</span>
              <select value={periodoId} onChange={(e) => handlePeriodoChange(e.target.value)}
                className="w-full rounded-md px-2 py-1.5 text-xs outline-none" style={selectStyle}>
                {PERIODOS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block" style={{ color: C.muted }}>Hora</span>
              <select value={hora} onChange={(e) => setHora(e.target.value)}
                className="w-full rounded-md px-2 py-1.5 text-xs outline-none" style={selectStyle}>
                <option value="todas">Todas</option>
                {horasDisponiveis.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}h</option>)}
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block" style={{ color: C.muted }}>Operadora</span>
              <select value={operadora} onChange={(e) => setOperadora(e.target.value)}
                className="w-full rounded-md px-2 py-1.5 text-xs outline-none" style={selectStyle}>
                <option value="todas">Todas</option>
                {OPERADORAS.map((op) => <option key={op} value={op}>{op}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
            <div className="flex items-center gap-1">
              <p className="text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Saúde{filtrosAtivos ? " (filtrada)" : ""}</p>
              <Info size={11} style={{ color: C.mutedSoft }} title="Score 0-100: 100 menos penalidades por alerta ativo no escopo filtrado (Crítico −8, Exceção −10, Atenção −4)." />
            </div>
            <div className="mt-1 flex items-end gap-1.5">
              <span className="font-mono text-3xl font-semibold" style={{ color: C.text }}>{saudeGeral}</span>
              <span className="mb-0.5 text-xs" style={{ color: C.muted }}>/ 100</span>
            </div>
            <div className="mt-2 flex gap-3 text-[11px]">
              <div className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: C.voz }} />
                <span style={{ color: C.muted }}>Voz</span>
                <span className="font-mono" style={{ color: C.text }}>{saudeVoz}</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: C.peering }} />
                <span style={{ color: C.muted }}>Peering</span>
                <span className="font-mono" style={{ color: C.text }}>{saudePeering}</span>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-snug" style={{ color: C.mutedSoft }}>
              Composto a partir dos alertas ativos no escopo filtrado — quanto mais alertas críticos/exceção, menor o score.
            </p>
          </div>

          <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
            <p className="mb-2 text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Alertas ativos{filtrosAtivos ? " (filtrado)" : ""}</p>
            {Object.entries(alertCounts).every(([, v]) => v === 0) ? (
              <p className="text-xs" style={{ color: C.mutedSoft }}>Nenhum alerta no filtro.</p>
            ) : (
              <div className="space-y-1.5">
                {Object.entries(alertCounts).map(([estado, v]) => (
                  <div key={estado} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-[10px]" style={{ color: C.muted }}>{estado}</span>
                    <div className="h-2.5 flex-1 rounded-full" style={{ backgroundColor: C.panel2 }}>
                      <div className="h-2.5 rounded-full transition-all" style={{ width: `${(v / maxCount) * 100}%`, backgroundColor: STATE_COLOR[estado] }} />
                    </div>
                    <span className="w-4 shrink-0 text-right font-mono text-[11px]" style={{ color: C.text }}>{v}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
            <p className="text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Ganho anual LCBR{filtrosAtivos ? " (filtrado)" : ""}</p>
            <div className="mt-1 flex items-end gap-1.5">
              <TrendingDown size={16} color={C.normal} />
              <span className="font-mono text-2xl font-semibold" style={{ color: C.normal }}>R$ {economiaAnualRs.toLocaleString("pt-BR")}</span>
              <span className="mb-0.5 text-[10px]" style={{ color: C.muted }}>/ ano</span>
            </div>
            <p className="mt-2 text-[10px] leading-snug" style={{ color: C.muted }}>
              Estimativa anual (economia mensal recorrente × 12).{" "}
              {recsFiltrados.length === 0
                ? "Nenhuma recomendação no filtro."
                : `${recsFiltrados.length} recomendação(ões) no escopo${naoMonetarias ? `, ${naoMonetarias} não-monetária(s)` : ""}.`}
            </p>
          </div>
        </div>

        <TrafegoEvolucaoChart />

        <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
          <p className="mb-2 text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>Composição da rede</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["PPIs de voz", String(META.nPpis), C.voz, Radio],
              ["Rotas de voz", String(META.nRotas), C.voz, Route],
              ["Sessões BGP", String(META.nSessoesBgp), C.peering, Cable],
              ["Recomendações LCBR", String(LCBR_RECS.length), C.peering, Share2],
            ].map(([label, val, color, Icon]) => (
              <div key={label} className="flex items-center gap-2">
                <div className="rounded-md p-1.5" style={{ backgroundColor: `${color}14` }}>
                  <Icon size={14} color={color} />
                </div>
                <div>
                  <p className="font-mono text-base leading-tight" style={{ color: C.text }}>{val}</p>
                  <p className="text-[10px]" style={{ color: C.muted }}>{label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Coluna direita: assistente */}
      <AssistantPanel {...assistant} className="lg:col-span-2" />
    </div>
  );
}
