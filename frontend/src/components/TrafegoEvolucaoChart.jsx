import { useState, useMemo } from "react";
import { C } from "../data/tokens";
import { SERIE_CENARIO_H_DIARIA } from "../data/tensorAdapter";

const CORES = { interno: C.voz, saida: C.atencao, entrada: C.normal, transito: C.peering };
const LABELS = { interno: "Interno", saida: "Saída", entrada: "Entrada", transito: "Trânsito" };
const UNIDADE = { voz: "Erlang, escala relativa — ver nota do pipeline", peering: "Mbps" };

function pathFor(serie, chave, xScale, yScale) {
  return serie.map((d, i) => `${i === 0 ? "M" : "L"} ${xScale(i).toFixed(1)} ${yScale(d[chave]).toFixed(1)}`).join(" ");
}

export default function TrafegoEvolucaoChart() {
  const [camada, setCamada] = useState("peering");
  const serie = SERIE_CENARIO_H_DIARIA[camada] || [];

  const W = 640, H = 190, padL = 6, padR = 6, padT = 10, padB = 22;
  const innerW = W - padL - padR, innerH = H - padT - padB;

  const maxY = useMemo(() => {
    let m = 1;
    for (const d of serie) m = Math.max(m, d.interno, d.saida, d.entrada, d.transito);
    return m * 1.15;
  }, [serie]);

  const xScale = (i) => padL + (serie.length > 1 ? (i / (serie.length - 1)) * innerW : innerW / 2);
  const yScale = (v) => padT + innerH - (v / maxY) * innerH;

  return (
    <div className="rounded-lg p-3" style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-wide" style={{ color: C.muted }}>
          Evolução diária do tráfego por cenário H
        </p>
        <div className="inline-flex rounded-md p-0.5" style={{ backgroundColor: C.panel2 }}>
          {["voz", "peering"].map((v) => (
            <button
              key={v}
              onClick={() => setCamada(v)}
              className="rounded px-2.5 py-1 text-[11px] font-medium transition-colors"
              style={{ backgroundColor: camada === v ? C.accent : "transparent", color: camada === v ? "#fff" : C.muted }}
            >
              {v === "voz" ? "Voz" : "Peering"}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-2 text-[10px]" style={{ color: C.mutedSoft }}>Unidade: {UNIDADE[camada]}</p>

      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ backgroundColor: C.canvas, borderRadius: 8 }}>
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={padL} x2={W - padR} y1={padT + innerH * f} y2={padT + innerH * f} stroke={C.borderSoft} strokeWidth={1} />
        ))}
        {Object.keys(CORES).map((chave) => (
          <path key={chave} d={pathFor(serie, chave, xScale, yScale)} fill="none" stroke={CORES[chave]} strokeWidth={1.8} opacity={0.95} />
        ))}
        {serie.length > 0 && (
          <>
            <text x={padL} y={H - 6} fontSize={8.5} fill={C.mutedSoft} fontFamily="ui-monospace, monospace">{serie[0].dia}</text>
            <text x={W - padR} y={H - 6} fontSize={8.5} fill={C.mutedSoft} fontFamily="ui-monospace, monospace" textAnchor="end">
              {serie[serie.length - 1].dia}
            </text>
          </>
        )}
      </svg>

      <div className="mt-2 flex flex-wrap gap-3">
        {Object.entries(LABELS).map(([chave, label]) => (
          <div key={chave} className="flex items-center gap-1.5 text-[11px]" style={{ color: C.muted }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CORES[chave] }} />
            {label}
            {chave === "interno" && (
              <span className="text-[10px]" style={{ color: C.mutedSoft }}>(sempre 0 — não ocorre neste modelo)</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
