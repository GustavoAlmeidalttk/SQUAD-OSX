import test from "node:test";
import assert from "node:assert/strict";
import { askAgent } from "../src/agent/agentAdapter.js";

function replaceGlobal(name, value) {
  const original = globalThis[name];
  globalThis[name] = value;
  return () => { globalThis[name] = original; };
}

test("valida entrada vazia e adapta resposta local com citações", async () => {
  let fetchCalls = 0;
  const restore = replaceGlobal("fetch", async (url, options) => {
    fetchCalls += 1;
    assert.equal(url, "/api/ask");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { question: "Qual é a disponibilidade?" });
    return {
      ok: true,
      json: async () => ({
        answer: "99,5% ao mês.",
        sources: [{ title: "Contrato Boreal", page: 6, excerpt: "SLA 99,5%", pdfUrl: "/documents/flowdesk.pdf#page=6" }],
      }),
    };
  });
  try {
    assert.deepEqual(await askAgent("   "), {
      resposta: "Digite uma pergunta para consultar os documentos.", intent: null, citacoes: [], dadosVivos: null,
    });
    assert.equal(fetchCalls, 0);
    assert.deepEqual(await askAgent("  Qual é a disponibilidade?  "), {
      resposta: "99,5% ao mês.", intent: null,
      citacoes: [{ titulo: "Contrato Boreal", pagina: 6, trecho: "SLA 99,5%", pdfUrl: "/documents/flowdesk.pdf#page=6" }],
      dadosVivos: null,
    });
    assert.equal(fetchCalls, 1);
  } finally {
    restore();
  }
});

test("adapta resultados SQL estruturados em dadosVivos", async () => {
  const sqlResults = [
    {
      tool: "consultar_volume_operadora",
      row_count: 2,
      truncated: false,
      rows: [
        { operadora: "Lab Aurora", volume_chamadas: 450 },
        { operadora: "Lab Cedro", volume_chamadas: 100 },
      ],
    },
  ];
  const restore = replaceGlobal("fetch", async () => ({
    ok: true,
    json: async () => ({
      answer: "Lab Aurora: 450; Lab Cedro: 100.",
      mode: "sql",
      sources: [],
      sql_results: sqlResults,
    }),
  }));
  try {
    assert.deepEqual(await askAgent("Volume por operadora entre 1 e 3 de janeiro de 2026?"), {
      resposta: "Lab Aurora: 450; Lab Cedro: 100.",
      intent: null,
      citacoes: [],
      dadosVivos: sqlResults,
    });
  } finally {
    restore();
  }
});

test("converte falha de conexão em orientação para iniciar a API", async () => {
  const restore = replaceGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
  try {
    await assert.rejects(askAgent("pergunta"), /Não foi possível conectar à API local/);
  } finally {
    restore();
  }
});

test("converte HTTP 502 do proxy local em orientação para iniciar o FastAPI", async () => {
  const restore = replaceGlobal("fetch", async () => ({
    ok: false,
    status: 502,
    json: async () => ({}),
  }));
  try {
    await assert.rejects(askAgent("pergunta"), /Inicie o backend FastAPI na porta 8000/);
  } finally {
    restore();
  }
});

test("converte AbortError em mensagem de timeout de 180 segundos", async () => {
  const restoreFetch = replaceGlobal("fetch", async (_url, options) => {
    assert.equal(options.signal.aborted, true);
    throw new DOMException("Abortado pelo teste", "AbortError");
  });
  const restoreTimeout = replaceGlobal("setTimeout", (callback, delay) => {
    assert.equal(delay, 180_000);
    callback(); // Simula localmente o disparo do timer, sem aguardar três minutos.
    return 1;
  });
  const restoreClearTimeout = replaceGlobal("clearTimeout", () => {});
  try {
    await assert.rejects(askAgent("pergunta lenta"), /excedeu 180 segundos/);
  } finally {
    restoreClearTimeout();
    restoreTimeout();
    restoreFetch();
  }
});
