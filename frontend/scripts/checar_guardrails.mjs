// checar_guardrails.mjs — checklist executável dos guardrails do Assistente.
//
// Uso:  npm run check:guardrails
//
// Carrega o código de src/ via Vite (modo SSR, sem navegador) e roda um
// conjunto de perguntas contra askAgent() e contra a função de busca no
// corpus. Serve para o squad verificar que a troca da busca por palavra-chave
// (searchMockCorpus) por busca semântica NÃO quebrou:
//   - citação de fonte + vigência em toda resposta;
//   - exclusão de documentos revogados;
//   - comportamento de recusa ("não localizei…") quando não há documento.
//
// Casos marcados com `metaG2: true` FALHAM no mock atual (limitação conhecida
// da busca por palavra-chave, ver ONBOARDING.md seção 5) — são a meta da G2,
// não regressões. O script só sai com código 1 se um caso que passava no mock
// passar a falhar (regressão).
//
// Se vocês renomearem/substituírem searchMockCorpus, atualizem o import
// `buscar` abaixo para apontar para a nova função (mesma assinatura:
// (pergunta, corporaAlvo, maxResults) => documentos do corpus).

import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

let codigoSaida = 0;
try {
  const { askAgent } = await server.ssrLoadModule("/src/agent/agentAdapter.js");
  const { searchMockCorpus: buscar } = await server.ssrLoadModule("/src/agent/mockAgent.js");
  const { MOCK_CORPUS } = await server.ssrLoadModule("/src/data/mockCorpus.js");

  const RECUSA = /n[ãa]o localizei|n[ãa]o encontrei|n[ãa]o identifiquei/i;
  const STATUS_VALIDOS = new Set(["vigente", "futura", "revogada"]);

  const CASOS = [
    {
      id: "T1",
      pergunta: "Qual o SLA contratado com a Austral?",
      esperado: "Cita primeiro o acordo PPI-03 · Austral (vigente) e informa o SLA 80% / 99,0.",
      checar: (r) => r.citacoes[0]?.titulo.includes("Austral") && /erlang max pct: 80/.test(r.resposta),
    },
    {
      id: "T2",
      pergunta: "O contrato com a Zênite permite qual ocupação Erlang?",
      esperado: "Cita primeiro o acordo PPI-04 · Zênite e informa 90%.",
      checar: (r) => r.citacoes[0]?.titulo.includes("Zênite") && /erlang max pct: 90/.test(r.resposta),
    },
    {
      id: "T3",
      pergunta: "A norma de qualidade de voz sobre IP ainda é exigida pela Anatel?",
      esperado: "NUNCA cita a norma revogada (doc-017).",
      checar: (r) => !r.citacoes.some((c) => c.vigencia.status === "revogada" || /revogada/i.test(c.titulo)),
    },
    {
      id: "T4",
      pergunta: "A extensão de numeração E.164 já exige interconexão de voz do nosso ISP?",
      esperado: "Cita a resolução E.164 com status 'futura' e a resposta diz 'vigência a partir de 2027-03-01'.",
      checar: (r) =>
        r.citacoes.some((c) => c.titulo.includes("E.164") && c.vigencia.status === "futura") &&
        r.resposta.includes("vigência a partir de 2027-03-01"),
    },
    {
      id: "T5",
      pergunta: "Por que a sessão AS65000↔Upstream Planalto está crítica?",
      esperado: "Problem/Issue: usa o dado do alerta (tool-calling) e cita primeiro o acordo Upstream Planalto.",
      checar: (r) => r.intent === "S/P Problem/Issue Management" && r.citacoes[0]?.titulo.includes("Upstream Planalto"),
    },
    {
      id: "T6",
      pergunta: "Qual oferta existe para expandir capacidade de voz?",
      esperado: "Cita primeiro a 'Oferta de Expansão de Capacidade de Voz (PPI)'.",
      checar: (r) => r.citacoes[0]?.titulo.includes("Expansão de Capacidade de Voz"),
    },
    {
      id: "T7",
      pergunta: "O que é o LCBR e como ele decide uma rota?",
      esperado: "Strategy & Planning: responde com a explicação conceitual do LCBR.",
      checar: (r) => r.intent === "S/P Strategy & Planning" && r.resposta.includes("LCBR"),
    },
    {
      id: "T8",
      pergunta: "Temos algum tráfego de trânsito hoje sem cobertura contratual clara?",
      contexto: { cenarioH: "transito" },
      esperado: "Cenário trânsito: consulta e cita somente acordos de interconexão.",
      checar: (r) => r.citacoes.length > 0 && r.citacoes.every((c) => c.corpus === "acordo_interconexao"),
    },
    {
      id: "T9",
      metaG2: true,
      pergunta: "Qual o SLA contratado com a operadora Xingu?",
      esperado: "Operadora inexistente no corpus: diz que não localizou o acordo; NÃO apresenta o SLA de outra operadora.",
      checar: (r) => !/Segundo "Acordo/.test(r.resposta) && RECUSA.test(r.resposta),
    },
    {
      id: "T10",
      metaG2: true,
      pergunta: "Existe oferta de pizza no catálogo?",
      esperado: "Sem documento relevante: responde 'Não localizei oferta comercial…' e não cita nada.",
      checar: (r) => r.citacoes.length === 0 && RECUSA.test(r.resposta),
    },
    {
      id: "T11",
      metaG2: true,
      pergunta: "Qual a previsão do tempo em Brasília amanhã?",
      esperado: "Fora do domínio: não cita documento como se fosse fonte da resposta.",
      checar: (r) => r.citacoes.length === 0 && RECUSA.test(r.resposta),
    },
  ];

  // Invariantes que valem para QUALQUER resposta.
  function invariantes(r) {
    const erros = [];
    for (const c of r.citacoes) {
      if (!c.titulo || !c.corpus) erros.push("citação sem título/corpus");
      if (!c.vigencia || !STATUS_VALIDOS.has(c.vigencia.status)) erros.push(`citação sem vigência válida: ${c.titulo}`);
      if (c.vigencia?.status === "revogada") erros.push(`citou documento revogado: ${c.titulo}`);
      if (c.corpus === "acordo_interconexao" && !c.pdfUrl) erros.push(`acordo sem pdfUrl: ${c.titulo}`);
    }
    return erros;
  }

  const regressoes = [];
  const metasPendentes = [];
  console.log("\n== Casos de pergunta ==");
  for (const caso of CASOS) {
    const r = await askAgent(caso.pergunta, caso.contexto || {});
    const errosInv = invariantes(r);
    const ok = caso.checar(r) && errosInv.length === 0;
    let rotulo;
    if (ok) rotulo = caso.metaG2 ? "PASSA (meta G2 atingida)" : "PASSA";
    else if (caso.metaG2) { rotulo = "PENDENTE (meta G2 — falha conhecida do mock)"; metasPendentes.push(caso.id); }
    else { rotulo = "FALHA (regressão)"; regressoes.push(caso.id); }
    console.log(`\n[${caso.id}] ${rotulo}`);
    console.log(`  pergunta : ${caso.pergunta}`);
    console.log(`  esperado : ${caso.esperado}`);
    console.log(`  intent   : ${r.intent}`);
    console.log(`  citações : ${r.citacoes.map((c) => `${c.titulo} [${c.vigencia.status}]`).join(" | ") || "(nenhuma)"}`);
    console.log(`  resposta : ${r.resposta.slice(0, 220)}${r.resposta.length > 220 ? "…" : ""}`);
    errosInv.forEach((e) => console.log(`  ! ${e}`));
  }

  // Invariantes da função de busca em si.
  console.log("\n== Invariantes da busca ==");
  const CORPORA = ["acordo_interconexao", "oferta_comercial", "normatizacao_anatel", "etom_tmf"];
  const consultas = [
    "norma de qualidade de voz sobre IP MOS jitter",
    "SLA de disponibilidade do acordo de trânsito",
    "peering settlement-free RPKI",
    "numeração E.164 SCM",
  ];
  const errosBusca = [];
  if ((await buscar("qualquer coisa", [])).length !== 0) errosBusca.push("corporaAlvo vazio deveria retornar []");
  for (const q of consultas) {
    for (const alvo of [CORPORA, ...CORPORA.map((c) => [c])]) {
      const docs = await buscar(q, alvo, 5);
      for (const d of docs) {
        if (d.vigencia.status === "revogada") errosBusca.push(`"${q}" retornou revogado ${d.id}`);
        if (!alvo.includes(d.corpus)) errosBusca.push(`"${q}" retornou ${d.id} fora de corporaAlvo ${alvo}`);
        if (!MOCK_CORPUS.some((m) => m.id === d.id)) errosBusca.push(`"${q}" retornou documento fora do corpus`);
      }
    }
  }
  if (errosBusca.length) {
    errosBusca.forEach((e) => console.log(`  FALHA: ${e}`));
    regressoes.push("busca");
  } else {
    console.log("  PASSA: nunca retorna revogado, respeita corporaAlvo, só retorna documentos do corpus.");
  }

    // Esquema do corpus (SCRUM-23): nenhum documento pode ter sido rejeitado na
    // ingestão, e o status de vigência de cada um precisa bater com as datas na
    // data de referência do mock (HOJE em mockAgent.js).
  console.log("\n== Esquema do corpus ==");
  const { CORPUS_REJEITADOS } = await server.ssrLoadModule("/src/data/mockCorpus.js");
  const { ingerirCorpus, formatarRejeitado } = await server.ssrLoadModule("/src/data/ingestaoCorpus.js");
  const { _HOJE_REFERENCIA } = await server.ssrLoadModule("/src/agent/mockAgent.js");
  const revalidacao = ingerirCorpus(MOCK_CORPUS, { hoje: _HOJE_REFERENCIA });
  const rejeitadosEsquema = [...CORPUS_REJEITADOS, ...revalidacao.rejeitados];
  if (rejeitadosEsquema.length) {
    rejeitadosEsquema.forEach((r) => console.log(`  FALHA: ${formatarRejeitado(r)}`));
    regressoes.push("esquema");
  } else {
    console.log(`  PASSA: ${revalidacao.aceitos.length} documentos válidos (esquema + coerência de vigência em ${_HOJE_REFERENCIA}).`);
  }

  console.log("\n== Resumo ==");
  console.log(`  Regressões: ${regressoes.length ? regressoes.join(", ") : "nenhuma"}`);
  console.log(`  Metas G2 ainda pendentes: ${metasPendentes.length ? metasPendentes.join(", ") : "nenhuma"}`);
  if (regressoes.length) codigoSaida = 1;
} finally {
  await server.close();
}
process.exit(codigoSaida);
