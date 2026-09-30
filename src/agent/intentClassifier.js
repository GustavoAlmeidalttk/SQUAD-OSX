/* ------------------------------------------------------------------ */
/* CLASSIFICADOR DE INTENÇÃO — simulação por palavras-chave/regras     */
/* (não é ML real nesta fase — ver Tech Reference, seção 11.3 e        */
/* handoff RAG/SLM, seção 4). Rotula a pergunta em um dos 5             */
/* subprocessos S/PRM do eTOM e decide quais corpora/tools acionar.     */
/* ------------------------------------------------------------------ */

export const SUBPROCESSOS = {
  PROBLEM_ISSUE: "S/P Problem/Issue Management",
  SETTLEMENTS_BILLING: "S/P Settlements & Billing Management",
  INTERFACE: "S/P Interface Management",
  DEVELOPMENT: "S/P Development & Management",
  STRATEGY: "S/P Strategy & Planning",
};

// Ordem de prioridade para desempate quando mais de um subprocesso
// pontua igual — dos mais específicos/acionáveis para o mais genérico.
// "Interface Management" fica por último porque suas palavras-chave
// ("sessão", "peer", "upstream", "status") são substantivos genéricos
// que aparecem em quase toda pergunta sobre o grafo, mesmo quando a
// intenção real é outra (ex.: causa de alerta, conformidade de SLA).
const PRIORIDADE = [
  SUBPROCESSOS.PROBLEM_ISSUE,
  SUBPROCESSOS.SETTLEMENTS_BILLING,
  SUBPROCESSOS.DEVELOPMENT,
  SUBPROCESSOS.STRATEGY,
  SUBPROCESSOS.INTERFACE,
];

const REGRAS = [
  {
    subprocesso: SUBPROCESSOS.PROBLEM_ISSUE,
    // Nota: como normalizar() já remove acentos antes da comparação (ver
    // abaixo), listar a mesma palavra com e sem acento contaria em dobro —
    // manter apenas a forma acentuada canônica por palavra.
    palavras: ["por que", "porque", "alerta", "causa", "exceção", "crítico", "crítica"],
    corporaAlvo: ["acordo_interconexao"],
    usaTool: true,
    tool: "mockAlerts",
  },
  {
    subprocesso: SUBPROCESSOS.SETTLEMENTS_BILLING,
    palavras: [
      "sla", "conforme", "regulação", "anatel", "permitido",
      "e.164", "numeração", "scm", "exige",
      "contratual", "contrato", "cobertura",
    ],
    corporaAlvo: ["acordo_interconexao", "normatizacao_anatel"],
    usaTool: false,
  },
  {
    subprocesso: SUBPROCESSOS.INTERFACE,
    palavras: ["sessão", "peer", "upstream", "status"],
    corporaAlvo: [],
    usaTool: true,
    tool: "mockGraphData",
  },
  {
    subprocesso: SUBPROCESSOS.DEVELOPMENT,
    palavras: ["oferta", "custo", "contratar", "capacidade"],
    corporaAlvo: ["oferta_comercial"],
    usaTool: false,
  },
  {
    subprocesso: SUBPROCESSOS.STRATEGY,
    palavras: ["histórico", "como funciona", "o que é"],
    corporaAlvo: ["etom_tmf"],
    usaTool: false,
  },
];

function normalizar(txt) {
  return txt
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function classifyIntent(pergunta, cenarioH) {
  const alvo = normalizar(pergunta);

  const pontuacoes = REGRAS.map((regra) => {
    const score = regra.palavras.reduce((acc, palavra) => {
      return alvo.includes(normalizar(palavra)) ? acc + 1 : acc;
    }, 0);
    return { regra, score };
  });

  const maxScore = Math.max(...pontuacoes.map((p) => p.score));

  let escolhida;
  if (maxScore === 0) {
    // Nenhuma palavra-chave reconhecida — fallback para onboarding geral.
    escolhida = REGRAS.find((r) => r.subprocesso === SUBPROCESSOS.STRATEGY);
  } else {
    const candidatas = pontuacoes.filter((p) => p.score === maxScore).map((p) => p.regra);
    escolhida = candidatas.length === 1
      ? candidatas[0]
      : candidatas.sort(
          (a, b) => PRIORIDADE.indexOf(a.subprocesso) - PRIORIDADE.indexOf(b.subprocesso)
        )[0];
  }

  let corporaAlvo = [...escolhida.corporaAlvo];

  // Sinal adicional do cenário H (handoff RAG/SLM, seção 4 e Tech
  // Reference 15.2): trânsito é o cenário de maior exposição a custo
  // não contratado — sempre reforça o corpus de acordos, mesmo que as
  // palavras-chave apontem para outro subprocesso.
  if (cenarioH === "transito" && !corporaAlvo.includes("acordo_interconexao")) {
    corporaAlvo = [...corporaAlvo, "acordo_interconexao"];
  }

  return {
    subprocesso: escolhida.subprocesso,
    corporaAlvo,
    usaTool: escolhida.usaTool,
    tool: escolhida.tool || null,
  };
}
