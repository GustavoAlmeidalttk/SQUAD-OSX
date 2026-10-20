SEPARATORS = ["\n\n", "\n", ". ", " "]


def _find_cut(text: str, start: int, end: int) -> int:
    """Procura um ponto de corte natural (parágrafo, linha, frase, palavra)
    na segunda metade da janela, para não cortar palavras no meio."""
    if end >= len(text):
        return len(text)

    min_cut = start + (end - start) // 2

    for sep in SEPARATORS:
        pos = text.rfind(sep, min_cut, end)
        if pos != -1:
            return pos + len(sep)

    return end


def split_text_into_chunks(
    text: str,
    chunk_size: int = 1200,
    overlap: int = 200,
) -> list[str]:
    if overlap >= chunk_size:
        raise ValueError("overlap deve ser menor que chunk_size")

    text = text.strip()
    chunks = []
    start = 0

    while start < len(text):
        end = _find_cut(text, start, start + chunk_size)

        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)

        if end >= len(text):
            break

        # garante progresso mesmo com cortes curtos
        start = max(end - overlap, start + 1)

    return chunks


def split_pages_into_chunks(
    pages: list[tuple[int, str]],
    chunk_size: int = 1200,
    overlap: int = 200,
) -> list[dict]:
    """Recebe [(numero_da_pagina, texto)] e devolve [{"page": n, "text": ...}]."""
    result = []

    for page_number, page_text in pages:
        for chunk in split_text_into_chunks(page_text, chunk_size, overlap):
            result.append({"page": page_number, "text": chunk})

    return result