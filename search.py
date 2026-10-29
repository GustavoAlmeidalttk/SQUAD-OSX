import os
import time

import numpy as np

from app.ai import client

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "bge-m3")
BATCH_SIZE = 32


def _embed(texts: list[str]) -> tuple[np.ndarray, dict]:
    vectors = []
    load_ns = 0

    for i in range(0, len(texts), BATCH_SIZE):
        batch = texts[i:i + BATCH_SIZE]
        response = client.embed(model=EMBEDDING_MODEL, input=batch)
        vectors.extend(response.embeddings)
        load_ns += getattr(response, "load_duration", None) or 0

    matrix = np.array(vectors, dtype=np.float32)

    # normaliza: assim similaridade de cosseno vira produto escalar
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    return matrix / np.maximum(norms, 1e-10), {"load_s": round(load_ns / 1e9, 3)}


def embed_documents(texts: list[str]) -> np.ndarray:
    return _embed(texts)[0]


def embed_query(text: str) -> np.ndarray:
    return _embed([text])[0][0]


def search_relevant_chunks(
    question: str,
    chunks: list[dict],
    chunk_embeddings: np.ndarray,
    top_k: int = 5,
    min_score: float = 0.35,
    timings: dict | None = None,
) -> list[dict]:
    """Retorna os top_k chunks mais similares, descartando os abaixo de min_score.
    Cada item: {"page": int, "text": str, "score": float}.

    Se `timings` for passado, ele é preenchido com:
      embed_query_s  tempo da chamada de embedding da pergunta
      embed_load_s   parte desse tempo gasta carregando o modelo de embeddings
      similarity_s   tempo do cálculo de similaridade (deve ser ~0)
    """
    t0 = time.perf_counter()
    matrix, stats = _embed([question])
    query = matrix[0]
    t1 = time.perf_counter()

    scores = chunk_embeddings @ query
    top_indices = np.argsort(scores)[::-1][:top_k]
    t2 = time.perf_counter()

    if timings is not None:
        timings["embed_query_s"] = round(t1 - t0, 3)
        timings["embed_load_s"] = stats["load_s"]
        timings["similarity_s"] = round(t2 - t1, 4)

    return [
        {**chunks[i], "score": float(scores[i])}
        for i in top_indices
        if scores[i] >= min_score
    ]