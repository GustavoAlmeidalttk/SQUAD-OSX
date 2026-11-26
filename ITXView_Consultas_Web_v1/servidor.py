"""Painel local para o banco sintético ITXView PostgreSQL v1."""
import argparse
from datetime import date
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import parse_qs, urlsplit

PASTA = Path(__file__).resolve().parent
CONTAINER = os.getenv("ITXVIEW_CONTAINER", "itxview-pg-lab-v1-postgres-1")
OBJETOS = {
    "operadora": "id_operadora",
    "vw_itxview_routes": "central, rota_id",
    "vw_itxview_route_group": "id",
    "matriz_itx_stfc_dia": "data, rota, bilhetador",
    "vw_rota": "bilhetador, rota",
    "vw_grupo_rota": "grupo_rota",
}


def montar_consulta(parametros):
    modo = parametros.get("modo", [""])[0]
    if modo == "objeto":
        objeto = parametros.get("objeto", [""])[0]
        if objeto not in OBJETOS:
            raise ValueError("Selecione uma tabela ou view do piloto.")
        try:
            pagina = int(parametros.get("pagina", ["1"])[0])
        except ValueError:
            raise ValueError("Página inválida.") from None
        if not 1 <= pagina <= 1000:
            raise ValueError("Página fora do intervalo permitido.")
        return (
            f"SELECT * FROM interconexao.{objeto} ORDER BY {OBJETOS[objeto]} "
            f"LIMIT 101 OFFSET {(pagina - 1) * 100}"
        )

    if modo == "ativos":
        return "SELECT * FROM interconexao.vw_grupo_rota ORDER BY grupo_rota LIMIT 101"
    if modo == "persistencia":
        return "SELECT count(*) AS registros FROM interconexao.matriz_itx_stfc_dia"
    if modo == "zero":
        return """SELECT d.dia, count(m.data) AS registros, sum(m.cham) AS volume
        FROM (VALUES (DATE '2026-01-02'), (DATE '2026-01-03')) AS d(dia)
        LEFT JOIN interconexao.matriz_itx_stfc_dia m
          ON m.rota = 'LAB002' AND m.data >= d.dia AND m.data < d.dia + 1
        GROUP BY d.dia ORDER BY d.dia"""
    if modo != "volume":
        raise ValueError("Selecione uma consulta disponível.")

    try:
        inicio = date.fromisoformat(parametros.get("inicio", [""])[0])
        fim = date.fromisoformat(parametros.get("fim", [""])[0])
    except ValueError:
        raise ValueError("Informe datas válidas.") from None
    if inicio > fim:
        raise ValueError("A data inicial deve ser anterior ou igual à final.")
    return f"""SELECT operadora_rota AS operadora, sum(cham) AS volume
      FROM interconexao.matriz_itx_stfc_dia
      WHERE data >= DATE '{inicio.isoformat()}' AND data < DATE '{fim.isoformat()}' + 1
      GROUP BY operadora_rota ORDER BY operadora_rota LIMIT 101"""


def consultar(sql):
    comando = [
        "docker", "exec", "-i", "-e", "PGPASSWORD", CONTAINER,
        "psql", "-XAtqw", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1",
        "-U", "itxview_leitor", "-d", "itxview_lab", "-f", "-",
    ]
    ambiente = {**os.environ, "PGPASSWORD": os.environ["ITXVIEW_SENHA_LEITOR"]}
    resultado = subprocess.run(
        comando, input=(
            "BEGIN READ ONLY;\n"
            f"SELECT coalesce(json_agg(resultado), '[]'::json) FROM ({sql}) AS resultado;\n"
            "COMMIT;\n"
        ), env=ambiente, capture_output=True, text=True, encoding="utf-8", timeout=12,
    )
    if resultado.returncode:
        raise RuntimeError("Consulta indisponível. Confira o contêiner do piloto e a senha do leitor.")
    linhas = json.loads(resultado.stdout)
    return {"linhas": linhas[:100], "mais": len(linhas) > 100, "sql": sql}


class Painel(BaseHTTPRequestHandler):
    def enviar(self, status, corpo, tipo):
        self.send_response(status)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(corpo)

    def json(self, status, dados):
        self.enviar(status, json.dumps(dados, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def do_GET(self):
        portas = self.server.server_port
        if self.headers.get("Host") not in {f"localhost:{portas}", f"127.0.0.1:{portas}"}:
            self.json(403, {"erro": "Abra o painel pelo endereço local exibido no terminal."})
            return
        rota = urlsplit(self.path)
        if rota.path == "/":
            self.enviar(200, (PASTA / "index.html").read_bytes(), "text/html; charset=utf-8")
            return
        if rota.path != "/api/consulta":
            self.json(404, {"erro": "Página indisponível."})
            return
        try:
            sql = montar_consulta(parse_qs(rota.query, max_num_fields=12))
        except ValueError as erro:
            self.json(400, {"erro": str(erro)})
            return
        try:
            self.json(200, consultar(sql))
        except (OSError, ValueError, IndexError, RuntimeError, subprocess.TimeoutExpired):
            self.json(503, {"erro": "Consulta indisponível. Confira o Docker, o contêiner do piloto e a senha do leitor."})


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--porta", type=int, default=8766)
    args = cli.parse_args()
    with HTTPServer(("127.0.0.1", args.porta), Painel) as servidor:
        print(f"Painel ITXView: http://127.0.0.1:{servidor.server_port}", flush=True)
        try:
            servidor.serve_forever()
        except KeyboardInterrupt:
            pass
