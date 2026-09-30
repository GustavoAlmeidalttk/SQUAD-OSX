// tensorAdapter.js — transforma o tensor gerado pelo pipeline Python de
// análise (interno da Vísent, não incluído nesta cópia) nas mesmas formas
// que os componentes já consumiam a partir dos mock*.js. Nesta cópia, ASNs
// e prefixos IP do tensor usam faixas privadas/de documentação (RFC 6996 /
// RFC 5737) e não correspondem a redes reais.
//
// Para atualizar com dado novo: um engenheiro Vísent regenera
// tensor_itxview_isp.json e o substitui aqui — não edite à mão.
//
// Limitações conhecidas (o tensor não carrega tudo que o mock tinha):
// - grafo_peering não inclui session_id nas arestas (só ASN de origem/
//   destino), então não é possível linkar nó/aresta de peering a um
//   alerta específico (que é chaveado por session_id) — ALERTA_POR_NO
//   só cobre a camada de voz, onde o objeto do alerta é o próprio rota_id
//   e bate 1:1 com o id do nó no grafo.
// - alertas não têm campo de hora — geramos um valor determinístico a
//   partir do id só para o filtro de período continuar funcionando.
// - peso de aresta de voz é uma soma inflada por volume de chamadas (ver
//   pipeline, etapa 4), não um valor literal de Erlang — usamos como
//   grandeza relativa, não como unidade exata.

import tensor from "./tensor_itxview_isp.json";
import { C } from "./tokens";

const DIAS = tensor.metadata.dias || 30;

function hashHora(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h % 24;
}

function estadoUi(estadoMarkov) {
  return estadoMarkov === "Exceção-Saturado" ? "Exceção" : estadoMarkov || "Normal";
}

/* ------------------------------------------------------------------ */
/* GRAFO DE VOZ — Core (agregado) → PPI (agregado) → Rota             */
/* rota_id vem no formato "PPI-XX-ROTAYY"; o PPI é extraído do próprio */
/* id, sem precisar de campo extra do tensor.                          */
/* ------------------------------------------------------------------ */
function buildVozGraph() {
  const rotaNodes = tensor.grafo_voz.nos.filter((n) => n.tipo === "rota_voz");
  const arestas = tensor.grafo_voz.arestas;

  const porRota = new Map(); // rota_id -> { pesoTotal, dddPrincipal, pesoDdd, estadoMarkov, cenarioH }
  for (const rid of rotaNodes.map((n) => n.id)) {
    porRota.set(rid, { pesoTotal: 0, dddPrincipal: null, pesoDddMax: -1, estadoMarkov: "Normal", cenarioH: "saida" });
  }
  for (const a of arestas) {
    const rotaId = a.origem.startsWith("PPI-") ? a.origem : a.destino;
    const ddd = a.origem.startsWith("DDD-") ? a.origem : a.destino;
    const info = porRota.get(rotaId);
    if (!info) continue;
    info.pesoTotal += a.peso;
    if (a.peso > info.pesoDddMax) {
      info.pesoDddMax = a.peso;
      info.dddPrincipal = ddd.replace("DDD-", "");
      info.estadoMarkov = a.estado_markov;
      info.cenarioH = a.cenario_h;
    }
  }

  const pesoMaxRota = Math.max(1, ...[...porRota.values()].map((v) => v.pesoTotal));
  const escalaRota = (peso) => Math.round((peso / pesoMaxRota) * 45 + 5); // faixa legível ~5-50

  const ppiIds = [...new Set(rotaNodes.map((n) => n.id.split("-ROTA")[0]))].sort();

  const nodes = [
    { id: "CORE", label: "ISP Core Voz", type: "core", r: 22, traf: somaTrafRotas(porRota, escalaRota) },
    ...ppiIds.map((ppi) => ({
      id: ppi,
      label: ppi.replace("PPI-", "PPI-") + " · voz",
      type: "ppi",
      r: 15,
      traf: somaTrafPpi(porRota, ppi, escalaRota),
    })),
    ...rotaNodes.map((n) => {
      const info = porRota.get(n.id);
      const valor = escalaRota(info.pesoTotal);
      return {
        id: n.id,
        label: `${n.id} · DDD${info.dddPrincipal || "?"}`,
        type: "rota",
        r: 9,
        state: estadoUi(info.estadoMarkov),
        traf: { entrante: valor, sainte: Math.round(valor * 0.94) },
      };
    }),
  ];

  const links = [
    ...ppiIds.map((ppi) => {
      const t = somaTrafPpi(porRota, ppi, escalaRota);
      return { source: "CORE", target: ppi, state: piorEstadoPpi(porRota, ppi), traf: { entrada: t.entrante, saida: t.sainte } };
    }),
    ...rotaNodes.map((n) => {
      const info = porRota.get(n.id);
      const valor = escalaRota(info.pesoTotal);
      const ppi = n.id.split("-ROTA")[0];
      return { source: ppi, target: n.id, state: estadoUi(info.estadoMarkov), traf: { entrada: valor, saida: Math.round(valor * 0.94) } };
    }),
  ];

  const alertaPorNo = {};
  for (const rid of porRota.keys()) alertaPorNo[rid] = null; // preenchido em buildAlerts()

  return { nodes, links, alertaPorNoVoz: alertaPorNo };
}

