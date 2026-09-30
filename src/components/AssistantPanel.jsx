import { useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { C } from "../data/tokens";
import ChatMessage from "./ChatMessage";

export const QUICK_PROMPTS = [
  { texto: "Por que a sessão AS65000↔Upstream Planalto está crítica?", contexto: {} },
  { texto: "Essa sessão está dentro do SLA contratado?", contexto: {} },
  { texto: "A extensão de numeração E.164 já exige interconexão de voz do nosso ISP?", contexto: {} },
  { texto: "O que é o LCBR e como ele decide uma rota?", contexto: {} },
  { texto: "Qual o histórico de alertas da rota DDD31 no período?", contexto: {} },
  { texto: "Temos algum tráfego de trânsito hoje sem cobertura contratual clara?", contexto: { cenarioH: "transito" } },
];

// Painel do Assistente — replicado em todas as telas (ver App.jsx, que
// mantém o estado da conversa único e compartilhado entre elas). Cada tela
// só embute este componente no espaço disponível do seu próprio layout.
export default function AssistantPanel({ mensagens, digitando, input, setInput, onSubmit, onQuickPrompt, className = "" }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens, digitando]);

  return (
    <div
      className={`flex min-h-0 flex-col rounded-lg p-3 ${className}`}
      style={{ backgroundColor: C.panel, border: `1px solid ${C.border}` }}
    >
      <p className="mb-2 text-sm font-semibold" style={{ color: C.text }}>Assistente</p>

      {mensagens.length === 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-[10px] uppercase tracking-wide" style={{ color: C.mutedSoft }}>Perguntas rápidas</p>
          <div className="grid grid-cols-1 gap-1.5">
            {QUICK_PROMPTS.map((q, i) => (
              <button key={i} onClick={() => onQuickPrompt(q.texto, q.contexto)}
                className="rounded-md px-2.5 py-1.5 text-left text-[11px] transition-colors"
                style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}`, color: C.muted }}>
                {q.texto}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto pr-1" style={{ minHeight: 0 }}>
        {mensagens.map((m, i) => <ChatMessage key={i} message={m} />)}
        {digitando && (
          <div className="flex justify-start">
            <div className="rounded-lg rounded-tl-sm px-3 py-2" style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}` }}>
              <span className="text-xs" style={{ color: C.mutedSoft }}>Assistente está digitando…</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={onSubmit} className="mt-2 flex items-center gap-2">
        <input type="text" value={input} onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte sobre interconexão, alertas, SLA ou regulação…"
          className="flex-1 rounded-md px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}`, color: C.text }} />
        <button type="submit" className="flex items-center justify-center rounded-md p-2"
          style={{ backgroundColor: `${C.accent}1A`, border: `1px solid ${C.accent}66`, color: C.accent }}>
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}
