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
    overlap: int = 150,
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
    overlap: int = 150,
) -> list[dict]:
    """Recebe [(numero_da_pagina, texto)] e devolve [{"page": n, "text": ...}].

    Quando uma página gera mais de um chunk, os seguintes recebem a primeira
    linha da página (o título do documento) no início. Sem isso, o trecho
    perde a identidade ("de qual acordo é este 80%?") e piora a busca.
    """
    result = []

    for page_number, page_text in pages:
        lines = page_text.strip().splitlines()
        title = lines[0].strip() if lines else ""

        for i, chunk in enumerate(split_text_into_chunks(page_text, chunk_size, overlap)):
            text = chunk if i == 0 or not title else f"{title} (continuação)\n{chunk}"
            result.append({"page": page_number, "text": text})

    return result