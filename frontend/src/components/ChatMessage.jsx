import { C } from "../data/tokens";
import IntentBadge from "./IntentBadge";
import CitationCard from "./CitationCard";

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
        <p className="text-sm" style={{ color: C.text }}>{message.texto}</p>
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
