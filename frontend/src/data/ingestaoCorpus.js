/* ------------------------------------------------------------------ */
/* INGESTÃO DO CORPUS (SCRUM-23)                                       */
/*                                                                      */
/* Valida um lote de registros contra o esquema (corpusSchema.js) e     */
/* separa o que entra no corpus do que é rejeitado — cada rejeição vem  */
/* com o campo e uma mensagem explícita. Um registro inválido NÃO       */
/* derruba o lote.                                                      */
/*                                                                      */
/* Sem import.meta: roda no Vite e em Node puro (testes e CLI).         */
/* ------------------------------------------------------------------ */

import { validarRegistro } from "./corpusSchema.js";

/**
 * @param {unknown[]} registros
 * @param {{ hoje?: string, estrito?: boolean }} [opcoes]
 *   hoje    — AAAA-MM-DD; liga a checagem de coerência status × datas.
 *   estrito — se true, lança Error com o relatório caso haja rejeitados.
 * @returns {{
 *   aceitos: object[],
 *   rejeitados: { posicao: number, id: string|null, erros: {campo: string, mensagem: string}[], registro: unknown }[],
 *   avisos: { posicao: number, id: string|null, campo: string, mensagem: string }[],
 *   resumo: { total: number, aceitos: number, rejeitados: number }
 * }}
 */
export function ingerirCorpus(registros, { hoje, estrito = false } = {}) {
  if (!Array.isArray(registros)) {
    throw new TypeError("ingerirCorpus: esperado um array de registros");
  }

  const aceitos = [];
  const rejeitados = [];
  const avisos = [];
  const idsAceitos = new Map(); // id -> posição (1-based) do registro aceito

  registros.forEach((registro, i) => {
    const posicao = i + 1;
    const { erros, avisos: avisosRegistro } = validarRegistro(registro, { hoje });
    const id = registro && typeof registro.id === "string" ? registro.id : null;

    if (id !== null && idsAceitos.has(id)) {
      erros.push({
        campo: "id",
        mensagem: `id duplicado: "${id}" já foi usado pelo registro na posição ${idsAceitos.get(id)}`,
      });
    }

    if (erros.length) {
      rejeitados.push({ posicao, id, erros, registro });
      return;
    }

    idsAceitos.set(id, posicao);
    aceitos.push(registro);
    avisosRegistro.forEach((a) => avisos.push({ posicao, id, ...a }));
  });

  const resultado = {
    aceitos,
    rejeitados,
    avisos,
    resumo: { total: registros.length, aceitos: aceitos.length, rejeitados: rejeitados.length },
  };

  if (estrito && rejeitados.length) {
    throw new Error(formatarRelatorio(resultado));
  }
  return resultado;
}

/** Texto legível de UM registro rejeitado. */
export function formatarRejeitado(rejeitado) {
  const quem = rejeitado.id
    ? `${rejeitado.id} (posição ${rejeitado.posicao})`
    : `na posição ${rejeitado.posicao}`;
  const linhas = rejeitado.erros.map((e) => `  - ${e.campo}: ${e.mensagem}`);
  return `Registro ${quem} rejeitado:\n${linhas.join("\n")}`;
}

/** Relatório completo do lote: rejeitados, avisos e resumo. */
export function formatarRelatorio({ rejeitados, avisos, resumo }) {
  const partes = [];
  rejeitados.forEach((r) => partes.push(formatarRejeitado(r)));
  avisos.forEach((a) => {
    const quem = a.id ? `${a.id} (posição ${a.posicao})` : `posição ${a.posicao}`;
    partes.push(`Aviso — registro ${quem}: ${a.campo}: ${a.mensagem}`);
  });
  partes.push(
    `Resumo: ${resumo.total} registro(s) lido(s), ${resumo.aceitos} aceito(s), ${resumo.rejeitados} rejeitado(s).`
  );
  return partes.join("\n\n");
}
