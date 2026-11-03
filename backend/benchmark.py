"""Mede onde o tempo do /ask é gasto: P50/P95, TTFT, tokens/s, frio x quente.

A API precisa estar rodando (versão com o campo "timings" no /ask).

Exemplos (a partir da raiz do projeto):
    python benchmark.py                          # 5 perguntas, 1 usuário
    python benchmark.py --only 1,3,5 --repeat 3  # repete para ver variação
    python benchmark.py --concurrency 2          # 2 usuários simultâneos
    python benchmark.py --aquecer                # descarta a 1ª chamada (modelo já carregado)

Gera: benchmark.csv (uma linha por chamada) e imprime o resumo.
"""
import argparse
import csv
import math
import time
from concurrent.futures import ThreadPoolExecutor

import httpx

from testar import TESTES

CAMPOS = [
    "ordem", "id", "fase", "wall_s", "total_s", "ttft_estimado_s", "retrieval_s",
    "embed_query_s", "embed_load_s", "llm_ttft_s", "llm_load_s",
    "llm_prompt_tokens", "llm_prompt_eval_s", "llm_output_tokens", "llm_eval_s",
    "llm_gen_tok_s", "llm_prompt_tok_s", "prompt_chars", "chunks_used", "erro",
]


def pct(valores, p):
    """Percentil por posto mais próximo (suficiente para amostras pequenas)."""
    v = sorted(x for x in valores if x is not None)
    if not v:
        return None
    k = max(0, min(len(v) - 1, math.ceil(p / 100 * len(v)) - 1))
    return v[k]


def fmt(x, nd=1):
    return "-" if x is None else f"{x:.{nd}f}"


def pedir(url, ordem, qid, pergunta, fase, timeout):
    t0 = time.perf_counter()
    linha = {"ordem": ordem, "id": qid, "fase": fase, "erro": ""}
    try:
        r = httpx.post(f"{url}/ask", json={"question": pergunta}, timeout=timeout)
        r.raise_for_status()
        d = r.json()
        linha.update(d.get("timings", {}))
        linha["chunks_used"] = d.get("chunks_used")
    except Exception as e:  # noqa: BLE001
        linha["erro"] = str(e)[:80]
    linha["wall_s"] = round(time.perf_counter() - t0, 3)
    return linha


def resumo(linhas):
    ok = [l for l in linhas if not l["erro"]]
    print(f"\n{len(ok)} chamadas ok, {len(linhas) - len(ok)} com erro\n")

    print(f"{'métrica':<28}{'P50':>9}{'P95':>9}{'mín':>9}{'máx':>9}")
    for nome, chave, nd in [
        ("tempo total (cliente) s", "wall_s", 1),
        ("TTFT estimado s", "ttft_estimado_s", 1),
        ("  recuperação (embed) s", "retrieval_s", 2),
        ("  LLM: espera 1º token s", "llm_ttft_s", 1),
        ("  LLM: carga do modelo s", "llm_load_s", 1),
        ("  LLM: leitura prompt s", "llm_prompt_eval_s", 1),
        ("  LLM: geração s", "llm_eval_s", 1),
        ("tokens de prompt", "llm_prompt_tokens", 0),
        ("tokens gerados", "llm_output_tokens", 0),
        ("geração tok/s", "llm_gen_tok_s", 2),
        ("leitura de prompt tok/s", "llm_prompt_tok_s", 2),
    ]:
        v = [l.get(chave) for l in ok]
        v = [x for x in v if x is not None]
        print(f"{nome:<28}{fmt(pct(v, 50), nd):>9}{fmt(pct(v, 95), nd):>9}"
              f"{fmt(min(v) if v else None, nd):>9}{fmt(max(v) if v else None, nd):>9}")

    # onde os segundos foram, em média, nas chamadas que usaram o LLM
    com_llm = [l for l in ok if l.get("llm_total_s") is not None]
    if com_llm:
        etapas = {
            "embedding da pergunta": lambda l: l.get("embed_query_s") or 0,
            "carga do modelo LLM": lambda l: l.get("llm_load_s") or 0,
            "leitura do prompt (prefill)": lambda l: l.get("llm_prompt_eval_s") or 0,
            "geração da resposta": lambda l: l.get("llm_eval_s") or 0,
        }
        medias = {n: sum(f(l) for l in com_llm) / len(com_llm) for n, f in etapas.items()}
        total = sum(l["total_s"] for l in com_llm) / len(com_llm)
        medias["outros / não medido"] = max(0.0, total - sum(medias.values()))
        print(f"\nOnde os segundos foram (média de {len(com_llm)} chamadas, total {total:.1f}s):")
        for n, s in sorted(medias.items(), key=lambda kv: -kv[1]):
            print(f"  {n:<30}{s:>8.1f}s  {100 * s / total:>5.0f}%")

    frio = [l["wall_s"] for l in ok if l["fase"] == "frio"]
    quente = [l["wall_s"] for l in ok if l["fase"] == "quente"]
    if frio and quente:
        print(f"\n1ª chamada (frio): {frio[0]:.1f}s | quentes: P50 {pct(quente, 50):.1f}s, "
              f"P95 {pct(quente, 95):.1f}s")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument("--only", default="1,2,4,6,13", help="ids das perguntas (testar.py)")
    ap.add_argument("--repeat", type=int, default=1)
    ap.add_argument("--concurrency", type=int, default=1)
    ap.add_argument("--aquecer", action="store_true",
                    help="faz uma chamada descartada antes, para não medir carga a frio")
    ap.add_argument("--timeout", type=float, default=900)
    args = ap.parse_args()

    ids = [int(x) for x in args.only.split(",") if x.strip()]
    perguntas = {t[0]: t[1] for t in TESTES}
    fila = [(i, perguntas[i]) for _ in range(args.repeat) for i in ids]

    httpx.get(f"{args.url}/", timeout=10).raise_for_status()

    if args.aquecer:
        print("aquecendo (chamada descartada)...", flush=True)
        pedir(args.url, 0, ids[0], perguntas[ids[0]], "descartada", args.timeout)

    print(f"{len(fila)} chamadas, concorrência {args.concurrency}\n", flush=True)
    primeira_fria = not args.aquecer
    linhas = []

    def tarefa(item):
        n, (qid, texto) = item
        fase = "frio" if (primeira_fria and n == 0) else "quente"
        return pedir(args.url, n + 1, qid, texto, fase, args.timeout)

    if args.concurrency <= 1:
        for item in enumerate(fila):
            l = tarefa(item)
            linhas.append(l)
            print(f"[{l['ordem']:02d}] q{l['id']:<2} {l['fase']:<6} wall={l['wall_s']:>6.1f}s "
                  f"ttft~={fmt(l.get('ttft_estimado_s'))}s load={fmt(l.get('llm_load_s'))}s "
                  f"prefill={fmt(l.get('llm_prompt_eval_s'))}s gen={fmt(l.get('llm_eval_s'))}s "
                  f"{l['erro']}", flush=True)
    else:
        with ThreadPoolExecutor(max_workers=args.concurrency) as ex:
            linhas = list(ex.map(tarefa, enumerate(fila)))
        for l in linhas:
            print(f"[{l['ordem']:02d}] q{l['id']:<2} wall={l['wall_s']:>6.1f}s {l['erro']}")

    with open("benchmark.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS, extrasaction="ignore")
        w.writeheader()
        w.writerows(linhas)

    resumo(linhas)
    print("\nArquivo: benchmark.csv")


if __name__ == "__main__":
    main()