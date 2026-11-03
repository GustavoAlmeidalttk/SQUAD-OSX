import { FileText, Download, ExternalLink } from "lucide-react";
import { C } from "../data/tokens";

const CORPUS_LABEL = {
  acordo_interconexao: "Acordo de Interconexão",
  oferta_comercial: "Oferta Comercial",
  normatizacao_anatel: "Normatização Anatel",
  etom_tmf: "eTOM / TMF",
};

const STATUS_STYLE = {
  vigente: { label: "vigente", color: C.normal },
  futura: { label: "publicada — ainda não vigente", color: C.atencao },
  revogada: { label: "revogada", color: C.excecao },
};

export default function CitationCard({ titulo, pagina, trecho, pdfUrl, corpus, vigencia, docUrl }) {
  const status = vigencia ? STATUS_STYLE[vigencia.status] || { label: vigencia.status, color: C.muted } : null;
  return (
    <div className="rounded-lg p-2.5 text-xs" style={{ backgroundColor: C.panel2, border: `1px solid ${C.borderSoft}` }}>
      <div className="flex items-start gap-2">
        <FileText size={13} className="mt-0.5 shrink-0" style={{ color: C.mutedSoft }} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" style={{ color: C.text }}>{titulo}</p>
          <p className="mt-0.5" style={{ color: C.mutedSoft }}>{pagina ? `Página ${pagina} · Trecho recuperado` : CORPUS_LABEL[corpus] || corpus}</p>
          {status && <p className="mt-1 inline-flex items-center gap-1 font-mono text-[11px]" style={{ color: status.color }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: status.color }} /> vigência: {status.label}{vigencia.inicio ? ` · desde ${vigencia.inicio}` : ""}
          </p>}
          {trecho && <p className="mt-2 whitespace-pre-wrap leading-relaxed" style={{ color: C.muted }}>{trecho}</p>}
          {(pdfUrl || docUrl) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              {pdfUrl && (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium"
                  style={{ color: C.accent }}
                >
                  <ExternalLink size={11} /> Abrir documento
                </a>
              )}
              {docUrl && !pagina && (
                <a
                  href={docUrl}
                  download
                  className="inline-flex items-center gap-1 text-[11px] font-medium"
                  style={{ color: C.mutedSoft }}
                >
                  <Download size={11} /> Baixar original (.docx)
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
