"""Catálogo fechado de consultas SQL somente leitura para o laboratório ITXView (PostgreSQL).

Regras de segurança e domínio:
- Nenhuma consulta aceita SQL arbitrário do usuário ou do LLM.
- Todas as conexões usam o papel somente leitura (`itxview_leitor`), transação READ ONLY
  e `statement_timeout` configurado.
- Todas as queries usam parâmetros bind (`%s`) e limites de linhas (`SQL_MAX_ROWS`).
- Distingue explicitamente volume zero registrado (`cham = 0`) de ausência de registro (`NULL`).
- Inclui extrator determinístico rápido (`plan_sql_tools_fast`) para evitar chamada dupla ao LLM em CPU.
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
import os
import re
from typing import Any

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:  # pragma: no cover - tratado em runtime quando psycopg não está instalado
    psycopg = None  # type: ignore[assignment]
    dict_row = None  # type: ignore[assignment]


class SQLToolError(ValueError):
    """Erro de validação de parâmetros ou ferramenta desconhecida."""


class SQLUnavailableError(RuntimeError):
    """Erro de conexão ou indisponibilidade do PostgreSQL."""


ROUTE_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,50}$")
DATE_SPAN_MAX_VOLUME = 400
DATE_SPAN_MAX_PRESENCE = 90

# Sinais explícitos de que a pergunta pede apenas a base documental (não acionar SQL).
DOCS_ONLY_PATTERNS = (
    "somente os documentos",
    "apenas os documentos",
    "somente no documento",
    "apenas no documento",
    "nos documentos enviados",
)

# Sinais lexicais fortes do domínio PostgreSQL ITXView / interconexão STFC.
SQL_STRONG_REGEX = re.compile(
    r"\b("
    r"lab\s*00\d|sim\d{3}|lab_central|lab\s+aurora|lab\s+cedro|lab\s+operadora"
    r"|matriz_itx_stfc_dia|vw_grupo_rota|vw_rota|vw_itxview_routes|vw_itxview_route_group"
    r"|itxview_lab|interconexao|bilhetador|stfc|cod_rn1|cod_csp|rn1|eot_rota|cham"
    r"|postgres|postgresql|sql|banco\s+de\s+dados"
    r")\b",
    re.IGNORECASE,
)

SQL_INTENT_COMBINATIONS = (
    re.compile(r"\bvolume\b.*\b(operadora|operadoras|rota|rotas|chamada|chamadas|janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|202\d|dia|per[ií]odo)\b", re.IGNORECASE),
    re.compile(r"\b(rotas?|grupos?\s+de\s+rotas?|grupos?\s+de\s+refer[eê]ncia)\b.*\b(ativ[ao]s?|inativ[ao]s?|status|cadastrad[ao]s?)\b", re.IGNORECASE),
    re.compile(r"\b(ativ[ao]s?|inativ[ao]s?)\b.*\b(rotas?|grupos?\s+de\s+rotas?|grupos?\s+de\s+refer[eê]ncia)\b", re.IGNORECASE),
    re.compile(r"\b(houve|teve|existe|existem|verificar?)\s+(registro|registros|tr[aá]fego|chamadas)\b", re.IGNORECASE),
    re.compile(r"\b(listar?|quais\s+s[aã]o\s+as|todas\s+as)\s+operadoras\b", re.IGNORECASE),
    re.compile(r"\b(quantos|total\s+de|contagem\s+de)\s+(registros|linhas|chamadas|rotas|operadoras)\b", re.IGNORECASE),
    re.compile(r"\b(persist[eê]ncia|volume\s+zero|sem\s+registro|aus[eê]ncia\s+de\s+registro)\b", re.IGNORECASE),
)

MESES_PT = {
    "janeiro": 1, "jan": 1,
    "fevereiro": 2, "fev": 2,
    "marco": 3, "março": 3, "mar": 3,
    "abril": 4, "abr": 4,
    "maio": 5, "mai": 5,
    "junho": 6, "jun": 6,
    "julho": 7, "jul": 7,
    "agosto": 8, "ago": 8,
    "setembro": 9, "set": 9,
    "outubro": 10, "out": 10,
    "novembro": 11, "nov": 11,
    "dezembro": 12, "dez": 12,
}

ISO_DATE_RE = re.compile(r"\b(20\d{2}-\d{2}-\d{2})\b")
BR_DATE_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})/(20\d{2})\b")
PT_RANGE_SAME_MONTH_RE = re.compile(
    r"\b(?:entre\s+(?:os\s+dias\s+)?|de\s+|nos\s+dias\s+|dias\s+)?"
    r"(\d{1,2})\s*(?:a|e|at[eé]|-)\s*(\d{1,2})\s+de\s+"
    r"(janeiro|jan|fevereiro|fev|mar[cç]o|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)"
    r"(?:\s+de\s+(20\d{2}))?\b",
    re.IGNORECASE,
)
PT_SINGLE_DATE_RE = re.compile(
    r"\b(\d{1,2})\s+de\s+"
    r"(janeiro|jan|fevereiro|fev|mar[cç]o|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)"
    r"(?:\s+de\s+(20\d{2}))?\b",
    re.IGNORECASE,
)
ROUTE_CODE_RE = re.compile(r"\b((?:LAB|SIM)\d{3})\b", re.IGNORECASE)
OPERADORA_NAME_RE = re.compile(r"\b(Lab\s+Aurora|Lab\s+Cedro|Lab\s+Operadora\s+\d+)\b", re.IGNORECASE)


def is_sql_enabled() -> bool:
    return os.getenv("SQL_TOOLS_ENABLED", "true").strip().lower() not in {"0", "false", "no", "off"}


def get_db_config() -> dict[str, Any]:
    return {
        "host": os.getenv("PGHOST", "127.0.0.1"),
        "port": int(os.getenv("PGPORT", "55432")),
        "dbname": os.getenv("PGDATABASE", "itxview_lab"),
        "user": os.getenv("PGUSER", "itxview_leitor"),
        "password": os.getenv("PGPASSWORD"),
        "connect_timeout": int(os.getenv("PGCONNECT_TIMEOUT", "3")),
        "statement_timeout_ms": int(os.getenv("PG_STATEMENT_TIMEOUT_MS", "5000")),
        "max_rows": max(1, min(int(os.getenv("SQL_MAX_ROWS", "100")), 500)),
    }


def _normalize_value(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def _normalize_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [{k: _normalize_value(v) for k, v in row.items()} for row in rows]


def _parse_iso_date(value: Any, field_name: str) -> date:
    if not isinstance(value, str) or not value.strip():
        raise SQLToolError(f"O parâmetro '{field_name}' deve ser uma data no formato YYYY-MM-DD.")
    try:
        return date.fromisoformat(value.strip())
    except ValueError as exc:
        raise SQLToolError(f"Data inválida em '{field_name}': use YYYY-MM-DD.") from exc


def _validate_date_range(inicio: Any, fim: Any, max_days: int) -> tuple[date, date]:
    d_inicio = _parse_iso_date(inicio, "inicio")
    d_fim = _parse_iso_date(fim, "fim")
    if d_inicio > d_fim:
        raise SQLToolError("A data inicial ('inicio') deve ser anterior ou igual à data final ('fim').")
    if (d_fim - d_inicio).days > max_days:
        raise SQLToolError(f"O intervalo de datas excede o limite máximo de {max_days} dias.")
    return d_inicio, d_fim


def _validate_route(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise SQLToolError("O parâmetro 'rota' é obrigatório.")
    cleaned = value.strip().upper()
    if not ROUTE_PATTERN.match(cleaned):
        raise SQLToolError("Código de rota inválido. Use apenas letras, números, '_' ou '-'.")
    return cleaned


def _validate_route_list(value: Any) -> list[str]:
    if value is None or (isinstance(value, str) and not value.strip()):
        return []
    if isinstance(value, str):
        parts = [p.strip() for p in value.split(",") if p.strip()]
    elif isinstance(value, list):
        parts = [str(p).strip() for p in value if str(p).strip()]
    else:
        raise SQLToolError("O parâmetro 'rota' deve ser texto ou lista de códigos de rota.")
    if len(parts) > 20:
        raise SQLToolError("Informe no máximo 20 códigos de rota por consulta.")
    return [_validate_route(p) for p in parts]


def _open_connection():
    if psycopg is None:
        raise SQLUnavailableError(
            "Driver 'psycopg' não instalado. Execute `pip install -r requirements.txt` no backend."
        )
    cfg = get_db_config()
    try:
        conn = psycopg.connect(
            host=cfg["host"],
            port=cfg["port"],
            dbname=cfg["dbname"],
            user=cfg["user"],
            password=cfg["password"],
            connect_timeout=cfg["connect_timeout"],
            row_factory=dict_row,
            options=f"-c default_transaction_read_only=on -c statement_timeout={cfg['statement_timeout_ms']}",
        )
        conn.read_only = True
        return conn, cfg
    except Exception as exc:
        raise SQLUnavailableError(
            f"Banco PostgreSQL ITXView indisponível em {cfg['host']}:{cfg['port']}/{cfg['dbname']}."
        ) from exc


def _run_readonly_query(sql: str, params: tuple[Any, ...] = ()) -> tuple[list[dict[str, Any]], bool]:
    conn, cfg = _open_connection()
    max_rows = cfg["max_rows"]
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(sql, params)
                fetched = cur.fetchmany(max_rows + 1)
    except SQLUnavailableError:
        raise
    except Exception as exc:
        raise SQLUnavailableError(f"Falha ao executar consulta somente leitura no PostgreSQL: {exc}") from exc
    finally:
        conn.close()

    truncated = len(fetched) > max_rows
    rows = _normalize_rows(list(fetched[:max_rows]))
    return rows, truncated


def check_db_health() -> dict[str, Any]:
    """Verifica conectividade com o PostgreSQL sem expor credenciais."""
    cfg = get_db_config()
    base = {
        "enabled": is_sql_enabled(),
        "available": False,
        "host": cfg["host"],
        "port": cfg["port"],
        "database": cfg["dbname"],
        "user": cfg["user"],
    }
    if not base["enabled"]:
        return base
    try:
        rows, _ = _run_readonly_query("SELECT 1 AS ok")
        base["available"] = bool(rows and rows[0].get("ok") == 1)
        return base
    except SQLUnavailableError as exc:
        base["error"] = str(exc)
        return base


def consultar_volume_operadora(
    inicio: str,
    fim: str,
    operadora: str | None = None,
    rota: str | None = None,
    sentido: str | None = None,
) -> dict[str, Any]:
    """Soma o volume de chamadas (`cham`) por operadora em um período de datas."""
    d_inicio, d_fim = _validate_date_range(inicio, fim, DATE_SPAN_MAX_VOLUME)
    clauses = ["data >= %s::date", "data < %s::date + 1"]
    params: list[Any] = [d_inicio.isoformat(), d_fim.isoformat()]

    if operadora and operadora.strip():
        clauses.append("operadora_rota ILIKE %s")
        params.append(f"%{operadora.strip()}%")

    rotas = _validate_route_list(rota)
    if rotas:
        clauses.append("rota = ANY(%s)")
        params.append(rotas)

    if sentido and sentido.strip():
        sentido_up = sentido.strip().upper()
        if sentido_up not in {"ENTRADA", "SAIDA"}:
            raise SQLToolError("O parâmetro 'sentido' deve ser 'ENTRADA' ou 'SAIDA'.")
        clauses.append("sentido_trafego = %s")
        params.append(sentido_up)

    where_sql = " AND ".join(clauses)
    sql = f"""
        SELECT
            operadora_rota AS operadora,
            COUNT(*) AS registros,
            COUNT(DISTINCT data::date) AS dias_com_registro,
            COUNT(*) FILTER (WHERE cham = 0) AS registros_volume_zero,
            SUM(cham) AS volume_chamadas
        FROM interconexao.matriz_itx_stfc_dia
        WHERE {where_sql}
        GROUP BY operadora_rota
        ORDER BY operadora_rota
    """
    rows, truncated = _run_readonly_query(sql, tuple(params))
    return {
        "tool": "consultar_volume_operadora",
        "arguments": {
            "inicio": d_inicio.isoformat(),
            "fim": d_fim.isoformat(),
            "operadora": operadora.strip() if isinstance(operadora, str) and operadora.strip() else None,
            "rota": rotas or None,
            "sentido": sentido.strip().upper() if isinstance(sentido, str) and sentido.strip() else None,
        },
        "row_count": len(rows),
        "truncated": truncated,
        "rows": rows,
        "source": "PostgreSQL interconexao.matriz_itx_stfc_dia",
    }


def consultar_rotas_ativas(
    rota: str | list[str] | None = None,
    operadora: str | None = None,
    incluir_inativas: bool = False,
) -> dict[str, Any]:
    """Lista grupos de rota ativos (`vw_grupo_rota`) ou todos os status (`vw_itxview_route_group`)."""
    rotas = _validate_route_list(rota)
    clauses: list[str] = []
    params: list[Any] = []

    if incluir_inativas:
        if rotas:
            clauses.append("rg.rota_id = ANY(%s)")
            params.append(rotas)
        if operadora and operadora.strip():
            clauses.append("r.operadora ILIKE %s")
            params.append(f"%{operadora.strip()}%")
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"""
            SELECT
                rg.id AS grupo_rota,
                rg.rota_id AS rota,
                rg.central AS bilhetador,
                rg.status,
                r.operadora,
                r.ativacao_real,
                r.desativacao
            FROM interconexao.vw_itxview_route_group rg
            LEFT JOIN interconexao.vw_itxview_routes r
                ON r.rota_id = rg.rota_id AND r.central = rg.central
            {where_sql}
            ORDER BY rg.rota_id, rg.id
        """
        source = "PostgreSQL interconexao.vw_itxview_route_group + vw_itxview_routes"
    else:
        if rotas:
            clauses.append("g.rota = ANY(%s)")
            params.append(rotas)
        if operadora and operadora.strip():
            clauses.append("r.operadora ILIKE %s")
            params.append(f"%{operadora.strip()}%")
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"""
            SELECT
                g.grupo_rota,
                g.rota,
                g.bilhetador,
                'Ativo' AS status,
                r.operadora,
                r.ativacao_real
            FROM interconexao.vw_grupo_rota g
            LEFT JOIN interconexao.vw_itxview_routes r
                ON r.rota_id = g.rota AND r.central = g.bilhetador
            {where_sql}
            ORDER BY g.rota, g.grupo_rota
        """
        source = "PostgreSQL interconexao.vw_grupo_rota + vw_itxview_routes"

    rows, truncated = _run_readonly_query(sql, tuple(params))
    return {
        "tool": "consultar_rotas_ativas",
        "arguments": {
            "rota": rotas or None,
            "operadora": operadora.strip() if isinstance(operadora, str) and operadora.strip() else None,
            "incluir_inativas": bool(incluir_inativas),
        },
        "row_count": len(rows),
        "truncated": truncated,
        "rows": rows,
        "source": source,
    }


def verificar_presenca_rota_periodo(rota: str, inicio: str, fim: str) -> dict[str, Any]:
    """Verifica dia a dia se uma rota específica teve tráfego, registro com `cham = 0` ou ausência de linha (`NULL`)."""
    rota_limpa = _validate_route(rota)
    d_inicio, d_fim = _validate_date_range(inicio, fim, DATE_SPAN_MAX_PRESENCE)

    sql = """
        SELECT
            d.dia::date AS dia,
            COUNT(m.data) AS registros,
            SUM(m.cham) AS volume_chamadas,
            CASE
                WHEN COUNT(m.data) = 0 THEN 'SEM_REGISTRO'
                WHEN COALESCE(SUM(m.cham), 0) = 0 THEN 'REGISTRO_COM_VOLUME_ZERO'
                ELSE 'COM_TRAFEGO'
            END AS situacao
        FROM generate_series(%s::date, %s::date, interval '1 day') AS d(dia)
        LEFT JOIN interconexao.matriz_itx_stfc_dia m
            ON m.rota = %s
           AND m.data >= d.dia
           AND m.data < d.dia + interval '1 day'
        GROUP BY d.dia
        ORDER BY d.dia
    """
    rows, truncated = _run_readonly_query(sql, (d_inicio.isoformat(), d_fim.isoformat(), rota_limpa))
    return {
        "tool": "verificar_presenca_rota_periodo",
        "arguments": {
            "rota": rota_limpa,
            "inicio": d_inicio.isoformat(),
            "fim": d_fim.isoformat(),
        },
        "row_count": len(rows),
        "truncated": truncated,
        "rows": rows,
        "source": "PostgreSQL interconexao.matriz_itx_stfc_dia",
    }


def listar_operadoras(filtro: str | None = None) -> dict[str, Any]:
    """Lista as operadoras cadastradas no schema `interconexao.operadora`."""
    params: tuple[Any, ...] = ()
    where_sql = ""
    if filtro and filtro.strip():
        where_sql = "WHERE nome_tela ILIKE %s OR nome_filtro ILIKE %s"
        term = f"%{filtro.strip()}%"
        params = (term, term)

    sql = f"""
        SELECT id_operadora, nome_tela, nome_filtro, cod_rn1, cod_csp
        FROM interconexao.operadora
        {where_sql}
        ORDER BY id_operadora
    """
    rows, truncated = _run_readonly_query(sql, params)
    return {
        "tool": "listar_operadoras",
        "arguments": {"filtro": filtro.strip() if isinstance(filtro, str) and filtro.strip() else None},
        "row_count": len(rows),
        "truncated": truncated,
        "rows": rows,
        "source": "PostgreSQL interconexao.operadora",
    }


def resumo_base_sql() -> dict[str, Any]:
    """Retorna visão geral da base PostgreSQL (total de registros, janela de datas, rotas e operadoras)."""
    sql = """
        SELECT
            (SELECT COUNT(*) FROM interconexao.matriz_itx_stfc_dia) AS total_registros_matriz,
            (SELECT MIN(data)::date FROM interconexao.matriz_itx_stfc_dia) AS primeira_data,
            (SELECT MAX(data)::date FROM interconexao.matriz_itx_stfc_dia) AS ultima_data,
            (SELECT COUNT(*) FROM interconexao.operadora) AS total_operadoras,
            (SELECT COUNT(*) FROM interconexao.vw_grupo_rota) AS total_grupos_ativos,
            (SELECT COUNT(*) FROM interconexao.vw_itxview_route_group WHERE status <> 'Ativo') AS total_grupos_inativos
    """
    rows, truncated = _run_readonly_query(sql)
    return {
        "tool": "resumo_base_sql",
        "arguments": {},
        "row_count": len(rows),
        "truncated": truncated,
        "rows": rows,
        "source": "PostgreSQL interconexao (resumo)",
    }


TOOL_REGISTRY = {
    "consultar_volume_operadora": consultar_volume_operadora,
    "consultar_rotas_ativas": consultar_rotas_ativas,
    "verificar_presenca_rota_periodo": verificar_presenca_rota_periodo,
    "listar_operadoras": listar_operadoras,
    "resumo_base_sql": resumo_base_sql,
}


OLLAMA_SQL_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "consultar_volume_operadora",
            "description": (
                "Consulta o volume agregado de chamadas (soma da coluna cham) por operadora na tabela "
                "interconexao.matriz_itx_stfc_dia em um intervalo de datas YYYY-MM-DD."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "inicio": {"type": "string", "description": "Data inicial YYYY-MM-DD (ex: 2026-01-01)."},
                    "fim": {"type": "string", "description": "Data final YYYY-MM-DD (ex: 2026-01-03)."},
                    "operadora": {"type": "string", "description": "Filtro opcional de operadora."},
                    "rota": {"type": "string", "description": "Filtro opcional de código(s) de rota."},
                    "sentido": {"type": "string", "enum": ["ENTRADA", "SAIDA"]},
                },
                "required": ["inicio", "fim"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "consultar_rotas_ativas",
            "description": "Consulta grupos de rota ativos em interconexao.vw_grupo_rota (ou inclui inativas).",
            "parameters": {
                "type": "object",
                "properties": {
                    "rota": {"type": "string", "description": "Código(s) de rota separados por vírgula."},
                    "operadora": {"type": "string", "description": "Filtro opcional de operadora."},
                    "incluir_inativas": {"type": "boolean", "description": "Se true, inclui rotas Inativas."},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "verificar_presenca_rota_periodo",
            "description": (
                "Verifica dia a dia se uma rota teve registros em matriz_itx_stfc_dia, distinguindo "
                "volume zero registrado (cham = 0) de ausência de registro (NULL)."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "rota": {"type": "string", "description": "Código exato da rota (ex: LAB002)."},
                    "inicio": {"type": "string", "description": "Data inicial YYYY-MM-DD."},
                    "fim": {"type": "string", "description": "Data final YYYY-MM-DD."},
                },
                "required": ["rota", "inicio", "fim"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "listar_operadoras",
            "description": "Lista as operadoras cadastradas no banco PostgreSQL ITXView com RN1 e CSP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "filtro": {"type": "string", "description": "Filtro opcional de nome da operadora."},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "resumo_base_sql",
            "description": "Retorna contagem total de registros da matriz STFC, janela de datas e totais de grupos.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
]


def list_catalog_metadata() -> list[dict[str, Any]]:
    return [
        {
            "name": item["function"]["name"],
            "description": item["function"]["description"],
            "parameters": item["function"]["parameters"],
        }
        for item in OLLAMA_SQL_TOOLS
    ]


def dispatch_sql_tool(name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
    """Executa uma ferramenta do catálogo fechado com validação estrita de nome e argumentos."""
    func = TOOL_REGISTRY.get(name)
    if func is None:
        raise SQLToolError(f"Consulta '{name}' não faz parte do catálogo SQL permitido.")

    args = arguments if isinstance(arguments, dict) else {}
    allowed_keys = set(
        next(
            t["function"]["parameters"].get("properties", {}).keys()
            for t in OLLAMA_SQL_TOOLS
            if t["function"]["name"] == name
        )
    )
    filtered = {k: v for k, v in args.items() if k in allowed_keys and v is not None}

    try:
        return func(**filtered)
    except TypeError as exc:
        raise SQLToolError(f"Parâmetros incompletos ou inválidos para '{name}': {exc}") from exc


def intent_needs_sql(question: str) -> bool:
    """Heurística leve para decidir se a pergunta envolve dados do PostgreSQL ITXView."""
    q = question.strip()
    if not q:
        return False
    lower = q.lower()
    if any(marker in lower for marker in DOCS_ONLY_PATTERNS):
        return False
    if SQL_STRONG_REGEX.search(q):
        return True
    return any(pattern.search(q) for pattern in SQL_INTENT_COMBINATIONS)


def _extract_date_range_pt(question: str, default_year: int = 2026) -> tuple[str, str] | None:
    """Extrai intervalo de datas em português ou ISO da pergunta."""
    iso_dates = ISO_DATE_RE.findall(question)
    if len(iso_dates) >= 2:
        d1, d2 = sorted(iso_dates[:2])
        return d1, d2
    if len(iso_dates) == 1:
        return iso_dates[0], iso_dates[0]

    br_dates = []
    for d_s, m_s, y_s in BR_DATE_RE.findall(question):
        try:
            br_dates.append(date(int(y_s), int(m_s), int(d_s)).isoformat())
        except ValueError:
            pass
    if len(br_dates) >= 2:
        d1, d2 = sorted(br_dates[:2])
        return d1, d2
    if len(br_dates) == 1:
        return br_dates[0], br_dates[0]

    m_range = PT_RANGE_SAME_MONTH_RE.search(question)
    if m_range:
        d1, d2 = int(m_range.group(1)), int(m_range.group(2))
        month = MESES_PT[m_range.group(3).lower()]
        year = int(m_range.group(4)) if m_range.group(4) else default_year
        try:
            start = date(year, month, min(d1, d2)).isoformat()
            end = date(year, month, max(d1, d2)).isoformat()
            return start, end
        except ValueError:
            pass

    singles = []
    for d_s, mes_s, y_s in PT_SINGLE_DATE_RE.findall(question):
        try:
            singles.append(date(int(y_s) if y_s else default_year, MESES_PT[mes_s.lower()], int(d_s)).isoformat())
        except ValueError:
            pass
    if len(singles) >= 2:
        d1, d2 = sorted(singles[:2])
        return d1, d2
    if len(singles) == 1:
        return singles[0], singles[0]

    return None


def plan_sql_tools_fast(question: str) -> list[dict[str, Any]]:
    """Resolve chamadas comuns do catálogo SQL sem gastar uma chamada extra ao LLM em CPU."""
    lower = question.lower()
    rotas = list(dict.fromkeys(code.upper() for code in ROUTE_CODE_RE.findall(question)))
    op_match = OPERADORA_NAME_RE.search(question)
    operadora = op_match.group(1) if op_match else None
    date_range = _extract_date_range_pt(question)
    calls: list[dict[str, Any]] = []

    # 1. Presença dia a dia (zero vs NULL) para uma rota específica
    if rotas and date_range and re.search(r"\b(houve|teve|presen[cç]a|registro|registros|zero|aus[eê]ncia|null)\b", lower):
        calls.append({
            "name": "verificar_presenca_rota_periodo",
            "arguments": {"rota": rotas[0], "inicio": date_range[0], "fim": date_range[1]},
        })
        return calls

    # 2. Volume por operadora/rota em um período
    if date_range and re.search(r"\b(volume|chamadas?|cham|tr[aá]fego)\b", lower):
        args: dict[str, Any] = {"inicio": date_range[0], "fim": date_range[1]}
        if operadora:
            args["operadora"] = operadora
        if rotas:
            args["rota"] = ",".join(rotas)
        if "entrada" in lower:
            args["sentido"] = "ENTRADA"
        elif "saida" in lower or "saída" in lower:
            args["sentido"] = "SAIDA"
        calls.append({"name": "consultar_volume_operadora", "arguments": args})

    # 3. Rotas/grupos ativos ou inativos
    if re.search(r"\b(ativ[ao]s?|inativ[ao]s?|vw_grupo_rota|grupos?\s+de\s+refer[eê]ncia|grupos?\s+de\s+rotas?)\b", lower):
        args = {}
        if rotas:
            args["rota"] = ",".join(rotas)
        if operadora:
            args["operadora"] = operadora
        if "inativ" in lower:
            args["incluir_inativas"] = True
        calls.append({"name": "consultar_rotas_ativas", "arguments": args})

    # 4. Listagem de operadoras
    if re.search(r"\b(listar?|quais\s+s[aã]o\s+as|todas\s+as)\s+operadoras\b", lower):
        calls.append({"name": "listar_operadoras", "arguments": {"filtro": operadora} if operadora else {}})

    # 5. Resumo/persistência da base
    if re.search(r"\b(quantos\s+registros|total\s+de\s+registros|persist[eê]ncia|resumo\s+da\s+base)\b", lower):
        calls.append({"name": "resumo_base_sql", "arguments": {}})

    return calls


def format_sql_results_for_prompt(results: list[dict[str, Any]]) -> str:
    """Formata resultados SQL estruturados em texto compacto para o prompt do LLM."""
    blocks = []
    for item in results:
        tool = item.get("tool", "consulta_sql")
        source = item.get("source", "PostgreSQL interconexao")
        args = item.get("arguments", {})
        rows = item.get("rows", [])
        lines = [
            f"[Consulta SQL: {tool} | Fonte: {source} | Parâmetros: {args} | Linhas: {len(rows)}]"
        ]
        if not rows:
            lines.append("Nenhum registro retornado pela consulta.")
        else:
            for row in rows:
                pairs = ", ".join(
                    f"{k}={'NULL' if v is None else v}" for k, v in row.items()
                )
                lines.append(f"- {pairs}")
        if item.get("truncated"):
            lines.append("(Resultado truncado ao limite máximo de linhas configurado.)")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)
