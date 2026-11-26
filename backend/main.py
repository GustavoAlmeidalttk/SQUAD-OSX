import json
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from ai import (
    LLM_MODEL,
    NOT_FOUND,
    OLLAMA_ERRORS,
    LocalAIError,
    ask_ai_hybrid_timed,
    ask_ai_timed,
    client,
    plan_sql_tools,
)
from chunks import split_pages_into_chunks
from pdf import extract_pages_from_pdf
from search import EMBEDDING_MODEL, embed_documents, search_relevant_chunks
from sql_tools import (
    OLLAMA_SQL_TOOLS,
    SQLToolError,
    SQLUnavailableError,
    check_db_health,
    dispatch_sql_tool,
    format_sql_results_for_prompt,
    intent_needs_sql,
    is_sql_enabled,
    list_catalog_metadata,
    plan_sql_tools_fast,
)

PDF_PATH = os.getenv("PDF_PATH", "./documents/flowdesk.pdf")
LOG_PATH = os.getenv("LOG_PATH", "./logs/consultas.jsonl")

# Índice em memória: calculado uma única vez na inicialização
STATE: dict = {}


def log_query(entry: dict) -> None:
    """Uma linha JSON por pergunta, para analisar depois (P50/P95, etapas, tokens)."""
    try:
        os.makedirs(os.path.dirname(LOG_PATH) or ".", exist_ok=True)
        with open(LOG_PATH, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    except OSError:
        pass  # log nunca pode derrubar a API


def _build_sources(relevant: list[dict]) -> list[dict]:
    sources = []
    seen = set()
    for chunk in relevant:
        page = chunk["page"]
        # O título pode ocupar mais de uma linha no PDF; encerra no campo Parte.
        page_text = next((text for number, text in STATE.get("pages", []) if number == page), chunk["text"])
        title_lines = []
        for line in page_text.splitlines():
            if line.strip().startswith("Parte:"):
                break
            if line.strip():
                title_lines.append(line.strip())
        title = " ".join(title_lines) or chunk["text"].splitlines()[0].replace(" (continuação)", "").strip()
        key = (page, title)
        if key in seen:
            continue
        seen.add(key)
        sources.append({
            "title": title,
            "page": page,
            "pdfUrl": f"/documents/flowdesk.pdf#page={page}",
            "excerpt": chunk["text"],
        })
    return sources


@asynccontextmanager
async def lifespan(app: FastAPI):
    t0 = time.perf_counter()
    try:
        pages = extract_pages_from_pdf(PDF_PATH)
        t1 = time.perf_counter()
        chunks = split_pages_into_chunks(pages)
        t2 = time.perf_counter()

        if not chunks:
            raise ValueError("O PDF não contém texto extraível.")

        embeddings = embed_documents([c["text"] for c in chunks])
        t3 = time.perf_counter()

        STATE["pages"] = pages
        STATE["chunks"] = chunks
        STATE["embeddings"] = embeddings
        STATE["startup"] = {
            "pdf_s": round(t1 - t0, 3),
            "chunking_s": round(t2 - t1, 3),
            "embeddings_s": round(t3 - t2, 3),
            "chunks": len(chunks),
            "paginas": len(pages),
        }
        STATE["index_ready"] = True
        print(f"[startup] {STATE['startup']}", flush=True)
    except Exception:
        import traceback
        traceback.print_exc()
        STATE["index_ready"] = False
        STATE["index_error"] = "A base documental não foi carregada. Verifique o PDF e o modelo BGE-M3 no Ollama."
        print("[startup] Falha ao preparar o índice RAG local.", flush=True)

    yield

    STATE.clear()


app = FastAPI(title="AI Document & SQL Agent (ITXView)", lifespan=lifespan)


class QuestionRequest(BaseModel):
    question: str
    use_sql: bool = True


class SQLQueryRequest(BaseModel):
    tool: str
    arguments: dict[str, Any] = Field(default_factory=dict)


@app.get("/")
def root():
    return {"message": "AI Document & SQL Agent online"}


@app.get("/health")
def health():
    """Mostra separadamente se a API iniciou, o índice foi criado, o Ollama responde e o PostgreSQL está acessível."""
    try:
        installed = {
            (getattr(model, "model", None) or getattr(model, "name", ""))
            for model in client.list().models
        }
        ollama_available = True
    except OLLAMA_ERRORS:
        installed = set()
        ollama_available = False

    def has_model(expected: str) -> bool:
        return expected in installed or f"{expected}:latest" in installed

    return {
        "api_available": True,
        "ollama_available": ollama_available,
        "models": {
            "llm": {"name": LLM_MODEL, "installed": has_model(LLM_MODEL)},
            "embedding": {"name": EMBEDDING_MODEL, "installed": has_model(EMBEDDING_MODEL)},
        },
        "rag_index_ready": STATE.get("index_ready", False),
        "sql": check_db_health(),
    }


@app.get("/documents/flowdesk.pdf")
def get_source_pdf():
    if not os.path.isfile(PDF_PATH):
        raise HTTPException(status_code=404, detail="O PDF da base documental não foi encontrado.")
    return FileResponse(PDF_PATH, media_type="application/pdf", filename=os.path.basename(PDF_PATH))


@app.get("/diagnostico")
def diagnostico():
    """Configuração efetiva + o que o Ollama tem carregado agora + status do catálogo SQL."""
    try:
        running = [m.model_dump(mode="json") for m in client.ps().models]
    except OLLAMA_ERRORS as e:
        running = f"erro: {e}"

    return {
        "llm_model": LLM_MODEL,
        "embedding_model": EMBEDDING_MODEL,
        "pdf": PDF_PATH,
        "startup": STATE.get("startup"),
        "ollama_ps": running,
        "sql": check_db_health(),
        "sql_catalog": [item["name"] for item in list_catalog_metadata()],
    }


@app.get("/document")
def read_document():
    if not STATE.get("index_ready"):
        raise HTTPException(status_code=503, detail=STATE.get("index_error", "A base documental não está pronta."))
    text = "\n\n".join(page_text for _, page_text in STATE["pages"])
    return {"text": text}


@app.get("/chunks")
def get_chunks():
    if not STATE.get("index_ready"):
        raise HTTPException(status_code=503, detail=STATE.get("index_error", "A base documental não está pronta."))
    return {
        "total_chunks": len(STATE["chunks"]),
        "chunks": STATE["chunks"],
    }


@app.get("/sql/catalog")
def get_sql_catalog():
    """Lista as consultas fechadas disponíveis para integração SQL."""
    return {
        "enabled": is_sql_enabled(),
        "tools": list_catalog_metadata(),
    }


@app.post("/sql/query")
def run_sql_query(request: SQLQueryRequest):
    """Executa diretamente uma consulta do catálogo fechado somente leitura no PostgreSQL."""
    if not is_sql_enabled():
        raise HTTPException(status_code=503, detail="As consultas SQL estão desabilitadas em SQL_TOOLS_ENABLED.")
    try:
        return dispatch_sql_tool(request.tool, request.arguments)
    except SQLToolError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except SQLUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from None


@app.post("/ask")
def ask_question(request: QuestionRequest):
    question = request.question.strip()

    if not question:
        raise HTTPException(status_code=422, detail="A pergunta não pode ser vazia.")

    t_start = time.perf_counter()
    timings: dict[str, Any] = {}
    sql_results: list[dict[str, Any]] = []
    sql_errors: list[str] = []

    wants_sql = request.use_sql and is_sql_enabled() and intent_needs_sql(question)

    # 1. Recuperação documental RAG ANTES de chamar o Qwen (evita troca repetida bge-m3 <-> qwen na RAM)
    relevant: list[dict] = []
    if STATE.get("index_ready"):
        t_ret = time.perf_counter()
        try:
            relevant = search_relevant_chunks(
                question=question,
                chunks=STATE["chunks"],
                chunk_embeddings=STATE["embeddings"],
                timings=timings,
            )
        except OLLAMA_ERRORS:
            if not wants_sql:
                raise HTTPException(
                    status_code=503,
                    detail="Falha nos embeddings locais. Verifique se o Ollama está iniciado e se o modelo BGE-M3 foi instalado com `ollama pull bge-m3`.",
                ) from None
        except Exception:
            if not wants_sql:
                import traceback
                traceback.print_exc()
                raise HTTPException(status_code=500, detail="Ocorreu um erro inesperado durante a busca documental local.") from None
        timings["retrieval_s"] = round(time.perf_counter() - t_ret, 3)
    elif not wants_sql:
        raise HTTPException(status_code=503, detail=STATE.get("index_error", "A base documental não está pronta."))

    # 2. Caminho SQL (fast-path determinístico em ~0ms; fallback para Qwen tool calling só quando necessário)
    if wants_sql:
        planned_calls = plan_sql_tools_fast(question)
        if planned_calls:
            timings["sql_planner"] = "fast"
            timings["sql_plan_s"] = 0.0
            timings["sql_planned_calls"] = len(planned_calls)
        else:
            try:
                planned_calls, plan_metrics = plan_sql_tools(question, OLLAMA_SQL_TOOLS)
                timings["sql_planner"] = "llm"
                timings.update(plan_metrics)
            except LocalAIError as error:
                raise HTTPException(status_code=503, detail=str(error)) from None

        if planned_calls:
            t_sql = time.perf_counter()
            for call in planned_calls:
                try:
                    sql_results.append(dispatch_sql_tool(call["name"], call.get("arguments")))
                except (SQLToolError, SQLUnavailableError) as exc:
                    sql_errors.append(f"{call['name']}: {exc}")
            timings["sql_exec_s"] = round(time.perf_counter() - t_sql, 3)

    # 3. Se houve tentativa SQL com erro de banco e nenhum dado documental relevante, informa claramente
    if not sql_results and not relevant:
        if sql_errors:
            raise HTTPException(status_code=503, detail=sql_errors[0])
        if not STATE.get("index_ready"):
            raise HTTPException(status_code=503, detail=STATE.get("index_error", "A base documental não está pronta."))
        timings["total_s"] = round(time.perf_counter() - t_start, 3)
        response = {
            "question": question,
            "answer": NOT_FOUND,
            "mode": "rag",
            "chunks_used": 0,
            "pages": [],
            "sources": [],
            "sql_results": [],
            "timings": timings,
        }
        log_query({"ts": datetime.now(timezone.utc).isoformat(), **response})
        return response

    doc_context = "\n\n".join(
        f"[Página {c['page']}]\n{c['text']}" for c in relevant
    ) if relevant else ""
    sql_context = format_sql_results_for_prompt(sql_results) if sql_results else ""
    timings["prompt_chars"] = len(doc_context) + len(sql_context)

    try:
        if sql_results:
            answer, llm = ask_ai_hybrid_timed(
                question=question,
                doc_context=doc_context,
                sql_context=sql_context,
            )
            mode = "hybrid" if relevant else "sql"
        else:
            answer, llm = ask_ai_timed(context=doc_context, question=question)
            mode = "rag"
    except LocalAIError as error:
        raise HTTPException(status_code=503, detail=str(error)) from None
    except Exception:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="Ocorreu um erro inesperado ao gerar a resposta local.") from None

    timings.update(llm)

    if llm.get("llm_ttft_s") is not None:
        pre_llm_s = timings.get("retrieval_s", 0.0) + timings.get("sql_plan_s", 0.0) + timings.get("sql_exec_s", 0.0)
        timings["ttft_estimado_s"] = round(pre_llm_s + llm["llm_ttft_s"], 3)
    timings["total_s"] = round(time.perf_counter() - t_start, 3)

    response = {
        "question": question,
        "answer": answer,
        "mode": mode,
        "chunks_used": len(relevant),
        "pages": sorted({c["page"] for c in relevant}),
        "sources": _build_sources(relevant),
        "sql_results": sql_results,
        "timings": timings,
    }
    log_query({"ts": datetime.now(timezone.utc).isoformat(), **response})
    return response