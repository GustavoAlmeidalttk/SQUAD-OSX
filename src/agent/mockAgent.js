/* ------------------------------------------------------------------ */
/* AGENTE MOCK — composição de resposta por template, sem LLM real.    */
/* Demonstra o padrão de interação (pergunta → classificação → busca   */
/* → citação → resposta rastreável) especificado no handoff RAG/SLM,   */
/* seção 5, e no Tech Reference, seção 11.6.                           */
/* ------------------------------------------------------------------ */

import { classifyIntent } from "./intentClassifier";
import { MOCK_CORPUS } from "../data/mockCorpus";
import { ALERTS } from "../data/mockAlerts";
import { LCBR_RECS } from "../data/mockLcbr";
import { VOZ_NODES, PEER_NODES } from "../data/mockGraphData";

const HOJE = "2026-07-17";

const STOPWORDS = new Set([
  "a", "o", "as", "os", "de", "da", "do", "das", "dos", "e", "ou", "que", "um", "uma",
  "para", "com", "sem", "em", "no", "na", "nos", "nas", "por", "se", "é", "está", "esta",
  "essa", "esse", "isso", "ao", "aos", "já", "algum", "alguma", "hoje", "nosso", "nossa",
]);

function normalizar(txt) {
  return txt
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function tokenizar(txt) {
  return normalizar(txt)
    .replace(/[^\p{L}\p{N}\s.]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

/* ------------------------------------------------------------------ */
/* BUSCA NO CORPUS — palavra-chave, não embedding (ver seção 11.2/11.7) */
/* Filtro de vigência aplicado ANTES do ranqueamento por similaridade:  */
/* documentos revogados nunca entram no resultado.                     */
/* ------------------------------------------------------------------ */
export function searchMockCorpus(pergunta, corporaAlvo, maxResults = 2) {
  if (!corporaAlvo?.length) return [];
  const termos = tokenizar(pergunta);
  const perguntaNorm = normalizar(pergunta);

  const candidatos = MOCK_CORPUS.filter(
    (d) => corporaAlvo.includes(d.corpus) && d.vigencia.status !== "revogada"
  );

  const pontuados = candidatos.map((doc) => {
    const textoDoc = normalizar(`${doc.titulo} ${doc.texto} ${doc.partner || ""}`);
    let score = termos.reduce((acc, termo) => (textoDoc.includes(termo) ? acc + 1 : acc), 0);
    // Reforço: menção direta ao nome do partner na pergunta.
    if (doc.partner && perguntaNorm.includes(normalizar(doc.partner.split("·").pop().trim()))) {
      score += 3;
    }
    return { doc, score };
  });

  const comMatch = pontuados.filter((p) => p.score > 0).sort((a, b) => b.score - a.score);
  const resultado = (comMatch.length ? comMatch : pontuados).slice(0, maxResults);
  return resultado.map((p) => p.doc);
}

/* ------------------------------------------------------------------ */
/* TOOL-CALLING — consulta direta aos dados ao vivo (não é RAG)        */
/* ------------------------------------------------------------------ */
function encontrarAlertaRelevante(pergunta, contexto) {
  if (contexto?.alertId) return ALERTS.find((a) => a.id === contexto.alertId) || null;

  const perguntaNorm = normalizar(pergunta);
  const porMencao = ALERTS.find((a) => perguntaNorm.includes(normalizar(a.objeto.split(/[→↔]/).pop().trim())));
  if (porMencao) return porMencao;

  const porTermoGenerico = ALERTS.find((a) => {
    const termosObjeto = tokenizar(a.objeto);
    return termosObjeto.some((t) => perguntaNorm.includes(t));
  });
  if (porTermoGenerico) return porTermoGenerico;

  const prioridadeEstado = { "Exceção": 3, "Crítico": 2, "Atenção": 1, "Normal": 0 };
  return [...ALERTS].sort((a, b) => prioridadeEstado[b.estado] - prioridadeEstado[a.estado])[0];
}

function encontrarNoRelevante(pergunta) {
  const perguntaNorm = normalizar(pergunta);
  const todos = [...VOZ_NODES, ...PEER_NODES];
  return todos.find((n) => perguntaNorm.includes(normalizar(n.label.split("·").pop().trim()))) || null;
}

export function queryMockData(pergunta, contexto, tool) {
  if (tool === "mockGraphData") {
    return { tipo: "no", dado: encontrarNoRelevante(pergunta) };
  }
  // default: mockAlerts
  if (contexto?.lcbrIndex != null) {
    return { tipo: "lcbr", dado: LCBR_RECS[contexto.lcbrIndex] };
  }
  return { tipo: "alerta", dado: encontrarAlertaRelevante(pergunta, contexto) };
}

/* ------------------------------------------------------------------ */
/* FAQ CONCEITUAL — respostas fixas para onboarding (domínio fechado,  */
/* ver Tech Reference 11.4) usadas pelo subprocesso Strategy&Planning. */
/* ------------------------------------------------------------------ */
const FAQ_GERAL = [
  {
    chave: ["lcbr"],
    resposta: "O LCBR (Least Cost Best Route) é o motor consultivo que recomenda a rota de menor custo entre os caminhos viáveis para o tráfego de saída, combinando custo comercial, qualidade (estado Markov da rota/sessão) e, com a camada de RAG/SLM, um quarto insumo — compliance: antes de expor a recomendação, verifica se a rota respeita o SLA mínimo do acordo de interconexão vigente e a normatização Anatel aplicável. Opera em modo consultivo, sem aplicação automática.",
  },
  {
    chave: ["diagrama h", "cenario h", "cenário h"],
    resposta: "O Diagrama H classifica o tráfego em torno de um ponto de interconexão (POI) em quatro cenários: interno (não atravessa o POI), saída, entrada e trânsito/transporte (não se origina nem termina na rede do ISP — o cenário de maior exposição a custo não contratado). Cada aresta do grafo multiplex recebe esse atributo como uma tag de contexto adicional, sem exigir nova fonte de dado.",
  },
  {
    chave: ["bayes", "causa provavel", "causa provável"],
    resposta: "A camada Bayesiana calcula, para cada alerta, um score de causa provável entre hipóteses concorrentes (ex.: sobrecarga real, erro de roteamento, falha de central), a partir de evidências observadas no CDR/tensor. É a base do painel 'Score de causa provável' na tela de Alertas.",
  },
  {
    chave: ["markov"],
    resposta: "A camada de Markov estima a probabilidade de uma rota ou sessão transitar para um estado mais crítico na próxima janela de tempo, permitindo ação preventiva antes da degradação efetiva — é a base do painel 'Antecipação' na tela de Alertas e de parte das recomendações do LCBR.",
  },
];

function respostaFaq(pergunta) {
  const perguntaNorm = normalizar(pergunta);
  const item = FAQ_GERAL.find((f) => f.chave.some((k) => perguntaNorm.includes(normalizar(k))));
  return item?.resposta || null;
}

/* ------------------------------------------------------------------ */
/* MONTAGEM DA RESPOSTA — template simples, não geração real de LLM   */
/* ------------------------------------------------------------------ */
function formatarVigencia(v) {
  if (v.status === "revogada") return `revogada em ${v.fim}`;
  if (v.status === "futura") return `publicada, vigência a partir de ${v.inicio}`;
  return `vigente desde ${v.inicio}`;
}

function montarResposta(pergunta, intent, docs, dadosVivos, contexto) {
  const partes = [];

  // Pergunta originada do botão "Perguntar ao Assistente" na tela LCBR —
  // a recomendação já traz o próprio motivo; o agente só precisa expor
  // isso de forma rastreável e citar o acordo/oferta relacionado (ver
  // handoff RAG/SLM, seção 7). Verificado antes do roteamento por
  // subprocesso porque o dado vivo aqui é uma recomendação, não um alerta.
  if (dadosVivos?.tipo === "lcbr" && dadosVivos.dado) {
    const rec = dadosVivos.dado;
    partes.push(
      `Recomendação do LCBR para "${rec.destino}": migrar de "${rec.atual}" para "${rec.recomendada}" (${rec.economia}). Motivo: ${rec.motivo}`
    );
    if (docs.length) {
      partes.push(`O acordo/oferta citado abaixo fundamenta a viabilidade contratual desta recomendação.`);
    }
    return partes.join(" ");
  }

  if (contexto?.cenarioH === "transito") {
    const acordos = docs.filter((d) => d.corpus === "acordo_interconexao");
    const semCoberturaTransito = acordos.filter((d) => !normalizar(d.texto).includes("transito"));
    partes.push(
      "Cenário H = trânsito: por especificação do Tech Reference (seção 15.1), este é o cenário de maior exposição a custo não contratado, então o corpus de acordos de interconexão foi checado independentemente do assunto literal da pergunta."
    );
    if (semCoberturaTransito.length) {
      partes.push(
        `Dos acordos revisados, "${semCoberturaTransito[0].titulo}" não menciona cobertura para tráfego de trânsito de terceiros — recomenda-se validar manualmente antes de rotear esse tráfego por essa interconexão.`
      );
    } else if (acordos.length) {
      partes.push(`Os acordos revisados (ver citações) mencionam explicitamente a condição de trânsito de terceiros — confirme a cláusula específica antes de tratar como coberta.`);
    } else {
      partes.push("Não localizei acordo de interconexão com menção explícita a tráfego de trânsito de terceiros no corpus sintético atual — trate como não coberto até validação manual.");
    }
    return partes.join(" ");
  }

  if (intent.subprocesso === "S/P Problem/Issue Management") {
    const alerta = dadosVivos?.dado;
    if (alerta) {
      const [causaTopo, probTopo] = alerta.causas[0];
      partes.push(
        `O objeto "${alerta.objeto}" está em estado ${alerta.estado} (${alerta.id}). Causa mais provável (Bayes): ${causaTopo} (${Math.round(probTopo * 100)}%). ${alerta.nota}`
      );
      if (alerta.prob != null) {
        partes.push(`Antecipação (Markov): ${Math.round(alerta.prob * 100)}% de probabilidade de transição para Crítico na próxima janela.`);
      }
    } else {
      partes.push("Não localizei um alerta específico correspondente a essa pergunta nos dados sintéticos atuais.");
    }
    if (docs.length) {
      partes.push(`O acordo de interconexão aplicável (ver citação abaixo) define os limites operacionais contratados para esse objeto.`);
    }
  } else if (intent.subprocesso === "S/P Settlements & Billing Management") {
    const acordoDoc = docs.find((d) => d.corpus === "acordo_interconexao" && d.sla);
    if (acordoDoc) {
      const slaTxt = Object.entries(acordoDoc.sla)
        .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
        .join(", ");
      partes.push(`Segundo "${acordoDoc.titulo}" (${formatarVigencia(acordoDoc.vigencia)}), o SLA contratado é: ${slaTxt}.`);
    } else {
      partes.push("Não localizei um acordo com parâmetros de SLA explícitos para o objeto referenciado nesta pergunta.");
    }
    const normaDoc = docs.find((d) => d.corpus === "normatizacao_anatel");
    if (normaDoc) {
      partes.push(`Do ponto de vista regulatório, "${normaDoc.titulo}" (${formatarVigencia(normaDoc.vigencia)}) é a norma aplicável — verifique a vigência antes de tratar como definitiva.`);
    }
  } else if (intent.subprocesso === "S/P Interface Management") {
    const no = dadosVivos?.dado;
    if (no) {
      partes.push(
        `${no.label} (${no.id}) está atualmente ${no.state ? `em estado ${no.state}` : "operacional, sem estado de alerta associado"}. Esta é uma consulta direta ao grafo multiplex (tool-calling), sem necessidade de busca documental.`
      );
    } else {
      partes.push("Não identifiquei um nó específico do grafo (sessão/PPI) mencionado nesta pergunta.");
    }
  } else if (intent.subprocesso === "S/P Development & Management") {
    if (docs.length) {
      partes.push(`Encontrei ${docs.length} oferta(s) comercial(is) relevante(s) — ver citações abaixo para detalhes de faixas, prazos e critérios.`);
    } else {
      partes.push("Não localizei oferta comercial específica para esta pergunta no catálogo sintético atual.");
    }
  } else {
    // S/P Strategy & Planning — onboarding conceitual
    const faq = respostaFaq(pergunta);
    if (faq) {
      partes.push(faq);
    } else if (docs.length) {
      partes.push(`Esta é uma pergunta de caráter conceitual, roteada ao subprocesso Strategy & Planning. Ver "${docs[0].titulo}" para contexto adicional sobre este domínio de processo.`);
    } else {
      partes.push("Esta pergunta foi classificada como conceitual/onboarding, mas não encontrei conteúdo específico associado no corpus sintético atual.");
    }
  }

  return partes.join(" ");
}

/* ------------------------------------------------------------------ */
/* PORTA DE ENTRADA DO MOCK                                            */
/* ------------------------------------------------------------------ */
export async function askAgent(pergunta, contexto = {}) {
  const intent = classifyIntent(pergunta, contexto.cenarioH);

  const dadosVivos = intent.usaTool ? queryMockData(pergunta, contexto, intent.tool) : null;
  // Reforça a busca documental com o objeto identificado ao vivo (ex.: o
  // PPI/partner do alerta), para que a citação corresponda à entidade
  // correta mesmo quando a pergunta não a menciona pelo nome.
  const consultaBusca = dadosVivos?.dado?.objeto ? `${pergunta} ${dadosVivos.dado.objeto}` : pergunta;
  const docs = intent.corporaAlvo.length ? searchMockCorpus(consultaBusca, intent.corporaAlvo) : [];

  return {
    resposta: montarResposta(pergunta, intent, docs, dadosVivos, contexto),
    intent: intent.subprocesso,
    citacoes: docs.map((d) => ({ titulo: d.titulo, corpus: d.corpus, vigencia: d.vigencia, docUrl: d.docUrl, pdfUrl: d.pdfUrl })),
    dadosVivos,
  };
}

export const _HOJE_REFERENCIA = HOJE;
