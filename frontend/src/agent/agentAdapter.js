const REQUEST_TIMEOUT_MS = 180_000;

/** Consulta o backend local (RAG documental + catálogo SQL) pelo proxy do Vite; o navegador nunca acessa Ollama ou PostgreSQL diretamente. */
export async function askAgent(pergunta, contexto = {}) {
  void contexto;
  if (!pergunta?.trim()) {
    return { resposta: "Digite uma pergunta para consultar os documentos.", intent: null, citacoes: [], dadosVivos: null };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: pergunta.trim() }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if ([502, 503, 504].includes(response.status)) {
        throw new Error("Não foi possível conectar à API local. Inicie o backend FastAPI na porta 8000.");
      }
      throw new Error(data.detail || "A API local não conseguiu responder à pergunta.");
    }

    const citacoes = (data.sources || []).map((source) => ({
      titulo: source.title,
      pagina: source.page,
      trecho: source.excerpt,
      pdfUrl: source.pdfUrl,
    }));

    const sqlResults = Array.isArray(data.sql_results) && data.sql_results.length > 0
      ? data.sql_results
      : null;

    return {
      resposta: data.answer || "O RAG local não retornou uma resposta.",
      intent: null,
      citacoes,
      dadosVivos: sqlResults,
    };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("A consulta ao RAG local excedeu 180 segundos. Tente novamente.");
    }
    if (error instanceof TypeError) {
      throw new Error("Não foi possível conectar à API local. Inicie o backend FastAPI na porta 8000.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
