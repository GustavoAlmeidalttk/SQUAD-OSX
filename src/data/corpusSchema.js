/* ------------------------------------------------------------------ */
/* ESQUEMA DO CORPUS + VALIDAÇÃO DE REGISTRO (SCRUM-23)                */
/*                                                                      */
/* Fonte única da verdade do formato dos documentos do corpus.          */
/* Documentação para humanos: docs/esquema-corpus.md                    */
/*                                                                      */
/* Sem dependências e sem import.meta: roda tanto no Vite quanto em     */
/* Node puro (testes e CLI).                                            */
/* ------------------------------------------------------------------ */

export const CORPORA = [
  "acordo_interconexao",
  "oferta_comercial",
  "normatizacao_anatel",
  "etom_tmf",
];

export const STATUS_VIGENCIA = ["vigente", "revogada", "futura"];

export const CAMPOS_PERMITIDOS = [
  "id",
  "corpus",
  "titulo",
  "vigencia",
  "partner",
  "sla",
  "texto",
  "docUrl",
  "pdfUrl",
];

const RE_ID = /^doc-\d{3,}$/;
const RE_CHAVE_SLA = /^[a-z][a-z0-9_]*$/;

const naoVazia = (v) => typeof v === "string" && v.trim().length > 0;
const objetoSimples = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** true se `valor` é uma data real no formato AAAA-MM-DD (rejeita 2023-02-30). */
export function dataIsoValida(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [a, m, d] = valor.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Status que a vigência teria na data `hoje` (AAAA-MM-DD).
 * `fim` é inclusivo: no próprio dia do fim o documento ainda é vigente.
 */
export function statusDerivado(vigencia, hoje) {
  if (vigencia.inicio > hoje) return "futura";
  if (vigencia.fim !== null && vigencia.fim < hoje) return "revogada";
  return "vigente";
}

/**
 * Valida UM registro do corpus.
 *
 * @param {unknown} registro
 * @param {{ hoje?: string }} [opcoes]  `hoje` (AAAA-MM-DD) liga a checagem de
 *   coerência entre `vigencia.status` e as datas. Sem `hoje`, só a estrutura
 *   é validada (o app não deve rejeitar documentos só porque o tempo passou).
 * @returns {{ erros: {campo: string, mensagem: string}[], avisos: {campo: string, mensagem: string}[] }}
 *   `erros` => registro deve ser rejeitado. `avisos` => aceito, mas suspeito.
 */
export function validarRegistro(registro, { hoje } = {}) {
  if (hoje !== undefined && !dataIsoValida(hoje)) {
    throw new Error(`validarRegistro: data de referência inválida "${hoje}" (use AAAA-MM-DD)`);
  }

  const erros = [];
  const avisos = [];
  const erro = (campo, mensagem) => erros.push({ campo, mensagem });

  if (!objetoSimples(registro)) {
    erro("(registro)", "o registro deve ser um objeto");
    return { erros, avisos };
  }

  // --- identificação e conteúdo ---------------------------------------
  if (!naoVazia(registro.id)) {
    erro("id", "obrigatório (texto não vazio)");
  } else if (!RE_ID.test(registro.id)) {
    erro("id", `formato inválido "${registro.id}" (esperado doc-NNN, ex.: doc-024)`);
  }

  const corpusValido = CORPORA.includes(registro.corpus);
  if (!corpusValido) {
    erro(
      "corpus",
      `valor inválido ${JSON.stringify(registro.corpus)} (permitidos: ${CORPORA.join(", ")})`
    );
  }
  const ehAcordo = registro.corpus === "acordo_interconexao";

  if (!naoVazia(registro.titulo)) erro("titulo", "obrigatório (texto não vazio)");
  if (!naoVazia(registro.texto)) erro("texto", "obrigatório (texto não vazio)");

  // --- vigência -------------------------------------------------------
  const v = registro.vigencia;
  if (!objetoSimples(v)) {
    erro("vigencia", "obrigatória (objeto { inicio, fim, status })");
  } else {
    let datasOk = true;

    if (!dataIsoValida(v.inicio)) {
      erro(
        "vigencia.inicio",
        `data inválida ${JSON.stringify(v.inicio)} (esperado AAAA-MM-DD, data real)`
      );
      datasOk = false;
    }

    if (v.fim === undefined) {
      erro("vigencia.fim", "obrigatório — use null para vigência sem data final");
      datasOk = false;
    } else if (v.fim !== null && !dataIsoValida(v.fim)) {
      erro(
        "vigencia.fim",
        `data inválida ${JSON.stringify(v.fim)} (esperado AAAA-MM-DD, data real, ou null)`
      );
      datasOk = false;
    }

    if (datasOk && v.fim !== null && v.fim < v.inicio) {
      erro("vigencia.fim", `${v.fim} é anterior a vigencia.inicio (${v.inicio})`);
      datasOk = false;
    }

    const statusValido = STATUS_VIGENCIA.includes(v.status);
    let statusOk = statusValido;
    if (!statusValido) {
      erro(
        "vigencia.status",
        `valor inválido ${JSON.stringify(v.status)} (permitidos: ${STATUS_VIGENCIA.join(", ")})`
      );
    } else if (v.status === "revogada" && v.fim === null) {
      erro("vigencia.status", 'status "revogada" exige vigencia.fim preenchido');
      statusOk = false;
    }

    if (hoje !== undefined && datasOk && statusOk) {
      const esperado = statusDerivado(v, hoje);
      if (esperado !== v.status) {
        erro(
          "vigencia.status",
          `status "${v.status}" incoerente com as datas: em ${hoje} o documento seria "${esperado}" (inicio ${v.inicio}, fim ${v.fim ?? "indefinido"})`
        );
      }
    }
  }

  // --- partner (acordos) ----------------------------------------------
  if (registro.partner === undefined) {
    if (ehAcordo) erro("partner", "obrigatório em acordo_interconexao");
  } else if (!naoVazia(registro.partner)) {
    erro("partner", "se informado, deve ser texto não vazio");
  }

  // --- sla (somente acordos) ------------------------------------------
  if (registro.sla === undefined) {
    if (ehAcordo) {
      erro("sla", "obrigatório em acordo_interconexao (objeto com parâmetros numéricos)");
    }
  } else if (corpusValido && !ehAcordo) {
    erro("sla", `não é permitido em ${registro.corpus}; apenas acordo_interconexao tem SLA`);
  } else if (!objetoSimples(registro.sla) || Object.keys(registro.sla).length === 0) {
    erro("sla", "deve ser um objeto com ao menos um parâmetro (ex.: { disponibilidade_pct: 99.5 })");
  } else {
    for (const [chave, valor] of Object.entries(registro.sla)) {
      const campo = `sla.${chave}`;
      if (!RE_CHAVE_SLA.test(chave)) {
        erro(campo, "nome de parâmetro inválido (use snake_case minúsculo, ex.: latencia_max_ms)");
      }
      if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0) {
        erro(campo, `valor deve ser um número finito ≥ 0 (recebido ${JSON.stringify(valor)})`);
      } else if (chave.endsWith("_pct") && valor > 100) {
        erro(campo, `percentual acima de 100 (recebido ${valor})`);
      }
    }
  }

  // --- links dos documentos-fonte (acordos) ---------------------------
  for (const campo of ["pdfUrl", "docUrl"]) {
    const valor = registro[campo];
    if (valor === undefined) {
      if (ehAcordo) erro(campo, "obrigatório em acordo_interconexao (documento citável)");
    } else if (!naoVazia(valor)) {
      erro(campo, "se informado, deve ser texto não vazio");
    }
  }

  // --- campos fora do esquema (aviso, não erro) ------------------------
  for (const chave of Object.keys(registro)) {
    if (!CAMPOS_PERMITIDOS.includes(chave)) {
      avisos.push({
        campo: chave,
        mensagem: "campo não previsto no esquema (o Assistente o ignora) — erro de digitação?",
      });
    }
  }

  return { erros, avisos };
}
