import { C } from "../data/tokens";
import IntentBadge from "./IntentBadge";
import CitationCard from "./CitationCard";

function SqlResultCard({ item }) {
  const rows = Array.isArray(item.rows) ? item.rows : [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div
      className="rounded-lg p-2.5 text-xs"
      style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}` }}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold" style={{ color: C.accent }}>
          {item.tool}
        </span>
        <span className="text-[10px]" style={{ color: C.mutedSoft }}>
          {item.row_count ?? rows.length} linha(s){item.truncated ? " (truncado)" : ""}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="text-[11px]" style={{ color: C.mutedSoft }}>
          Nenhum registro retornado pela consulta.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col}
                    className="border-b px-1.5 py-1 font-medium"
                    style={{ borderColor: C.border, color: C.mutedSoft }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 10).map((row, rIdx) => (
                <tr key={rIdx}>
                  {columns.map((col) => (
                    <td
                      key={col}
                      className="border-b px-1.5 py-1 font-mono"
                      style={{ borderColor: `${C.border}66`, color: C.text }}
                    >
                      {row[col] === null || row[col] === undefined ? "NULL" : String(row[col])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 10 && (
            <p className="mt-1 text-[10px]" style={{ color: C.mutedSoft }}>
              Exibindo 10 de {rows.length} linhas.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function ChatMessage({ message }) {
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div
          className="max-w-[80%] rounded-xl rounded-tr-sm px-3.5 py-2.5 text-sm"
          style={{ backgroundColor: `${C.voz}14`, color: C.text, border: `1px solid ${C.voz}33` }}
        >
          {message.texto}
        </div>
      </div>
    );
  }

  const sqlItems = Array.isArray(message.dadosVivos) ? message.dadosVivos : [];

  return (
    <div className="flex justify-start">
      <div
        className="max-w-[85%] rounded-xl rounded-tl-sm p-3.5"
        style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}
      >
        {message.intent && (
          <div className="mb-2">
            <IntentBadge subprocesso={message.intent} />
          </div>
        )}
        <p className="whitespace-pre-line text-sm" style={{ color: C.text }}>{message.texto}</p>
        {sqlItems.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-[11px] uppercase tracking-wide" style={{ color: C.mutedSoft }}>
              Consultas SQL executadas (PostgreSQL)
            </p>
            {sqlItems.map((item, i) => (
              <SqlResultCard key={i} item={item} />
            ))}
          </div>
        )}
        {message.citacoes?.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-[11px] uppercase tracking-wide" style={{ color: C.mutedSoft }}>Trechos recuperados do documento</p>
            {message.citacoes.map((c, i) => (
              <CitationCard key={i} {...c} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
