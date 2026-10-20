import numpy as np
from google.genai import types

from app.ai import client, with_retry

EMBEDDING_MODEL = "gemini-embedding-001"
BATCH_SIZE = 100  # limite de itens por requisição de embedding


def _embed(texts: list[str], task_type: str) -> np.ndarray:
    vectors = []

    for i in range(0, len(texts), BATCH_SIZE):
        batch = texts[i:i + BATCH_SIZE]

        response = with_retry(
            lambda: client.models.embed_content(
                model=EMBEDDING_MODEL,
                contents=batch,
                config=types.EmbedContentConfig(task_type=task_type),
            )
        )
        vectors.extend(e.values for e in response.embeddings)

    matrix = np.array(vectors, dtype=np.float32)

    # normaliza: assim similaridade de cosseno vira produto escalar
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    return matrix / np.maximum(norms, 1e-10)


def embed_documents(texts: list[str]) -> np.ndarray:
    return _embed(texts, "RETRIEVAL_DOCUMENT")


def embed_query(text: str) -> np.ndarray:
    return _embed([text], "RETRIEVAL_QUERY")[0]


def search_relevant_chunks(
    question: str,
    chunks: list[dict],
    chunk_embeddings: np.ndarray,
    top_k: int = 4,
    min_score: float = 0.3,
) -> list[dict]:
    """Retorna os top_k chunks mais similares, descartando os abaixo de min_score.
    Cada item: {"page": int, "text": str, "score": float}."""
    query = embed_query(question)
    scores = chunk_embeddings @ query

    top_indices = np.argsort(scores)[::-1][:top_k]

    return [
        {**chunks[i], "score": float(scores[i])}
        for i in top_indices
        if scores[i] >= min_score
    ]