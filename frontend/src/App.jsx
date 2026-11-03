import { useState } from "react";
import { Share2, AlertTriangle, Route, LayoutDashboard, Network } from "lucide-react";
import { C } from "./data/tokens";
import { askAgent } from "./agent/agentAdapter";
import ScreenGestaoInterconexoes from "./screens/ScreenGestaoInterconexoes";
import ScreenDigrafo from "./screens/ScreenDigrafo";
import ScreenDiagramaH from "./screens/ScreenDiagramaH";
import ScreenAlertas from "./screens/ScreenAlertas";
import ScreenLCBR from "./screens/ScreenLCBR";

const NAV = [
  { id: "gestao", label: "Gestão", icon: LayoutDashboard },
  { id: "digrafo", label: "Interconexão", icon: Share2 },
  { id: "diagramaH", label: "Diagrama H", icon: Network },
  { id: "alertas", label: "Alertas & Diagnóstico", icon: AlertTriangle },
  { id: "lcbr", label: "LCBR", icon: Route },
];

const SCREEN_IDS = NAV.map((n) => n.id);
const conversaVazia = () => ({ mensagens: [], input: "", digitando: false });

export default function ITXViewISPEdition() {
  const [screen, setScreen] = useState("gestao");
  const [focusAlertId, setFocusAlertId] = useState(null);

  /* ---------------- Assistente — uma conversa independente por tela, para
     não misturar contexto (ex.: uma pergunta sobre LCBR aparecendo no meio
     da conversa de Alertas). Estado fica aqui (não em cada tela) só para
     sobreviver à troca de aba — cada tela recebe sua própria fatia via
     assistantFor(screenId), ver components/AssistantPanel.jsx. ------- */
  const [conversas, setConversas] = useState(() =>
    Object.fromEntries(SCREEN_IDS.map((id) => [id, conversaVazia()]))
  );

  function atualizarConversa(screenId, patch) {
    setConversas((prev) => ({ ...prev, [screenId]: { ...prev[screenId], ...patch } }));
  }

  async function enviarPergunta(screenId, pergunta, contexto = {}) {
    if (!pergunta.trim()) return;
    setConversas((prev) => ({
      ...prev,
      [screenId]: {
        ...prev[screenId],
        mensagens: [...prev[screenId].mensagens, { role: "user", texto: pergunta }],
        digitando: true,
      },
    }));
    try {
      const resultado = await askAgent(pergunta, contexto);
      setConversas((prev) => ({
        ...prev,
        [screenId]: {
          ...prev[screenId],
          mensagens: [
            ...prev[screenId].mensagens,
            { role: "agent", texto: resultado.resposta, intent: resultado.intent, citacoes: resultado.citacoes },
          ],
        },
      }));
    } catch (error) {
      setConversas((prev) => ({
        ...prev,
        [screenId]: {
          ...prev[screenId],
          mensagens: [...prev[screenId].mensagens, { role: "agent", texto: error.message || "Ocorreu um erro ao consultar o RAG local.", citacoes: [] }],
        },
      }));
    } finally {
      atualizarConversa(screenId, { digitando: false });
    }
  }

  // Botão "Perguntar ao Assistente" de qualquer tela — responde na
  // conversa daquela própria tela, não navega mais para Gestão.
  function assistantFor(screenId) {
    const conv = conversas[screenId];
    return {
      mensagens: conv.mensagens,
      digitando: conv.digitando,
      input: conv.input,
      setInput: (v) => atualizarConversa(screenId, { input: v }),
      onSubmit: (e) => {
        e.preventDefault();
        const pergunta = conv.input;
        atualizarConversa(screenId, { input: "" });
        enviarPergunta(screenId, pergunta);
      },
      onQuickPrompt: (texto, contexto) => enviarPergunta(screenId, texto, contexto),
    };
  }

  function goToAlert(alertId) {
    setFocusAlertId(alertId);
    setScreen("alertas");
  }

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden" style={{ backgroundColor: C.bg, fontFamily: "Arial, sans-serif" }}>
      {/* Topbar — marca à esquerda, nav ao centro, logo à direita */}
      <div className="flex shrink-0 items-center gap-3 px-4" style={{ backgroundColor: C.panel, borderBottom: `1px solid ${C.border}`, minHeight: 64 }}>
        <div className="shrink-0">
          <p className="text-[11px] uppercase tracking-wide leading-tight" style={{ color: C.muted }}>Vísent · ISP Edition</p>
          <p className="text-2xl font-bold leading-tight" style={{ color: C.text }}>ITX<span style={{ color: C.accent }}>View</span></p>
        </div>

        <div className="flex flex-1 justify-center overflow-x-auto">
          <nav className="inline-flex shrink-0 gap-1 rounded-lg p-1" style={{ backgroundColor: C.panel2 }}>
            {NAV.map((n) => {
              const Icon = n.icon;
              const active = screen === n.id;
              return (
                <button
                  key={n.id}
                  onClick={() => setScreen(n.id)}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                  style={{ backgroundColor: active ? C.accent : "transparent", color: active ? "#fff" : C.muted }}
                >
                  <Icon size={13} color={active ? "#fff" : C.mutedSoft} />
                  {n.label}
                </button>
              );
            })}
          </nav>
        </div>

        <img
          src={`${import.meta.env.BASE_URL}logo-visent.png`}
          alt="Vísent"
          className="h-9 w-auto shrink-0"
          style={{ filter: "brightness(0)" }}
        />
      </div>

      {/* Main */}
      <main className="flex flex-1 flex-col overflow-y-auto px-4 py-3 sm:px-6">
        <div className="mb-3 shrink-0">
          <h1 className="text-base font-semibold" style={{ color: C.text }}>{NAV.find((n) => n.id === screen)?.label}</h1>
          <p className="text-[11px]" style={{ color: C.mutedSoft }}>Dados sintéticos de demonstração — Julho 2026</p>
        </div>

        <div className="min-h-0 flex-1">
          {screen === "gestao" && <ScreenGestaoInterconexoes assistant={assistantFor("gestao")} />}
          {screen === "digrafo" && <ScreenDigrafo onGoToAlert={goToAlert} assistant={assistantFor("digrafo")} />}
          {screen === "diagramaH" && <ScreenDiagramaH assistant={assistantFor("diagramaH")} />}
          {screen === "alertas" && (
            <ScreenAlertas
              focusAlertId={focusAlertId}
              onConsumeFocus={() => setFocusAlertId(null)}
              assistant={assistantFor("alertas")}
            />
          )}
          {screen === "lcbr" && <ScreenLCBR assistant={assistantFor("lcbr")} />}
        </div>
      </main>
    </div>
  );
}
