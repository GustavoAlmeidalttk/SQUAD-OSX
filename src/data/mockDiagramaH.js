import { C } from "./tokens";
import { CENARIOS_H_TRAF } from "./tensorAdapter";

// Definição e exemplo de cada cenário H são conteúdo de referência do
// Tech Reference (seção 15) — não vêm do tensor, são o próprio modelo.
// O traf (Mbps/relativo) agora é agregado a partir das arestas reais do
// tensor (grafo_voz + grafo_peering), ver tensorAdapter.js.
export const CENARIOS_H = [
  {
    id: "interno",
    nome: "Tráfego Interno",
    cor: C.voz,
    def: "Origem e destino dentro da própria rede do ISP — não atravessa o POI. Não gera custo de interconexão nem depende de acordo com terceiros.",
    exemplo: "Chamada ou sessão de dados entre dois assinantes do mesmo ISP, ou entre dois POPs próprios.",
    traf: { entrante: Math.round(CENARIOS_H_TRAF.interno), sainte: Math.round(CENARIOS_H_TRAF.interno * 0.95) },
  },
  {
    id: "saida",
    nome: "Tráfego de Saída",
    cor: C.atencao,
    def: "Originado na rede do ISP, terminado em rede integrada/parceira — atravessa o POI saindo. Sujeito a acordo de interconexão e, em peering de dados, ao LCBR.",
    exemplo: "Assinante do ISP acessando um serviço hospedado fora da rede, ou ligando para número de outra operadora.",
    traf: { entrante: Math.round(CENARIOS_H_TRAF.saida * 0.1), sainte: Math.round(CENARIOS_H_TRAF.saida) },
  },
  {
    id: "entrada",
    nome: "Tráfego de Entrada",
    cor: C.normal,
    def: "Originado em rede integrada/parceira, terminado na rede do ISP — atravessa o POI entrando. Relevante para simetria de SLA e para a extensão de numeração E.164 ao SCM.",
    exemplo: "Ligação de assinante de outra operadora para um número do ISP; tráfego de downstream de um peer.",
    traf: { entrante: Math.round(CENARIOS_H_TRAF.entrada), sainte: Math.round(CENARIOS_H_TRAF.entrada * 0.1) },
  },
  {
    id: "transito",
    nome: "Tráfego de Trânsito / Transporte",
    cor: C.peering,
    def: "Não se origina nem termina na rede/PoP — o POI funciona como intermediário, transportando tráfego entre duas redes terceiras. Cenário de maior exposição de risco de custo não planejado, e o mais ligado ao corpus de acordos de interconexão da camada RAG/SLM.",
    exemplo: "Rede C não tem interconexão direta com a Rede Integrada e usa a rede do ISP (ou o POI compartilhado) como caminho de trânsito.",
    traf: { entrante: Math.round(CENARIOS_H_TRAF.transito), sainte: Math.round(CENARIOS_H_TRAF.transito * 0.9) },
  },
];

// Nós do diagrama de referência — âncoras ilustrativas do modelo (não
// mapeiam 1:1 a nenhum nó específico do tensor), mantidos estáticos.
export const NODOS_H = [
  { id: "pop-a", label: "POP-A", traf: { entrante: 320, sainte: 305 } },
  { id: "pop-b", label: "POP-B", traf: { entrante: 280, sainte: 270 } },
  { id: "as-isp", label: "AS ISP", traf: { entrante: 610, sainte: 590 } },
  { id: "poi", label: "POI", traf: { entrante: 1450, sainte: 1380 } },
  { id: "as-peer", label: "AS Peer", traf: { entrante: 410, sainte: 395 } },
  { id: "upstream", label: "Upstream", traf: { entrante: 890, sainte: 860 } },
  { id: "rede-c", label: "Rede C (terceira)", traf: { entrante: 95, sainte: 60 } },
];
