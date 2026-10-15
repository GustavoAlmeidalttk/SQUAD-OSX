/* ------------------------------------------------------------------ */
/* AMPLIAÇÃO SINTÉTICA DO CORPUS — G1 / SCRUM-24                        */
/*                                                                      */
/* Documentos fictícios que se somam aos 23 de mockCorpus.js (doc-001   */
/* a doc-023). São importados por mockCorpus.js, que aplica a eles o    */
/* mesmo .map() de docUrl/pdfUrl e a mesma validação de esquema         */
/* (corpusSchema.js, ver docs/esquema-corpus.md).                       */
/*                                                                      */
/* Todos os nomes de operadoras e parceiros (Zéfiro, Altamar, Vértice,  */
/* Cobalto Internacional, CDN Delta, ISP Regional B) e todos os         */
/* números de SLA são FICTÍCIOS. Não use nomes de empresas reais.       */
/*                                                                      */
/* Casos-limite de vigência embutidos de propósito (para testar o       */
/* filtro de vigência da busca, hoje e na G2):                          */
/*   revogada  — doc-040, doc-046, doc-049, doc-054                     */
/*   futura    — doc-042, doc-051, doc-055                              */
/*   vence em breve — doc-044 (fim em 2026-11-10)                       */
/*   sucessão de versões do mesmo parceiro:                             */
/*     Zéfiro PPI-05       doc-040 (revogado) → doc-041 (vigente)       */
/*     ISP Regional B      doc-046 (revogado) → doc-047 (vigente)       */
/*     Catálogo de trânsito  doc-049 (revogada) → doc-011 (vigente)     */                                                                      
/* Atenção: os acordos de interconexão daqui também existem em         */
/* scripts/gerar_acordos.py (que gera o .docx/.pdf de cada um). Se      */
/* editar um acordo, edite o outro.                                     */
/* ------------------------------------------------------------------ */