function somaTrafRotas(porRota, escala) {
  let ent = 0;
  for (const info of porRota.values()) ent += escala(info.pesoTotal);
  return { entrante: ent, sainte: Math.round(ent * 0.95) };
}

function somaTrafPpi(porRota, ppi, escala) {
  let ent = 0;
  for (const [rid, info] of porRota) {
    if (rid.startsWith(ppi + "-ROTA")) ent += escala(info.pesoTotal);
  }
  return { entrante: ent, sainte: Math.round(ent * 0.95) };
}

const ORDEM_ESTADO = { "Exceção": 3, "Crítico": 2, "Atenção": 1, "Normal": 0 };
function piorEstadoPpi(porRota, ppi) {
  let pior = "Normal";
  for (const [rid, info] of porRota) {
    if (!rid.startsWith(ppi + "-ROTA")) continue;
    const e = estadoUi(info.estadoMarkov);
    if (ORDEM_ESTADO[e] > ORDEM_ESTADO[pior]) pior = e;
  }
  return pior;
}

/* ------------------------------------------------------------------ */
/* GRAFO DE PEERING — Core (AS local) → demais ASNs                    */
/* ------------------------------------------------------------------ */
function buildPeeringGraph() {
  const asnLocal = tensor.grafo_peering.nos.find((n) => n.tipo === "asn_local")?.id
    || tensor.grafo_peering.arestas.find((a) => a.cenario_h === "saida")?.origem
    || "AS65000";

  const arestasSaida = tensor.grafo_peering.arestas.filter((a) => a.cenario_h === "saida" && a.origem === asnLocal);
  const mbps = (bytesPeriodo) => (bytesPeriodo * 8) / (DIAS * 24 * 3600) / 1e6;

  const porAsn = new Map();
  for (const a of arestasSaida) {
    porAsn.set(a.destino, { mbpsSaida: mbps(a.peso), estadoMarkov: a.estado_markov, cenarioH: a.cenario_h });
  }
  // tráfego de entrada correspondente (aresta reversa remoto->local)
  for (const a of tensor.grafo_peering.arestas) {
    if (a.cenario_h === "entrada" && a.destino === asnLocal && porAsn.has(a.origem)) {
      porAsn.get(a.origem).mbpsEntrada = mbps(a.peso);
    }
  }

  const totalEnt = [...porAsn.values()].reduce((s, v) => s + (v.mbpsEntrada || 0), 0);
  const totalSai = [...porAsn.values()].reduce((s, v) => s + v.mbpsSaida, 0);

  const nodes = [
    { id: asnLocal, label: `${asnLocal} · ISP`, type: "core", r: 22, traf: { entrante: Math.round(totalEnt), sainte: Math.round(totalSai) } },
    ...[...porAsn.entries()].map(([asn, v]) => ({
      id: asn,
      label: asn,
      type: "peer",
      r: 14,
      state: estadoUi(v.estadoMarkov),
      traf: { entrante: Math.round(v.mbpsEntrada || 0), sainte: Math.round(v.mbpsSaida) },
    })),
  ];

  const links = [...porAsn.entries()].map(([asn, v]) => ({
    source: asnLocal,
    target: asn,
    state: estadoUi(v.estadoMarkov),
    traf: { entrada: Math.round(v.mbpsEntrada || 0), saida: Math.round(v.mbpsSaida) },
  }));

  return { nodes, links, asnLocal };
}

