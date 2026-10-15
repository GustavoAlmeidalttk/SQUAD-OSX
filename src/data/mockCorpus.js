/* ------------------------------------------------------------------ */
/* CORPUS SINTÉTICO — documentos fictícios para demonstrar retrieval    */
/* plausível pela camada de RAG/SLM do Assistente (mock, sem embedding  */
/* real — ver Tech Reference, seção 11.2 e 11.7).                      */
/*                                                                      */
/* Todos os nomes de operadoras e parceiros (Boreal, Meridiana,         */
/* Austral, Zênite, Planalto, Hiperescala Alfa, CDN Beta, Streaming     */
/* Gama, ISP Regional A) e todos os números de SLA são FICTÍCIOS.       */
/* Não use nomes de empresas reais ao expandir este corpus.             */
/* ------------------------------------------------------------------ */

import { ingerirCorpus, formatarRejeitado } from "./ingestaoCorpus.js";

  import { DOCS_AMPLIACAO_G1 } from "./corpusAmpliacaoG1.js";

// Corpus bruto: tudo o que está escrito abaixo. Só o que passar na validação
// do esquema (corpusSchema.js, ver docs/esquema-corpus.md) vira MOCK_CORPUS.
const CORPUS_BRUTO = [
  /* ---------------- acordo_interconexao — voz (PPI) ---------------- */
  {
    id: "doc-001",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Interconexão de Voz — PPI-01 · Boreal",
    vigencia: { inicio: "2023-04-01", fim: null, status: "vigente" },
    partner: "PPI-01 · Boreal",
    sla: { erlang_max_pct: 85, disponibilidade_pct: 99.5 },
    texto: "Acordo bilateral de interconexão de voz entre a rede do ISP e a rede da Boreal via PPI-01, nos termos do Regulamento Geral de Interconexão. Estabelece capacidade contratada em Erlang por rota de DDD, com obrigação de expansão de capacidade quando a ocupação ultrapassar 85% da capacidade planejada por período superior a 2h consecutivas. Disponibilidade mínima contratada de 99,5% mensal. Roteamento alternativo entre PPIs é permitido em caso de sobrecarga, desde que reportado à outra parte em até 24h.",
  },
  {
    id: "doc-002",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Interconexão de Voz — PPI-02 · Meridiana",
    vigencia: { inicio: "2022-11-15", fim: null, status: "vigente" },
    partner: "PPI-02 · Meridiana",
    sla: { erlang_max_pct: 85, disponibilidade_pct: 99.5 },
    texto: "Acordo de interconexão de voz via PPI-02 com a Meridiana, com condições equivalentes às demais operadoras integradas: capacidade contratada por rota de DDD, limite operacional de 85% de ocupação Erlang, disponibilidade mínima de 99,5%. Cláusula de simetria de tráfego de entrada e saída conforme Regulamento Geral de Interconexão vigente.",
  },
  {
    id: "doc-003",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Interconexão de Voz — PPI-03 · Austral",
    vigencia: { inicio: "2021-06-01", fim: null, status: "vigente" },
    partner: "PPI-03 · Austral",
    sla: { erlang_max_pct: 80, disponibilidade_pct: 99.0 },
    texto: "Acordo de interconexão de voz via PPI-03 com a Austral, com limite operacional de 80% de ocupação Erlang (mais conservador que os demais acordos vigentes) e disponibilidade mínima de 99,0%. Inclui cláusula de qualidade de enriquecimento de CDR (mismatch de código nacional/CN) com prazo de correção de 48h após notificação formal.",
  },
  {
    id: "doc-004",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Interconexão de Voz — PPI-04 · Zênite",
    vigencia: { inicio: "2024-01-10", fim: null, status: "vigente" },
    partner: "PPI-04 · Zênite",
    sla: { erlang_max_pct: 90, disponibilidade_pct: 99.5 },
    texto: "Acordo de interconexão de voz via PPI-04 com a Zênite. Limite operacional de 90% de ocupação Erlang antes de caracterizar sobrecarga contratual — o mais permissivo entre os quatro PPIs vigentes. Disponibilidade mínima de 99,5%. Cláusula de contingência prevê rota alternativa obrigatória para DDDs com rota única quando a ocupação ultrapassar o limite por mais de 3h consecutivas.",
  },
  /* ---------------- acordo_interconexao — peering (BGP) ------------- */
  {
    id: "doc-005",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Trânsito IP — Upstream Boreal Fibra",
    vigencia: { inicio: "2023-02-01", fim: null, status: "vigente" },
    partner: "Upstream Boreal Fibra",
    sla: { disponibilidade_pct: 99.9, latencia_max_ms: 25, capacidade_contratada_gbps: 10 },
    texto: "Contrato de trânsito IP full-route com a Boreal Fibra, capacidade contratada de 10 Gbps, disponibilidade mínima de 99,9% e latência máxima de 25ms para destinos nacionais. Cláusula de saturação: acima de 85% de utilização média em janela de 1h, o ISP deve notificar a Boreal Fibra com 30 dias de antecedência para negociar upgrade de capacidade; acima de 95%, a operadora não garante SLA de latência.",
  },
  {
    id: "doc-006",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Trânsito IP — Upstream Planalto",
    vigencia: { inicio: "2022-08-15", fim: null, status: "vigente" },
    partner: "Upstream Planalto",
    sla: { disponibilidade_pct: 99.5, latencia_max_ms: 30, capacidade_contratada_gbps: 5 },
    texto: "Contrato de trânsito IP com a Planalto, capacidade contratada de 5 Gbps, disponibilidade mínima de 99,5%. Cláusula de estabilidade de sessão BGP: mais de 2 flaps de sessão em janela de 24h caracteriza não conformidade e dá direito a crédito proporcional na fatura do mês. Cláusula de congestionamento de porta IX prevê expansão obrigatória em até 15 dias úteis após notificação de saturação sustentada.",
  },
  {
    id: "doc-007",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Peering — AS65000 × Peer Hiperescala Alfa",
    vigencia: { inicio: "2020-05-01", fim: null, status: "vigente" },
    partner: "Peer Hiperescala Alfa",
    sla: { disponibilidade_pct: 99.9, latencia_max_ms: 15 },
    texto: "Acordo de peering settlement-free bilateral entre AS65000 e a rede da Hiperescala Alfa, sem custo de tráfego entre as partes, sujeito a critério de proporcionalidade de tráfego (ratio máximo 3:1 entre as direções). Latência-alvo de 15ms para tráfego de cache/CDN. Não cobre tráfego de trânsito de terceiros — apenas tráfego originado ou destinado às redes diretamente conectadas ao acordo.",
  },
  {
    id: "doc-008",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Peering — AS65000 × Peer CDN Beta",
    vigencia: { inicio: "2021-09-20", fim: null, status: "vigente" },
    partner: "Peer CDN Beta",
    sla: { disponibilidade_pct: 99.9, latencia_max_ms: 10 },
    texto: "Acordo de peering settlement-free com a CDN Beta, com cláusula de segurança de roteamento: ambas as partes se comprometem a manter RPKI (Resource Public Key Infrastructure) válido para os prefixos anunciados via esta sessão. Anúncio de prefixo com RPKI inválido ou mudança abrupta de AS-path sem aviso prévio caracteriza violação do acordo e autoriza suspensão temporária da sessão pela parte afetada até resolução.",
  },
  {
    id: "doc-009",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Peering — AS65000 × Peer Streaming Gama",
    vigencia: { inicio: "2022-03-01", fim: null, status: "vigente" },
    partner: "Peer Streaming Gama",
    sla: { disponibilidade_pct: 99.9, latencia_max_ms: 10 },
    texto: "Acordo de peering com cache local (appliance de CDN) da Streaming Gama hospedado na rede do ISP. Sem custo de tráfego entre as partes; o ISP arca com energia e rack do appliance de cache. Cláusula de dimensionamento: a Streaming Gama pode solicitar upgrade do appliance quando o tráfego médio ultrapassar 80% da capacidade da interface por 7 dias consecutivos.",
  },
  {
    id: "doc-010",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Peering — AS65000 × Peer ISP Regional A",
    vigencia: { inicio: "2025-06-01", fim: null, status: "vigente" },
    partner: "Peer ISP Regional A",
    sla: { disponibilidade_pct: 99.0, latencia_max_ms: 20 },
    texto: "Acordo de peering settlement-free regional, viabilizando troca direta de tráfego para prefixos concentrados na região Sudeste sem passar por trânsito pago. Latência-alvo de 20ms. Cláusula de reciprocidade: ambas as partes podem anunciar rotas mais específicas para prefixos próprios sem necessidade de novo acordo, desde que dentro do escopo geográfico já definido em anexo técnico.",
  },

  /* ---------------- oferta_comercial ---------------- */
  {
    id: "doc-011",
    corpus: "oferta_comercial",
    titulo: "Catálogo de Trânsito IP — Faixas de Banda",
    vigencia: { inicio: "2026-01-01", fim: null, status: "vigente" },
    texto: "Tabela de oferta comercial de trânsito IP para upstreams: 1 Gbps (entrada), 5 Gbps (intermediária), 10 Gbps e 20 Gbps (faixas superiores), com desconto degressivo por volume contratado. Prazo mínimo de contrato de 12 meses para as faixas acima de 5 Gbps. Upgrade de faixa pode ser solicitado a qualquer momento, com prazo de implementação de até 15 dias úteis sujeito a disponibilidade de porta.",
  },
  {
    id: "doc-012",
    corpus: "oferta_comercial",
    titulo: "Critérios de Elegibilidade — Peering Settlement-Free",
    vigencia: { inicio: "2025-01-01", fim: null, status: "vigente" },
    texto: "Critérios para elegibilidade a peering settlement-free (sem custo) com a rede do ISP: volume mínimo de tráfego bilateral, presença em pelo menos um ponto de troca de tráfego (PTT) comum, e proporcionalidade de tráfego dentro do ratio 3:1. Redes que não atendem aos critérios são direcionadas para oferta de trânsito pago (ver Catálogo de Trânsito IP).",
  },
  {
    id: "doc-013",
    corpus: "oferta_comercial",
    titulo: "Oferta de Expansão de Capacidade de Voz (PPI)",
    vigencia: { inicio: "2026-02-01", fim: null, status: "vigente" },
    texto: "Oferta comercial para expansão de capacidade Erlang em PPIs existentes, com dois modelos: expansão incremental (adição de troncos E1/SIP sobre a rota existente) e nova rota alternativa (para DDDs com rota única, mitigando risco de indisponibilidade total). Prazo de implementação de 10 a 20 dias úteis dependendo da modalidade e da operadora parceira.",
  },
  {
    id: "doc-014",
    corpus: "oferta_comercial",
    titulo: "Upgrade de Porta IX — Trânsito × Peering Regional",
    vigencia: { inicio: "2026-03-01", fim: null, status: "vigente" },
    texto: "Oferta de upgrade de porta em ponto de troca de tráfego (IX) regional, permitindo migrar parte do tráfego hoje escoado via trânsito pago para peering direto quando um peer regional elegível estiver disponível. Inclui simulação de economia estimada com base no volume médio de tráfego migrado, calculada automaticamente pelo motor LCBR.",
  },

  /* ---------------- normatizacao_anatel ---------------- */
  {
    id: "doc-015",
    corpus: "normatizacao_anatel",
    titulo: "Resolução Anatel — Extensão de Numeração E.164 ao SCM",
    vigencia: { inicio: "2027-03-01", fim: null, status: "futura" },
    texto: "Resolução que estende a obrigatoriedade de numeração E.164 a prestadoras de Serviço de Comunicação Multimídia (SCM) que ofertem serviço de voz sobre IP como parte de pacote combinado, equiparando-as, para fins de interconexão, às prestadoras de STFC. A resolução já foi publicada mas entra em vigor apenas em 01/03/2027 — antes dessa data, obrigações de interconexão de voz do SCM permanecem regidas pelo regime anterior.",
  },
  {
    id: "doc-016",
    corpus: "normatizacao_anatel",
    titulo: "Regulamento Geral de Interconexão (RGI) — Simetria de SLA",
    vigencia: { inicio: "2019-07-01", fim: null, status: "vigente" },
    texto: "O RGI estabelece que os parâmetros de qualidade e disponibilidade contratados para tráfego de saída em um acordo de interconexão devem ser espelhados, em condições equivalentes, para o tráfego de entrada na direção inversa — vedada a prática de SLA assimétrico sem justificativa técnica documentada e aprovada pelas partes.",
  },
  {
    id: "doc-017",
    corpus: "normatizacao_anatel",
    titulo: "Norma de Qualidade de Voz sobre IP (revogada)",
    vigencia: { inicio: "2015-01-01", fim: "2023-12-31", status: "revogada" },
    texto: "Norma anterior que estabelecia parâmetros mínimos de qualidade (MOS, jitter, perda de pacotes) para voz sobre IP interconectada ao STFC. Revogada em 31/12/2023 e substituída por regulamentação mais recente incorporada ao Regulamento Geral de Interconexão vigente — não deve ser citada como base normativa em respostas atuais.",
  },
  {
    id: "doc-018",
    corpus: "normatizacao_anatel",
    titulo: "Resolução sobre Portabilidade Numérica e Roteamento",
    vigencia: { inicio: "2020-03-01", fim: null, status: "vigente" },
    texto: "Estabelece a obrigatoriedade de consulta ao banco de dados de portabilidade antes do roteamento de chamadas para números portados, e define responsabilidade solidária entre operadoras de origem e destino em caso de erro de roteamento por falha de consulta à base de portabilidade.",
  },

  /* ---------------- etom_tmf — um por subprocesso S/PRM ------------- */
  {
    id: "doc-019",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Strategy & Planning",
    vigencia: { inicio: "2018-01-01", fim: null, status: "vigente" },
    texto: "Subprocesso eTOM Partners responsável pelo planejamento estratégico do relacionamento com fornecedores e parceiros de interconexão — decisões de médio/longo prazo sobre quais parcerias buscar, expandir ou encerrar. No ITXView ISP Edition, corresponde a perguntas de caráter conceitual/onboarding sobre como os mecanismos do produto (LCBR, Diagrama H, Bayes/Markov) funcionam.",
  },
  {
    id: "doc-020",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Development & Management",
    vigencia: { inicio: "2018-01-01", fim: null, status: "vigente" },
    texto: "Subprocesso eTOM Partners responsável pelo desenvolvimento e gestão do catálogo de ofertas e produtos oferecidos por/para parceiros — inclui negociação de novas faixas de capacidade, novos modelos de oferta comercial e critérios de elegibilidade. No ITXView, corresponde a perguntas sobre custo, contratação e capacidade disponível.",
  },
  {
    id: "doc-021",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Interface Management",
    vigencia: { inicio: "2018-01-01", fim: null, status: "vigente" },
    texto: "Subprocesso eTOM Partners responsável pela gestão operacional das interfaces técnicas com parceiros — sessões BGP, PPIs de voz, status de conectividade. No ITXView, corresponde a perguntas sobre o estado atual de uma sessão ou rota específica, respondidas via consulta direta ao grafo multiplex (tool-calling), sem necessidade de RAG documental.",
  },
  {
    id: "doc-022",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Problem/Issue Management",
    vigencia: { inicio: "2018-01-01", fim: null, status: "vigente" },
    texto: "Subprocesso eTOM Partners responsável pela gestão de problemas e incidentes na relação com parceiros de interconexão — diagnóstico de causa provável de degradação, alertas e histórico de ocorrências. No ITXView, corresponde às perguntas de 'por quê' sobre alertas ativos ou históricos, combinando dado ao vivo (CDRView/Bayes/Markov) com a cláusula contratual aplicável.",
  },
  {
    id: "doc-023",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Settlements & Billing Management",
    vigencia: { inicio: "2018-01-01", fim: null, status: "vigente" },
    texto: "Subprocesso eTOM Partners responsável pela liquidação financeira e conformidade regulatória/contratual da relação com parceiros — verificação de SLA contratado, aplicabilidade de normas Anatel e apuração de valores devidos. No ITXView, corresponde a perguntas sobre conformidade de SLA e obrigações regulatórias.",
  },

  // Ampliação sintética G1 (SCRUM-24): doc-024 em diante, ver corpusAmpliacaoG1.js
  ...DOCS_AMPLIACAO_G1,

].map((d) =>
  // acordos de interconexão foram exteriorizados como documentos reais em
  // public/docs/acordos/ (gerados a partir do texto/sla acima, .docx
  // convertido a .pdf via LibreOffice headless, ver scripts/gerar_acordos.py)
  // — requisito do handoff RAG/SLM: anexar o documento à citação, não só
  // o metadado. pdfUrl abre inline no navegador;
  // docUrl continua disponível para baixar o original editável.
  d.corpus === "acordo_interconexao"
    ? {
        ...d,
        docUrl: `${import.meta.env.BASE_URL}docs/acordos/${d.id}.docx`,
        pdfUrl: `${import.meta.env.BASE_URL}docs/acordos/${d.id}.pdf`,
      }
    : d
    
);

/* INGESTÃO — valida cada registro contra o esquema (SCRUM-23).
   Registro inválido é rejeitado com mensagem explícita e NÃO entra no
   corpus; os demais seguem normalmente. Sem data de referência: só a
   estrutura é validada aqui (a coerência status × datas é checada em
   npm run check:guardrails). */
const { aceitos, rejeitados } = ingerirCorpus(CORPUS_BRUTO);

rejeitados.forEach((r) => console.error(`[corpus] ${formatarRejeitado(r)}`));

export const MOCK_CORPUS = aceitos;
export const CORPUS_REJEITADOS = rejeitados;