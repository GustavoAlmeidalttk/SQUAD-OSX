import pymupdf


def extract_pages_from_pdf(file_path: str) -> list[tuple[int, str]]:
    """Retorna uma lista de (numero_da_pagina, texto), ignorando páginas vazias."""
    pages = []

    with pymupdf.open(file_path) as document:
        for number, page in enumerate(document, start=1):
            text = page.get_text().strip()
            if text:
                pages.append((number, text))

    return pages