export const DOCS_AMPLIACAO_G1 = [
  /* ---------------- acordo_interconexao — voz (PPI) ---------------- */
  {
    id: "doc-040",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Interconexão de Voz — PPI-05 · Zéfiro (versão 2019, revogado)",
    vigencia: { inicio: "2019-03-01", fim: "2024-02-29", status: "revogada" },
    partner: "PPI-05 · Zéfiro",
    sla: { erlang_max_pct: 75, disponibilidade_pct: 98.5 },
    texto: "Acordo de interconexão de voz via PPI-05 com a Zéfiro, firmado em 2019 e encerrado em 29/02/2024, quando foi substituído integralmente pela versão 2024 do mesmo acordo. Limite operacional de 75% de ocupação Erlang e disponibilidade mínima de 98,5%, parâmetros mais brandos que os da versão vigente. Previa roteamento alternativo apenas mediante autorização prévia da Zéfiro, sem prazo máximo de resposta. Os parâmetros desta versão não se aplicam a nenhum período posterior a 29/02/2024 e não devem ser citados como o SLA atual da Zéfiro.",
  },
  {
    id: "doc-041",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Interconexão de Voz — PPI-05 · Zéfiro (versão 2024)",
    vigencia: { inicio: "2024-03-01", fim: null, status: "vigente" },
    partner: "PPI-05 · Zéfiro",
    sla: { erlang_max_pct: 85, disponibilidade_pct: 99.5, janela_medicao_horas: 1 },
    texto: "Acordo de interconexão de voz via PPI-05 com a Zéfiro, em vigor desde 01/03/2024, que substitui a versão de 2019. Limite operacional de 85% de ocupação Erlang, medido em janelas de 1 hora, e disponibilidade mínima de 99,5% mensal. Cláusula de roteamento alternativo: em caso de sobrecarga, a Zéfiro deve responder a pedidos de desvio em até 4h, e o ISP pode desviar até 20% do tráfego do PPI-05 para outro PPI sem aprovação prévia. Cláusula de revisão: os limites de Erlang são reavaliados a cada 12 meses com base no histórico de ocupação de hora cheia.",
  },
  {
    id: "doc-042",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Interconexão de Voz — PPI-06 · Altamar (a vigorar)",
    vigencia: { inicio: "2027-02-01", fim: null, status: "futura" },
    partner: "PPI-06 · Altamar",
    sla: { erlang_max_pct: 88, disponibilidade_pct: 99.5 },
    texto: "Acordo de interconexão de voz via PPI-06 com a Altamar, já assinado mas com vigência apenas a partir de 01/02/2027, após a homologação técnica do novo ponto de interconexão. Limite operacional de 88% de ocupação Erlang e disponibilidade mínima de 99,5%. Cláusula de ativação: a capacidade inicial é de 120 Erlangs por rota de DDD, ampliada em etapas trimestrais mediante teste de carga. Antes de 01/02/2027 não há obrigação contratual entre as partes via PPI-06, e o acordo não pode ser citado como vigente.",
  },

  /* ---------------- acordo_interconexao — trânsito IP --------------- */
  {
    id: "doc-043",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Trânsito IP — Upstream Vértice",
    vigencia: { inicio: "2025-02-01", fim: null, status: "vigente" },
    partner: "Upstream Vértice",
    sla: {
      disponibilidade_pct: 99.95,
      latencia_max_ms_nacional: 20,
      latencia_max_ms_internacional: 140,
      capacidade_contratada_gbps: 20,
      credito_max_pct: 30,
    },
    texto: "Contrato de trânsito IP full-route com a Vértice, capacidade contratada de 20 Gbps e disponibilidade mínima de 99,95%. O SLA de latência é definido por destino: máximo de 20ms para destinos nacionais e de 140ms para destinos internacionais, medidos a cada 5 minutos. Cobrança por percentil 95 de utilização em janela mensal. Cláusula de crédito: descumprimento de disponibilidade ou de latência gera crédito proporcional na fatura, limitado a 30% do valor mensal. Cláusula de contingência: em caso de falha de um dos dois enlaces, a Vértice mantém o tráfego no enlace restante sem cobrança de excedente por até 72h.",
  },
  {
    id: "doc-044",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Trânsito IP — Upstream Cobalto Internacional",
    vigencia: { inicio: "2025-11-11", fim: "2026-11-10", status: "vigente" },
    partner: "Upstream Cobalto Internacional",
    sla: { disponibilidade_pct: 99.9, latencia_max_ms_internacional: 120, capacidade_contratada_gbps: 10 },
    texto: "Contrato de trânsito IP com a Cobalto Internacional, voltado a destinos no exterior, capacidade contratada de 10 Gbps e latência máxima de 120ms para destinos internacionais. Vigência de 12 meses, de 11/11/2025 a 10/11/2026, sem renovação automática: a renovação exige manifestação formal do ISP até 30 dias antes do término. Disponibilidade mínima de 99,9%. Cláusula de encerramento: após 10/11/2026 o tráfego deixa de ter cobertura contratual com a Cobalto Internacional, devendo ser migrado para outro upstream ou renegociado.",
  },

  /* ---------------- acordo_interconexao — peering (BGP) ------------- */
  {
    id: "doc-045",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Peering — AS65000 × Peer CDN Delta",
    vigencia: { inicio: "2024-09-01", fim: null, status: "vigente" },
    partner: "Peer CDN Delta",
    sla: { disponibilidade_pct: 99.9, latencia_max_ms: 8, utilizacao_max_pct: 70 },
    texto: "Acordo de peering settlement-free com a CDN Delta, com interconexão em dois pontos de troca de tráfego para redundância. Disponibilidade mínima de 99,9% e latência-alvo de 8ms para tráfego de cache. Cláusula de utilização: quando a utilização de qualquer interface ultrapassar 70% por mais de 24h, as partes devem abrir um plano de ampliação em até 10 dias úteis. Cláusula de limite de prefixos: a CDN Delta pode anunciar até 500 prefixos IPv4 e 100 IPv6 pela sessão; anúncios acima do limite são descartados e notificados ao responsável técnico da outra parte.",
  },
  {
    id: "doc-046",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Peering — AS65000 × Peer ISP Regional B (versão 2021, revogado)",
    vigencia: { inicio: "2021-01-15", fim: "2026-06-30", status: "revogada" },
    partner: "Peer ISP Regional B",
    sla: { disponibilidade_pct: 98.5, latencia_max_ms: 30 },
    texto: "Acordo de peering regional com a ISP Regional B, firmado em 2021 e encerrado em 30/06/2026, quando foi substituído pela versão 2026. Disponibilidade mínima de 98,5% e latência-alvo de 30ms. Escopo limitado a prefixos da região Nordeste e sem cláusula de reciprocidade de anúncios mais específicos. Esta versão não vale para nenhum período posterior a 30/06/2026 e não deve ser citada como o acordo atual com a ISP Regional B.",
  },
  {
    id: "doc-047",
    corpus: "acordo_interconexao",
    titulo: "Acordo de Peering — AS65000 × Peer ISP Regional B (versão 2026)",
    vigencia: { inicio: "2026-07-01", fim: null, status: "vigente" },
    partner: "Peer ISP Regional B",
    sla: { disponibilidade_pct: 99.5, latencia_max_ms: 18 },
    texto: "Acordo de peering regional com a ISP Regional B, em vigor desde 01/07/2026, que substitui a versão de 2021. Disponibilidade mínima de 99,5% e latência-alvo de 18ms. Escopo ampliado para as regiões Nordeste e Sudeste, com proporcionalidade de tráfego dentro do ratio 3:1. Cláusula de reciprocidade: cada parte pode anunciar rotas mais específicas dentro do escopo geográfico do anexo técnico. Cláusula de revisão semestral dos parâmetros de latência com base nas medições do período.",
  },

  /* ---------------- oferta_comercial ---------------- */
  {
    id: "doc-048",
    corpus: "oferta_comercial",
    titulo: "Oferta de Trânsito IP com Bursting (Cobrança por Percentil 95)",
    vigencia: { inicio: "2025-09-01", fim: null, status: "vigente" },
    texto: "Oferta comercial de trânsito IP com banda base contratada e permissão de bursting até 50% acima da base, cobrada pelo percentil 95 de utilização em janela mensal, descartando os 5% de maiores picos. O excedente acima da base é faturado a 1,2 vez o preço unitário da faixa contratada. Indicada para tráfego com picos sazonais. Prazo mínimo de contrato de 12 meses e possibilidade de migrar para faixa fixa sem multa após o sexto mês.",
  },
  {
    id: "doc-049",
    corpus: "oferta_comercial",
    titulo: "Catálogo de Trânsito IP — Faixas de Banda (edição 2024, revogada)",
    vigencia: { inicio: "2024-01-01", fim: "2025-12-31", status: "revogada" },
    texto: "Edição anterior da tabela de oferta comercial de trânsito IP, com faixas de 1 Gbps, 5 Gbps e 10 Gbps e sem faixa de 20 Gbps. Prazo mínimo de contrato de 24 meses para todas as faixas e prazo de upgrade de até 30 dias úteis. Substituída em 01/01/2026 pelo catálogo vigente de faixas de banda; os prazos e as faixas desta edição não valem para novas contratações e não devem ser citados como oferta atual.",
  },
  {
    id: "doc-050",
    corpus: "oferta_comercial",
    titulo: "Oferta de Cache Local de CDN no Ponto de Presença",
    vigencia: { inicio: "2025-05-01", fim: null, status: "vigente" },
    texto: "Oferta para hospedagem de appliance de cache de CDN na rede do ISP, destinada a provedores de conteúdo que atendam critérios de volume. O provedor de conteúdo fornece o equipamento; o ISP fornece energia, rack e conectividade de 10 Gbps ou 100 Gbps, com cobrança fixa mensal por unidade de rack. A redução esperada de tráfego de trânsito pago é proporcional à taxa de acerto do cache e pode ser simulada pelo motor LCBR. Prazo de instalação de até 30 dias corridos após a entrega do equipamento.",
  },
  {
    id: "doc-051",
    corpus: "oferta_comercial",
    titulo: "Oferta de Porta 100 Gbps em IX — Lançamento (a vigorar)",
    vigencia: { inicio: "2027-02-15", fim: null, status: "futura" },
    texto: "Oferta de porta de 100 Gbps em ponto de troca de tráfego (IX) regional, anunciada para disponibilização a partir de 15/02/2027. Destinada a redes que já utilizam portas de 10 Gbps com utilização média acima de 70%. Inclui período de teste de 30 dias sem cobrança. Antes de 15/02/2027 a oferta não está disponível para contratação e não deve ser apresentada como existente.",
  },
  {
    id: "doc-052",
    corpus: "oferta_comercial",
    titulo: "Oferta de Monitoramento de SLA de Interconexão como Serviço",
    vigencia: { inicio: "2026-04-01", fim: null, status: "vigente" },
    texto: "Oferta de monitoramento contínuo dos indicadores de SLA dos acordos de interconexão, com medição de disponibilidade, latência e ocupação por parceiro e alertas quando um parâmetro se aproxima do limite contratado. Inclui relatório mensal de conformidade e memória de cálculo para eventual pedido de crédito ao parceiro. Contratação mensal, sem prazo mínimo, com ativação em até 5 dias úteis.",
  },

  /* ---------------- normatizacao_anatel ---------------- */
  {
    id: "doc-053",
    corpus: "normatizacao_anatel",
    titulo: "Regulamento de Remuneração pelo Uso de Redes de Interconexão",
    vigencia: { inicio: "2022-01-01", fim: null, status: "vigente" },
    texto: "Estabelece os critérios de remuneração entre prestadoras pelo uso de redes de interconexão, com valores de referência orientados a custos e revisão periódica pela agência. Veda a cobrança de valores superiores ao de referência sem justificativa documentada e determina que a remuneração seja simétrica entre as partes sempre que o tráfego trocado estiver dentro da proporção de 2:1. Prevê prazo de 30 dias para contestação de faturas de remuneração de rede.",
  },
  {
    id: "doc-054",
    corpus: "normatizacao_anatel",
    titulo: "Norma de Numeração E.164 para Serviço Telefônico Fixo (revogada)",
    vigencia: { inicio: "2012-06-01", fim: "2025-06-30", status: "revogada" },
    texto: "Norma anterior que definia o plano de numeração E.164 e as regras de alocação de códigos para o serviço telefônico fixo comutado. Revogada em 30/06/2025 e substituída por regulamentação mais recente, que consolidou a alocação de numeração e a portabilidade. Não deve ser citada como base normativa em respostas atuais.",
  },
  {
    id: "doc-055",
    corpus: "normatizacao_anatel",
    titulo: "Resolução sobre Compartilhamento de Infraestrutura e Pontos de Troca de Tráfego",
    vigencia: { inicio: "2027-06-01", fim: null, status: "futura" },
    texto: "Resolução publicada que estabelece regras de compartilhamento de infraestrutura passiva e de acesso a pontos de troca de tráfego (PTT) por prestadoras de pequeno porte, incluindo prazo máximo de 60 dias para atendimento de pedidos de conexão. Entra em vigor apenas em 01/06/2027; antes dessa data, o acesso a PTT continua regido pelas regras anteriores e esta resolução não cria obrigações exigíveis.",
  },
  {
    id: "doc-056",
    corpus: "normatizacao_anatel",
    titulo: "Regulamento de Notificação de Incidentes de Rede e Indisponibilidade",
    vigencia: { inicio: "2023-09-01", fim: null, status: "vigente" },
    texto: "Obriga a prestadora a notificar a agência e as prestadoras interconectadas sobre incidentes de rede com impacto relevante, em até 24 horas após o início da indisponibilidade, e a apresentar relatório de causa e ações corretivas em até 30 dias. Define como relevante a indisponibilidade que afete interconexões por mais de 60 minutos consecutivos. Prevê o registro dos incidentes por no mínimo 5 anos, para fins de fiscalização.",
  },

  /* ---------------- etom_tmf — detalhamento dos subprocessos S/PRM --- */
  {
    id: "doc-057",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Problem/Issue Management: Escalonamento de Incidentes com Parceiros",
    vigencia: { inicio: "2019-01-01", fim: null, status: "vigente" },
    texto: "Detalhamento do subprocesso Problem/Issue Management para incidentes que envolvem um parceiro de interconexão. Define três níveis de escalonamento: análise interna dos indicadores do ITXView, contato técnico com o parceiro quando a causa provável aponta para a rede dele, e acionamento contratual quando o SLA é descumprido. Cada nível registra horário, evidência (alerta, score de causa provável) e cláusula contratual aplicável, permitindo rastrear o incidente até o pedido de crédito.",
  },
  {
    id: "doc-058",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Settlements & Billing Management: Conciliação de Faturas e Créditos de SLA",
    vigencia: { inicio: "2019-01-01", fim: null, status: "vigente" },
    texto: "Detalhamento do subprocesso Settlements & Billing Management para a conciliação mensal das faturas de parceiros. Compara o volume e o valor faturados com os dados medidos pelo ITXView, identifica divergências de tráfego e verifica se há direito a crédito por descumprimento de SLA, conforme o acordo vigente. Contestações seguem o prazo previsto no acordo e na regulamentação de remuneração de rede, sempre com base na versão vigente do documento.",
  },
  {
    id: "doc-059",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Interface Management: Monitoramento de Sessões e PPIs",
    vigencia: { inicio: "2019-01-01", fim: null, status: "vigente" },
    texto: "Detalhamento do subprocesso Interface Management para o monitoramento operacional de sessões BGP e PPIs de voz. Descreve os estados observados (normal, atenção, crítico, exceção), a janela de avaliação de cada indicador e a consulta direta ao grafo multiplex para obter o estado atual de uma sessão. Perguntas sobre estado em tempo real são respondidas por tool-calling, e não por busca documental.",
  },
  {
    id: "doc-060",
    corpus: "etom_tmf",
    titulo: "eTOM S/PRM — Development & Management: Ciclo de Vida de Ofertas e Catálogo",
    vigencia: { inicio: "2019-01-01", fim: null, status: "vigente" },
    texto: "Detalhamento do subprocesso Development & Management para o ciclo de vida das ofertas comerciais: publicação de uma nova faixa ou modelo, período de vigência, substituição por uma edição mais recente e retirada do catálogo. Uma oferta substituída passa a revogada e não deve ser apresentada como disponível; uma oferta já publicada com início de vigência futuro deve ser descrita como a vigorar, com a data de início.",
  },
];
