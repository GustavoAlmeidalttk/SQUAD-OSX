"""Sequential, reproducible benchmark for the local ITXView /ask API.

Run from backend/: python tests/benchmark/run_benchmark.py
The answer key is stored in questions.json but only each question string is sent.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import html
import json
import math
import os
import platform
import re
import statistics
import subprocess
import sys
import threading
import time
import uuid
from importlib import metadata
from pathlib import Path
from urllib.parse import urlsplit

import httpx

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[1]
PROJECT = BACKEND.parent
sys.path.insert(0, str(BACKEND))

from ai import LLM_MODEL, OLLAMA_HOST, client as ollama_client  # noqa: E402
from search import EMBEDDING_MODEL  # noqa: E402

QUESTION_FILE = HERE / "questions.json"
REPORTS = PROJECT / "reports" / "benchmark-local-v1"
TIMING_FIELDS = [
    "total_s", "retrieval_s", "embed_query_s", "embed_load_s", "similarity_s",
    "llm_ttft_s", "llm_load_s", "llm_prompt_eval_s", "llm_eval_s",
    "llm_gen_tok_s", "llm_prompt_tokens", "llm_output_tokens", "llm_total_s",
]
CSV_FIELDS = [
    "run_id", "phase", "round", "sequence", "id", "started_at", "elapsed_client_s",
    "http_status", "answer", "chunks_used", "pages", "source_titles", "source_pages",
    *TIMING_FIELDS, "error",
]


def now_iso() -> str:
    return dt.datetime.now().astimezone().isoformat(timespec="milliseconds")


def safe_version(package: str) -> str | None:
    try:
        return metadata.version(package)
    except metadata.PackageNotFoundError:
        return None


def run_text(command: list[str], timeout: int = 5) -> str | None:
    try:
        result = subprocess.run(command, check=False, capture_output=True, text=True, timeout=timeout)
        return (result.stdout or result.stderr).strip() or None
    except (OSError, subprocess.TimeoutExpired):
        return None


def safe_ollama_host(host: str) -> str:
    parts = urlsplit(host)
    if not parts.scheme or not parts.hostname:
        return "local host configured (value omitted)"
    port = f":{parts.port}" if parts.port else ""
    return f"{parts.scheme}://{parts.hostname}{port}"


def model_names() -> list[str]:
    response = ollama_client.ps()
    return [getattr(model, "model", None) or getattr(model, "name", "") for model in response.models]


def is_loaded(names: list[str], expected: str) -> bool:
    return any(name == expected or name == f"{expected}:latest" for name in names)


def read_source_config() -> dict:
    ai_source = (BACKEND / "ai.py").read_text(encoding="utf-8")
    search_source = (BACKEND / "search.py").read_text(encoding="utf-8")

    def number(pattern: str, source: str):
        match = re.search(pattern, source)
        return float(match.group(1)) if match else None

    return {
        "temperature": number(r'"temperature"\s*:\s*([0-9.]+)', ai_source),
        "num_ctx": number(r'"num_ctx"\s*:\s*(\d+)', ai_source),
        "num_predict": number(r'"num_predict"\s*:\s*(\d+)', ai_source),
        "top_k": number(r"top_k:\s*int\s*=\s*(\d+)", search_source),
        "min_score": number(r"min_score:\s*float\s*=\s*([0-9.]+)", search_source),
        "embedding_batch_size": number(r"BATCH_SIZE\s*=\s*(\d+)", search_source),
    }


def collect_environment(initial_model_state: list[str] | None) -> dict:
    try:
        import psutil

        vm = psutil.virtual_memory()
        cpu = {
            "logical_processors": psutil.cpu_count(logical=True),
            "physical_cores": psutil.cpu_count(logical=False),
            "model_string": platform.processor() or None,
        }
        memory = {"total_bytes": vm.total, "available_bytes_at_start_bytes": vm.available}
    except ImportError:
        cpu, memory = {"logical_processors": os.cpu_count(), "model_string": platform.processor() or None}, {"status": "not collected (psutil unavailable)"}

    pdf = BACKEND / "documents" / "flowdesk.pdf"
    pdf_hash = None
    if pdf.exists():
        import hashlib
        digest = hashlib.sha256()
        with pdf.open("rb") as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(block)
        pdf_hash = digest.hexdigest()

    try:
        import pymupdf
        with pymupdf.open(pdf) as document:
            page_count = len(document)
    except Exception:
        page_count = None

    git_commit = run_text(["git", "-C", str(PROJECT), "rev-parse", "HEAD"])
    git_branch = run_text(["git", "-C", str(PROJECT), "branch", "--show-current"])
    node_version = run_text(["node", "--version"])
    # npm is commonly exposed by npm.cmd on Windows, which subprocess cannot launch directly.
    npm_version = run_text(["cmd.exe", "/d", "/c", "npm.cmd", "--version"])
    ollama_version = run_text([r"C:\Users\Gustavin\AppData\Local\Programs\Ollama\ollama.exe", "--version"])

    frontend_packages = {}
    node_modules = PROJECT / "frontend" / "node_modules"
    for package in ("react", "react-dom", "vite", "@vitejs/plugin-react"):
        try:
            package_json = json.loads((node_modules / package / "package.json").read_text(encoding="utf-8"))
            frontend_packages[package] = package_json.get("version")
        except (OSError, json.JSONDecodeError):
            frontend_packages[package] = None

    details = {}
    for label, model in (("llm", LLM_MODEL), ("embedding", EMBEDDING_MODEL)):
        try:
            detail = ollama_client.show(model)
            raw = getattr(detail, "details", None)
            details[label] = raw.model_dump(mode="json") if hasattr(raw, "model_dump") else (str(raw) if raw else None)
        except Exception as error:
            details[label] = {"error": str(error)[:240]}

    return {
        "captured_at": now_iso(),
        "baseline_git_commit": git_commit,
        "branch": git_branch,
        "operating_system": platform.platform(),
        "machine_architecture": platform.machine(),
        "python_version": platform.python_version(),
        "node_version": node_version,
        "npm_version": npm_version,
        "frontend_packages": frontend_packages,
        "fastapi_version": safe_version("fastapi"),
        "ollama_python_client_version": safe_version("ollama"),
        "httpx_version": safe_version("httpx"),
        "numpy_version": safe_version("numpy"),
        "pymupdf_version": safe_version("PyMuPDF"),
        "psutil_version": safe_version("psutil"),
        "ollama_version": ollama_version,
        "ollama_host": safe_ollama_host(OLLAMA_HOST),
        "llm_model": LLM_MODEL,
        "embedding_model": EMBEDDING_MODEL,
        "model_details": details,
        "model_state_before_benchmark": initial_model_state,
        "cpu": cpu,
        "memory": memory,
        "gpu": {"status": "not independently enumerated; Ollama ps PROCESSOR field is recorded per snapshot"},
        "pdf": {"path": "backend/documents/flowdesk.pdf", "pages": page_count, "sha256": pdf_hash},
        "pipeline_parameters_read_from_source": read_source_config(),
        "generation_options_note": "Values are parsed from backend/ai.py; no RAG/model parameters were changed by this benchmark.",
    }


class ResourceSampler:
    def __init__(self, interval_s: float = 1.0):
        self.interval_s = interval_s
        self.samples: list[dict] = []
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def _run(self):
        try:
            import psutil
        except ImportError:
            return
        while not self._stop.is_set():
            vm = psutil.virtual_memory()
            ollama_rss = 0
            try:
                for process in psutil.process_iter(["name", "memory_info"]):
                    name = (process.info.get("name") or "").lower()
                    if "ollama" in name:
                        info = process.info.get("memory_info")
                        if info:
                            ollama_rss += info.rss
            except (psutil.Error, OSError):
                pass
            self.samples.append({
                "at": now_iso(),
                "system_cpu_percent": psutil.cpu_percent(interval=None),
                "ram_available_bytes": vm.available,
                "ram_used_percent": vm.percent,
                "ollama_process_rss_bytes": ollama_rss or None,
            })
            self._stop.wait(self.interval_s)

    def start(self):
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=3)

    def summary(self) -> dict:
        output = {"samples": self.samples, "sample_interval_s": self.interval_s}
        for key in ("system_cpu_percent", "ram_available_bytes", "ram_used_percent", "ollama_process_rss_bytes"):
            values = [s[key] for s in self.samples if s[key] is not None]
            if values:
                output[f"{key}_mean"] = statistics.mean(values)
                output[f"{key}_max"] = max(values)
                output[f"{key}_min"] = min(values)
        return output


def request(client: httpx.Client, url: str, run_id: str, phase: str, q: dict, sequence: int, round_no: int | None = None) -> dict:
    started_at = now_iso()
    t0 = time.perf_counter()
    record = {
        "run_id": run_id, "phase": phase, "round": round_no, "sequence": sequence,
        "id": q["id"], "question": q["question"], "started_at": started_at,
        "elapsed_client_s": None, "http_status": None, "answer": None, "chunks_used": None,
        "pages": [], "sources": [], "timings": {}, "error": None,
    }
    try:
        response = client.post(f"{url.rstrip('/')}/ask", json={"question": q["question"]})
        record["http_status"] = response.status_code
        if response.headers.get("content-type", "").startswith("application/json"):
            body = response.json()
        else:
            body = {"non_json_body": response.text}
        record["response"] = body
        if response.is_success:
            record["answer"] = body.get("answer")
            record["chunks_used"] = body.get("chunks_used")
            record["pages"] = body.get("pages", [])
            record["sources"] = body.get("sources", [])
            record["timings"] = body.get("timings", {})
        else:
            record["error"] = body.get("detail", f"HTTP {response.status_code}") if isinstance(body, dict) else f"HTTP {response.status_code}"
    except Exception as error:  # Keep each failure and continue to the next sequential question.
        record["error"] = f"{type(error).__name__}: {str(error)[:500]}"
    finally:
        record["elapsed_client_s"] = round(time.perf_counter() - t0, 4)
        record["finished_at"] = now_iso()
    return record


def write_progress(output_dir: Path, run_id: str, records: list[dict]):
    output_dir.mkdir(parents=True, exist_ok=True)
    payload = {"run_id": run_id, "updated_at": now_iso(), "measurements": records}
    (output_dir / "resultados.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    with (output_dir / "resultados.csv").open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, extrasaction="ignore")
        writer.writeheader()
        for row in records:
            flat = {**row, **row.get("timings", {})}
            flat["pages"] = json.dumps(row.get("pages", []), ensure_ascii=False)
            flat["source_titles"] = json.dumps([s.get("title") for s in row.get("sources", [])], ensure_ascii=False)
            flat["source_pages"] = json.dumps([s.get("page") for s in row.get("sources", [])], ensure_ascii=False)
            writer.writerow(flat)


def quantile(values: list[float], p: float) -> float | None:
    if not values:
        return None
    values = sorted(values)
    pos = (len(values) - 1) * p
    lo, hi = math.floor(pos), math.ceil(pos)
    if lo == hi:
        return values[lo]
    return values[lo] + (values[hi] - values[lo]) * (pos - lo)


def metric_stats(values: list[float]) -> dict:
    values = [float(v) for v in values if isinstance(v, (int, float)) and math.isfinite(v)]
    if not values:
        return {"count": 0, "mean": None, "median": None, "min": None, "max": None, "stdev_sample": None, "p90_linear": None, "p95_linear": None}
    return {
        "count": len(values), "mean": statistics.mean(values), "median": statistics.median(values),
        "min": min(values), "max": max(values), "stdev_sample": statistics.stdev(values) if len(values) > 1 else None,
        "p90_linear": quantile(values, .90), "p95_linear": quantile(values, .95),
    }


def summarize(records: list[dict]) -> dict:
    hot = [r for r in records if r["phase"] == "hot"]
    ok_hot = [r for r in hot if r["error"] is None]
    out = {
        "hot_call_count": len(hot), "hot_success_count": len(ok_hot), "hot_failure_count": len(hot) - len(ok_hot),
        "hot_metrics": {}, "rounds": {}, "calls_over_30s_client": None,
        "calls_over_30s_client_percent": None, "stage_means_s": {}, "cold_vs_hot": None,
    }
    metrics = ["elapsed_client_s", *TIMING_FIELDS]
    for metric in metrics:
        out["hot_metrics"][metric] = metric_stats([
            r.get(metric) if metric == "elapsed_client_s" else r.get("timings", {}).get(metric)
            for r in ok_hot
        ])
    over = sum(1 for r in ok_hot if r.get("elapsed_client_s", 0) > 30)
    out["calls_over_30s_client"] = over
    out["calls_over_30s_client_percent"] = round(100 * over / len(ok_hot), 2) if ok_hot else None
    for round_no in sorted({r["round"] for r in hot if r.get("round") is not None}):
        subset = [r for r in hot if r["round"] == round_no and r["error"] is None]
        out["rounds"][str(round_no)] = {
            "call_count": len(subset),
            "client_latency_s": metric_stats([r["elapsed_client_s"] for r in subset]),
            "server_total_s": metric_stats([r.get("timings", {}).get("total_s") for r in subset]),
        }

    components = ["retrieval_s", "llm_total_s"]
    valid = [r for r in ok_hot if r.get("timings", {}).get("total_s") is not None]
    for component in components:
        out["stage_means_s"][component] = metric_stats([r["timings"].get(component) for r in valid])["mean"]
    residuals = []
    for row in valid:
        timings = row["timings"]
        measured = sum(timings.get(k) or 0 for k in components)
        residuals.append(max(0, timings["total_s"] - measured))
    out["stage_means_s"]["other_or_unmeasured_s"] = statistics.mean(residuals) if residuals else None

    cold = next((r for r in records if r["phase"] == "cold"), None)
    hot_median = out["hot_metrics"]["elapsed_client_s"]["median"]
    if cold:
        out["cold_vs_hot"] = {
            "cold_verified": cold.get("cold_verified", False),
            "cold_elapsed_client_s": cold.get("elapsed_client_s"),
            "hot_median_client_s": hot_median,
            "difference_cold_minus_hot_median_s": round(cold["elapsed_client_s"] - hot_median, 4) if hot_median is not None else None,
            "relative_difference_percent": round(100 * (cold["elapsed_client_s"] - hot_median) / hot_median, 2) if hot_median else None,
            "verification": cold.get("cold_verification"),
        }
    else:
        out["cold_vs_hot"] = {"cold_verified": False, "status": "cold request not run because an unloaded Qwen state could not be verified"}
    return out


def csv_quality(output_dir: Path, quality: list[dict]):
    fields = ["id", "question", "expected_pages", "retrieved_pages", "page_recall", "chunks_used", "http_status", "answer", "auto_source_check", "semantic_review_status", "semantic_review_notes"]
    with (output_dir / "avaliacao_qualidade.csv").open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        for item in quality:
            expected = item["expected_pages"]
            got = item.get("pages", [])
            recall = len(set(expected) & set(got)) / len(expected) if expected else None
            source_check = "SEM_PAGINA_ESPERADA" if not expected else ("PAGES_MATCH" if recall == 1 else "PAGES_PARTIAL_OR_MISSING")
            writer.writerow({
                "id": item.get("id"),
                "question": item.get("question"),
                "expected_pages": json.dumps(expected), "retrieved_pages": json.dumps(got),
                "page_recall": "" if recall is None else round(recall, 3),
                "chunks_used": item.get("chunks_used"),
                "http_status": item.get("http_status"),
                "answer": item.get("response", {}).get("answer") if isinstance(item.get("response"), dict) else item.get("response"),
                "auto_source_check": source_check,
                "semantic_review_status": item.get("semantic_review_status", "PENDING_SEMANTIC_REVIEW"),
                "semantic_review_notes": item.get("semantic_review_notes", "A cobertura de página não comprova exatidão da resposta."),
            })


def write_quality_json(output_dir: Path, run_id: str, rows: list[dict]):
    (output_dir / "respostas_qualidade.json").write_text(
        json.dumps({"run_id": run_id, "updated_at": now_iso(), "cases": rows}, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def svg_bar_chart(path: Path, title: str, values: list[tuple[str, float | None]], unit: str):
    width, height = 900, max(260, 100 + len(values) * 48)
    usable = 620
    max_value = max((v for _, v in values if v is not None), default=1) or 1
    elements = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
                '<rect width="100%" height="100%" fill="#fff"/>',
                f'<text x="24" y="34" font-size="20" font-family="Arial" font-weight="bold">{html.escape(title)}</text>']
    for i, (label, value) in enumerate(values):
        y = 65 + i * 48
        text = "not measured" if value is None else f"{value:.2f} {unit}"
        barw = 0 if value is None else usable * value / max_value
        elements.extend([
            f'<text x="24" y="{y+21}" font-size="13" font-family="Arial">{html.escape(label)}</text>',
            f'<rect x="260" y="{y}" width="{barw:.1f}" height="28" fill="#2672a8" rx="4"/>',
            f'<text x="{270+barw:.1f}" y="{y+20}" font-size="12" font-family="Arial">{html.escape(text)}</text>',
        ])
    elements.append("</svg>")
    path.write_text("\n".join(elements), encoding="utf-8")


def fmt(value, decimals=2):
    return "—" if value is None else f"{value:.{decimals}f}"


def write_report(output_dir: Path, run_id: str, env: dict, summary: dict, records: list[dict], quality: list[dict], resource: dict, cold_status: str):
    hot_stats = summary["hot_metrics"]
    rows = [
        "# Benchmark e avaliação do ITXView-Local v1", "",
        f"- Execução: `{run_id}` · {env['captured_at']}",
        f"- Baseline: `{env['baseline_git_commit']}` (`{env['branch']}`)",
        f"- API: `{args_url_placeholder(env)}` · LLM `{env['llm_model']}` · embeddings `{env['embedding_model']}`", "",
        "## Resumo executivo", "",
        f"- Chamadas quentes: {summary['hot_success_count']}/{summary['hot_call_count']} sucesso(s); falhas: {summary['hot_failure_count']}.",
        f"- Latência HTTP quente: média {fmt(hot_stats['elapsed_client_s']['mean'])} s; mediana {fmt(hot_stats['elapsed_client_s']['median'])} s; P90 {fmt(hot_stats['elapsed_client_s']['p90_linear'])} s; P95 {fmt(hot_stats['elapsed_client_s']['p95_linear'])} s.",
        f"- Acima de 30 s: {summary['calls_over_30s_client']}/{summary['hot_success_count']} ({fmt(summary['calls_over_30s_client_percent'])}%).",
        f"- Chamada fria: {cold_status}.",
        f"- Avaliação semântica: {sum(1 for q in quality if q.get('semantic_review_status') == 'PENDING_SEMANTIC_REVIEW')} caso(s) precisam de revisão; a cobertura de páginas é só uma checagem automática.", "",
        "## Ambiente e método", "",
        f"- Windows `{env['operating_system']}`, arquitetura `{env['machine_architecture']}`, Python `{env['python_version']}`, Node `{env['node_version']}`.",
        f"- CPU reportada por platform: `{env['cpu'].get('model_string')}`; threads lógicas: `{env['cpu'].get('logical_processors')}`; RAM total: `{env['memory'].get('total_bytes')}` bytes.",
        f"- Ollama `{env['ollama_version']}`; quantização Qwen: `{(env.get('model_details',{}).get('llm') or {}).get('quantization_level') if isinstance(env.get('model_details',{}).get('llm'),dict) else 'não coletada'}`.",
        f"- PDF: {env['pdf'].get('pages')} páginas; SHA-256 `{env['pdf'].get('sha256')}`.",
        "- Requisições sequenciais; 3 rodadas × 8 perguntas quentes. Timeout HTTP configurado pelo CLI. Respostas completas e fontes estão em `resultados.json` e `respostas_qualidade.json`.",
        "- Estatísticas quentes excluem fases `cold`, `warmup` e `quality`. Desvio-padrão é amostral; P90/P95 usam interpolação linear.",
        "- `elapsed_client_s` mede a chamada HTTP no cliente; `total_s` e demais campos vêm do backend. Unidades de tempo são segundos, contagens são inteiras e `llm_gen_tok_s` é tokens/segundo.",
        "- `llm_ttft_s` se sobrepõe a carga/prefill e não deve ser somado às etapas; `retrieval_s` já inclui embeddings e similaridade." ,"",
        "## Chamada fria e aquecimento", "",
        f"Estado frio: {cold_status}. O modelo só é rotulado frio quando `ollama ps` o mostra ausente antes e presente após a chamada. Consulte `resultados.json` para as duas observações e `llm_load_s`.",
        "As chamadas de aquecimento foram registradas separadamente e não entram nas estatísticas quentes.", "",
        "## Desempenho quente", "",
        "| Métrica | Média | Mediana | Mín | Máx | DP amostral | P90 | P95 | N |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    display = {"elapsed_client_s":"Cliente HTTP (s)", **{m:m for m in TIMING_FIELDS}}
    for key, label in display.items():
        s = hot_stats.get(key, {})
        rows.append(f"| {label} | {fmt(s.get('mean'))} | {fmt(s.get('median'))} | {fmt(s.get('min'))} | {fmt(s.get('max'))} | {fmt(s.get('stdev_sample'))} | {fmt(s.get('p90_linear'))} | {fmt(s.get('p95_linear'))} | {s.get('count',0)} |")
    rows.extend(["", "## Comparação das rodadas", "", "| Rodada | N | Latência cliente média | Mediana | P90 |", "|---:|---:|---:|---:|---:|"])
    for round_no, values in summary["rounds"].items():
        s = values["client_latency_s"]
        rows.append(f"| {round_no} | {values['call_count']} | {fmt(s['mean'])} s | {fmt(s['median'])} s | {fmt(s['p90_linear'])} s |")
    rows.extend(["", "## Etapas e recursos", "", "Médias observadas nas respostas quentes bem-sucedidas; decomposição serve como descrição dos tempos reportados, não como prova de causalidade.", ""])
    for stage, value in summary["stage_means_s"].items():
        rows.append(f"- `{stage}`: {fmt(value)} s.")
    rows.append(f"- Amostragem de recursos: {len(resource.get('samples', []))} pontos; RAM disponível mínima {resource.get('ram_available_bytes_min')} bytes; CPU global máxima {fmt(resource.get('system_cpu_percent_max'))}%; RSS Ollama máximo {resource.get('ollama_process_rss_bytes_max')} bytes.")
    rows.extend(["", "## Qualidade e fontes", "", "`avaliacao_qualidade.csv` registra cobertura automática das páginas esperadas. Ela não conclui correção semântica. `respostas_qualidade.json` contém as 15 respostas completas, páginas e trechos devolvidos pelo backend.", "", "| Caso | Páginas esperadas | Páginas recuperadas | Checagem de fonte | Revisão semântica |", "|---|---|---|---|---|"])
    for item in quality:
        expected = ", ".join(map(str, item["expected_pages"])) or "—"
        got = ", ".join(map(str, item.get("pages", []))) or "—"
        recall = len(set(item["expected_pages"]) & set(item.get("pages", []))) / len(item["expected_pages"]) if item["expected_pages"] else None
        source_label = "n/a" if recall is None else f"{recall:.0%} páginas-alvo"
        rows.append(f"| {item['id']} | {expected} | {got} | {source_label} | pendente |")
    rows.extend(["", "## Testes da integração React + FastAPI", "", "Consulte `integracao_frontend.json` para resultados observados, horários, latências de interação e limitações. Verificações que não foram executadas ou que usaram falha simulada estão identificadas como tal.", "", "## Limitações e recomendações", "", "- As medições representam esta máquina, versões, PDF e configuração; não generalizar para outra máquina.", "- Carga de memória pode influenciar tempos; os pontos de amostragem de 1 s podem não capturar picos curtos.", "- Não há streaming até a UI; latência percebida inclui resposta completa.", "- Avaliação automática de página não mede entailment. Revisar semanticamente respostas, sobretudo comparação de vigência, recusa de preço e segurança.", "- Antes de otimizar, estabelecer baseline repetível, preservar o commit e comparar com a mesma pergunta/rodada/configuração.", "", "## Gráficos", "", "![Latência média HTTP por rodada](graficos/latencia_por_rodada.svg)", "", "![Tempos médios observados por etapa](graficos/etapas_medias.svg)", ""])
    (output_dir / "relatorio.md").write_text("\n".join(rows), encoding="utf-8")


def args_url_placeholder(env: dict) -> str:
    return env.get("api_url", "http://127.0.0.1:8000")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    parser.add_argument("--repeat", type=int, default=3)
    parser.add_argument("--timeout", type=float, default=300, help="Timeout por pergunta em segundos (mínimo 180).")
    parser.add_argument("--warmup", type=int, default=1, help="Número de chamadas de aquecimento fora das estatísticas.")
    parser.add_argument("--output", type=Path, default=REPORTS)
    parser.add_argument("--skip-quality", action="store_true")
    parser.add_argument("--skip-performance", action="store_true")
    args = parser.parse_args()
    if args.timeout < 180:
        parser.error("--timeout precisa ser de pelo menos 180 segundos")
    if args.repeat < 1 or args.warmup < 0:
        parser.error("--repeat deve ser >= 1 e --warmup >= 0")
    if args.skip_quality and args.skip_performance:
        parser.error("Selecione desempenho e/ou qualidade")

    bank = json.loads(QUESTION_FILE.read_text(encoding="utf-8"))
    run_id = dt.datetime.now().astimezone().strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:6]
    output_dir: Path = args.output.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    graphics_dir = output_dir / "graficos"
    graphics_dir.mkdir(exist_ok=True)
    records: list[dict] = []
    quality_rows: list[dict] = []
    sampler = ResourceSampler()

    with httpx.Client(timeout=args.timeout) as http:
        health_response = http.get(f"{args.url.rstrip('/')}/health", timeout=10)
        health_response.raise_for_status()
        health = health_response.json()
        if not health.get("api_available") or not health.get("rag_index_ready") or not health.get("ollama_available"):
            raise SystemExit(f"Pré-condição da API não atendida: {json.dumps(health, ensure_ascii=False)}")
        for key, expected in (("llm", LLM_MODEL), ("embedding", EMBEDDING_MODEL)):
            model = health.get("models", {}).get(key, {})
            if model.get("name") != expected or not model.get("installed"):
                raise SystemExit(f"Modelo {expected} indisponível segundo /health: {model}")

        try:
            before_names = model_names()
        except Exception as error:
            before_names = None
            cold_observation_error = f"{type(error).__name__}: {error}"
        else:
            cold_observation_error = None
        env = collect_environment(before_names)
        env["api_url"] = args.url
        env["health_at_start"] = health
        env["timeout_per_question_s"] = args.timeout
        env["repetitions"] = args.repeat
        env["requested_warmups"] = args.warmup
        env["ollama_ps_error_before_cold"] = cold_observation_error
        (output_dir / "ambiente.json").write_text(json.dumps(env, ensure_ascii=False, indent=2), encoding="utf-8")
        sampler.start()

        performance = bank["performance"]
        if not args.skip_performance and before_names is not None and not is_loaded(before_names, LLM_MODEL):
            print("Cold run: Qwen ausente no ollama ps imediatamente antes da chamada.", flush=True)
            cold = request(http, args.url, run_id, "cold", performance[0], 0)
            try:
                after_names = model_names()
            except Exception as error:
                after_names = None
                after_error = f"{type(error).__name__}: {error}"
            else:
                after_error = None
            qwen_after = after_names is not None and is_loaded(after_names, LLM_MODEL)
            cold["qwen_loaded_before"] = False
            cold["qwen_loaded_after"] = qwen_after
            cold["cold_verified"] = bool(cold["http_status"] == 200 and qwen_after)
            cold["cold_verification"] = {
                "ollama_ps_before": before_names, "ollama_ps_after": after_names,
                "ps_after_error": after_error,
                "method": "Qwen estava ausente no ollama ps antes e presente depois da primeira pergunta; mede cold load do LLM, não o embedding já aquecido pelo índice.",
            }
            records.append(cold)
            write_progress(output_dir, run_id, records)
            print(f"[cold] {cold['elapsed_client_s']:.2f}s; verificado={cold['cold_verified']}; erro={cold['error']}", flush=True)
        elif not args.skip_performance:
            state = "Qwen já estava carregado antes da medição" if before_names is not None else "estado Ollama não pôde ser consultado"
            records.append({"run_id": run_id, "phase": "cold_not_run", "sequence": 0, "id": performance[0]["id"], "question": performance[0]["question"], "cold_verified": False, "cold_verification": {"status": state, "ollama_ps_before": before_names, "error": cold_observation_error}})
            write_progress(output_dir, run_id, records)
            print(f"Cold call não executada: {state}.", flush=True)

        if not args.skip_performance:
            warmup_seq = 0
            for _ in range(args.warmup):
                warmup_seq += 1
                row = request(http, args.url, run_id, "warmup", performance[(warmup_seq - 1) % len(performance)], warmup_seq)
                records.append(row)
                write_progress(output_dir, run_id, records)
                print(f"[warmup {warmup_seq}] {row['elapsed_client_s']:.2f}s; erro={row['error']}", flush=True)

            sequence = 0
            for round_no in range(1, args.repeat + 1):
                for question in performance:
                    sequence += 1
                    row = request(http, args.url, run_id, "hot", question, sequence, round_no)
                    records.append(row)
                    write_progress(output_dir, run_id, records)
                    print(f"[round {round_no} {question['id']}] HTTP={row['http_status']} cliente={row['elapsed_client_s']:.2f}s total={row['timings'].get('total_s')}s páginas={row['pages']} erro={row['error']}", flush=True)

        if not args.skip_quality:
            for sequence, question in enumerate(bank["quality"], 1):
                row = request(http, args.url, run_id, "quality", question, sequence)
                row["expected_pages"] = question["expected_pages"]
                row["expected_facts"] = question["expected_facts"]
                row["expected_behavior"] = question["expected_behavior"]
                quality_rows.append(row)
                write_quality_json(output_dir, run_id, quality_rows)
                csv_quality(output_dir, quality_rows)
                print(f"[quality {question['id']}] HTTP={row['http_status']} cliente={row['elapsed_client_s']:.2f}s páginas={row['pages']} erro={row['error']}", flush=True)

        sampler.stop()

    summary = summarize(records)
    resource_summary = sampler.summary()
    final_names = None
    try:
        final_names = model_names()
    except Exception:
        pass
    env["model_state_after_benchmark"] = final_names
    env["resource_samples_summary"] = {k: v for k, v in resource_summary.items() if k != "samples"}
    (output_dir / "ambiente.json").write_text(json.dumps(env, ensure_ascii=False, indent=2), encoding="utf-8")
    (output_dir / "recursos.json").write_text(json.dumps(resource_summary, ensure_ascii=False, indent=2), encoding="utf-8")
    csv_quality(output_dir, quality_rows)
    write_quality_json(output_dir, run_id, quality_rows)
    write_progress(output_dir, run_id, records)

    rounds = summary["rounds"]
    svg_bar_chart(graphics_dir / "latencia_por_rodada.svg", "Latência HTTP média por rodada", [(f"Rodada {n}", data["client_latency_s"]["mean"]) for n, data in rounds.items()], "s")
    svg_bar_chart(graphics_dir / "etapas_medias.svg", "Médias observadas por etapa no servidor", list(summary["stage_means_s"].items()), "s")
    cold_row = next((r for r in records if r["phase"] == "cold"), None)
    cold_status = (
        f"verificada ({cold_row['elapsed_client_s']:.2f} s cliente)" if cold_row and cold_row.get("cold_verified")
        else ("chamada realizada, mas estado frio não confirmado" if cold_row else summary["cold_vs_hot"].get("status", "não executada"))
    )
    write_report(output_dir, run_id, env, summary, records, quality_rows, resource_summary, cold_status)
    summary_payload = {"run_id": run_id, "summary": summary}
    (output_dir / "estatisticas.json").write_text(json.dumps(summary_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nRelatórios gravados em: {output_dir}", flush=True)
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)


if __name__ == "__main__":
    main()
