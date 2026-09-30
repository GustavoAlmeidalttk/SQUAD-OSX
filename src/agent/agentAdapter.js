/* ------------------------------------------------------------------ */
/* ADAPTER DO AGENTE — única porta de entrada usada pela UI.           */
/* Hoje chama o mock local (askAgentMock). Quando existir um agente    */
/* real (SLM servido por uma API), trocar a chamada abaixo por         */
/* uma requisição HTTP ao agente real é uma mudança de uma linha —     */
/* a assinatura askAgent(pergunta, contexto) permanece a mesma.        */
/* ------------------------------------------------------------------ */

import { askAgent as askAgentMock } from "./mockAgent";

export async function askAgent(pergunta, contexto = {}) {
  return askAgentMock(pergunta, contexto);
}
