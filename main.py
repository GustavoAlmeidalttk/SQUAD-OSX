import json
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from app.ai import LLM_MODEL, NOT_FOUND, OLLAMA_ERRORS, ask_ai_timed, client
from app.chunks import split_pages_into_chunks
from app.pdf import extract_pages_from_pdf
from app.search import EMBEDDING_MODEL, embed_documents, search_relevant_chunks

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


@asynccontextmanager
async def lifespan(app: FastAPI):
    t0 = time.perf_counter()
    pages = extract_pages_from_pdf(PDF_PATH)
    t1 = time.perf_counter()
    chunks = split_pages_into_chunks(pages)
    t2 = time.perf_counter()

    if not chunks:
        raise RuntimeError(f"Nenhum texto extraído de {PDF_PATH}")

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
    print(f"[startup] {STATE['startup']}", flush=True)

    yield

    STATE.clear()


app = FastAPI(title="AI Document Agent", lifespan=lifespan)


class QuestionRequest(BaseModel):
    question: str


@app.get("/")
def root():
    return {"message": "AI Document Agent online"}


@app.get("/diagnostico")
def diagnostico():
    """Configuração efetiva + o que o Ollama tem carregado agora
    (tamanho em RAM e quanto está na GPU: size_vram = 0 significa 100% CPU)."""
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
    }


@app.get("/document")
def read_document():
    text = "\n\n".join(page_text for _, page_text in STATE["pages"])
    return {"text": text}


@app.get("/chunks")
def get_chunks():
    return {
        "total_chunks": len(STATE["chunks"]),
        "chunks": STATE["chunks"],
    }


@app.post("/ask")
def ask_question(request: QuestionRequest):
    question = request.question.strip()

    if not question:
        raise HTTPException(status_code=422, detail="A pergunta não pode ser vazia.")

    t_start = time.perf_counter()
    timings: dict = {}

    try:
        relevant = search_relevant_chunks(
            question=question,
            chunks=STATE["chunks"],
            chunk_embeddings=STATE["embeddings"],
            timings=timings,
        )
    except OLLAMA_ERRORS:
        raise HTTPException(
            status_code=503,
            detail="Serviço de embeddings indisponível. Verifique se o Ollama está rodando.",
        )

    timings["retrieval_s"] = round(time.perf_counter() - t_start, 3)

    # Nada relevante: responde direto, sem gastar chamada ao LLM
    if not relevant:
        timings["total_s"] = timings["retrieval_s"]
        response = {
            "question": question,
            "answer": NOT_FOUND,
            "chunks_used": 0,
            "pages": [],
            "timings": timings,
        }
        log_query({"ts": datetime.now(timezone.utc).isoformat(), **response})
        return response

    context = "\n\n".join(
        f"[Página {c['page']}]\n{c['text']}" for c in relevant
    )
    timings["prompt_chars"] = len(context)

    answer, llm = ask_ai_timed(context=context, question=question)
    timings.update(llm)

    # o que o usuário esperaria até ver a 1ª palavra se a interface usasse streaming
    if llm.get("llm_ttft_s") is not None:
        timings["ttft_estimado_s"] = round(timings["retrieval_s"] + llm["llm_ttft_s"], 3)
    timings["total_s"] = round(time.perf_counter() - t_start, 3)

    response = {
        "question": question,
        "answer": answer,
        "chunks_used": len(relevant),
        "pages": sorted({c["page"] for c in relevant}),
        "timings": timings,
    }
    log_query({"ts": datetime.now(timezone.utc).isoformat(), **response})
    return response