/* ------------------------------------------------------------------ */
/* ALERTAS — filtra causa_provavel "normal" (o tensor inclui a linha    */
/* mesmo quando o modelo previu "normal" para um dia que tinha outro    */
/* rótulo de treino — não é útil como item de alerta na UI).            */
/* ------------------------------------------------------------------ */
const LABEL_CAUSA = {
  mismatch_cn: "CN fora do padrão da rota (mismatch)",
  portabilidade_inconsistente: "Portabilidade inconsistente (CADUP)",
  sobrecarga_real: "Sobrecarga real de tráfego",
  bilhetagem_duplicada: "Bilhetagem duplicada",
  degradacao_progressiva: "Degradação progressiva de latência",
  route_leak: "Route leak / AS-path suspeito",
  saturacao_iminente: "Saturação de capacidade contratada",
};

function labelCausa(chave) {
  return LABEL_CAUSA[chave] || chave;
}

function extrairData(alerta) {
  const prefixo = alerta.camada === "voz" ? `ALERTA-VOZ-${alerta.objeto}-` : `ALERTA-PEERING-${alerta.objeto}-`;
  return alerta.id.startsWith(prefixo) ? alerta.id.slice(prefixo.length) : null;
}

function buildAlerts(vozGraph) {
  const brutos = tensor.alertas.filter((a) => a.causa_provavel !== "normal");

  const alertas = brutos.map((a) => {
    const causas = Object.entries(a.score_causa)
      .filter(([k, v]) => k !== "normal" && v > 0)
      .sort((x, y) => y[1] - x[1])
      .map(([k, v]) => [labelCausa(k), v]);

    const estado = estadoUi(a.estado_markov);
    const data = extrairData(a) || "2026-06-15";
    const operadora = a.camada === "voz" ? a.objeto.split("-ROTA")[0] : a.objeto;

    return {
      id: a.id,
      camada: a.camada,
      objeto: a.camada === "voz" ? `${a.objeto} (${operadora})` : `Sessão ${a.objeto}`,
      objetoId: a.objeto,
      estado,
      operadora,
      data,
      hora: hashHora(a.id),
      causas: causas.length ? causas : [["Causa não determinada", 0.5]],
      prob: estado === "Crítico" || estado === "Exceção" ? null : a.prob_transicao_critico,
      nota: a.camada === "voz"
        ? `Causa provável (Bayes): ${labelCausa(a.causa_provavel)}. Cenário H: ${a.cenario_h}.`
        : `Causa provável (Bayes): ${labelCausa(a.causa_provavel)}. Cenário H: ${a.cenario_h}.`,
    };
  });

  alertas.sort((x, y) => (ORDEM_ESTADO[y.estado] - ORDEM_ESTADO[x.estado]) || (y.prob || 0) - (x.prob || 0));

  const alertaPorNo = {};
  for (const a of alertas) {
    if (a.camada === "voz" && !alertaPorNo[a.objetoId]) alertaPorNo[a.objetoId] = a.id;
  }

  return { alertas, alertaPorNo };
}

/* ------------------------------------------------------------------ */
/* LCBR — estima economia mensal em R$ a partir do tráfego médio real   */
/* da sessão atual em series_temporais, quando disponível.              */
/* ------------------------------------------------------------------ */
function mbpsMedioSessao(sessionId) {
  const serie = tensor.series_temporais.trafego_por_sessao[sessionId];
  if (!serie?.length) return null;
  const ultimos = serie.slice(-24 * 3); // ~últimos 3 dias
  const mediaBytesHora = ultimos.reduce((s, r) => s + r.bytes_in + r.bytes_out, 0) / ultimos.length;
  return (mediaBytesHora * 8) / 3600 / 1e6;
}

function buildLcbrRecs() {
  return tensor.lcbr_recomendacoes.map((r) => {
    const mbps = mbpsMedioSessao(r.rota_atual);
    const economiaRs = mbps != null && r.custo_atual != null
      ? Math.round((r.custo_atual - r.custo_recomendado) * mbps)
      : null;
    const economiaPct = r.custo_atual > 0
      ? `${Math.round((1 - r.custo_recomendado / r.custo_atual) * 100)}%`
      : "Evita degradação";

    return {
      destino: `Prefixo ${r.destino}`,
      camada: "peering",
      atual: r.rota_atual,
      recomendada: r.rota_recomendada,
      custoAtual: r.custo_atual != null ? `R$ ${r.custo_atual.toFixed(2)}/Mbps` : "—",
      custoRec: `R$ ${r.custo_recomendado.toFixed(2)}/Mbps`,
      economia: economiaRs != null && economiaRs > 0 ? `−${economiaPct}` : economiaPct,
      economiaRs: economiaRs != null && economiaRs > 0 ? economiaRs : null,
      operadora: r.rota_atual,
      data: DIAS_ULTIMO,
      hora: hashHora(r.destino),
      motivo: r.motivo,
    };
  });
}

/* ------------------------------------------------------------------ */
/* DIAGRAMA H — traf real agregado por cenário, a partir das arestas   */
/* dos dois grafos (voz em escala relativa, peering em Mbps).          */
/* ------------------------------------------------------------------ */
function buildCenariosHTraf() {
  const porCenario = { interno: 0, saida: 0, entrada: 0, transito: 0 };
  const mbps = (bytes) => (bytes * 8) / (DIAS * 24 * 3600) / 1e6;

  for (const a of tensor.grafo_peering.arestas) {
    porCenario[a.cenario_h] = (porCenario[a.cenario_h] || 0) + mbps(a.peso);
  }
  const pesoMaxVoz = Math.max(1, ...tensor.grafo_voz.arestas.map((a) => a.peso));
  for (const a of tensor.grafo_voz.arestas) {
    porCenario[a.cenario_h] = (porCenario[a.cenario_h] || 0) + (a.peso / pesoMaxVoz) * 30;
  }

  return porCenario;
}

/* ------------------------------------------------------------------ */
/* EXPORTS                                                             */
/* ------------------------------------------------------------------ */
const vozGraph = buildVozGraph();
const peeringGraph = buildPeeringGraph();
const { alertas: ALERTS_COMPUTED, alertaPorNo: ALERTA_POR_NO_COMPUTED } = buildAlerts(vozGraph);
const DIAS_ULTIMO = "2026-06-30";

export const VOZ_NODES = vozGraph.nodes;
export const VOZ_LINKS = vozGraph.links;
export const PEER_NODES = peeringGraph.nodes;
export const PEER_LINKS = peeringGraph.links;
export const ASN_LOCAL = peeringGraph.asnLocal;

export const ALERTS = ALERTS_COMPUTED;
export const ALERTA_POR_NO = ALERTA_POR_NO_COMPUTED;

export const LCBR_RECS = buildLcbrRecs();

export const CENARIOS_H_TRAF = buildCenariosHTraf();

// Série diária por cenário H (voz em Erlang relativo, peering em Mbps) —
// pass-through direto do tensor, já no formato pronto para o gráfico.
export const SERIE_CENARIO_H_DIARIA = tensor.series_temporais.cenario_h_diario;

export const OPERADORAS = [...new Set(ALERTS.map((a) => a.operadora))].sort();

const diasDisponiveis = [...new Set(ALERTS.map((a) => a.data))].sort();
export const DATA_MIN = diasDisponiveis[0] || "2026-06-01";
export const DATA_MAX = diasDisponiveis[diasDisponiveis.length - 1] || DIAS_ULTIMO;

export const META = {
  nPpis: tensor.metadata.n_ppis,
  nRotas: vozGraph.nodes.filter((n) => n.type === "rota").length,
  nSessoesBgp: tensor.metadata.n_sessoes_bgp,
  geradoEm: tensor.metadata.gerado_em,
};
