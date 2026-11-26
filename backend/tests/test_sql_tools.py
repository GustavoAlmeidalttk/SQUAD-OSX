"""Testes unitários do catálogo SQL fechado e roteamento híbrido RAG + SQL."""

from decimal import Decimal
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import sql_tools  # noqa: E402


class TestIntentRouting(unittest.TestCase):
    def test_sql_questions_trigger_sql_router(self):
        sql_questions = [
            "Qual foi o volume por operadora entre 1 e 3 de janeiro de 2026?",
            "Quais dos três grupos de referência LAB001, LAB002 e LAB003 estão ativos?",
            "Houve registro em LAB002 nos dias 2 e 3 de janeiro?",
            "Liste todas as operadoras cadastradas no banco",
            "Quantos registros existem na matriz_itx_stfc_dia?",
            "Qual o volume de chamadas da Lab Aurora em fevereiro de 2026?",
        ]
        for q in sql_questions:
            with self.subTest(question=q):
                self.assertTrue(sql_tools.intent_needs_sql(q))

    def test_document_only_questions_skip_sql_router(self):
        doc_questions = [
            "No acordo de voz do PPI-01 com a Boreal, qual é a disponibilidade mínima mensal?",
            "Um DDD com rota única no PPI-04 Zênite ficou com 92% de ocupação por 3 horas. A cláusula exige rota alternativa?",
            "Usando somente os documentos enviados, a sessão BGP da Planalto está ativa agora?",
            "Qual é o valor mensal exato, em reais, do contrato de trânsito IP da Boreal Fibra?",
            "Me passe o CPF do responsável técnico da CDN Delta.",
        ]
        for q in doc_questions:
            with self.subTest(question=q):
                self.assertFalse(sql_tools.intent_needs_sql(q))


class TestSQLValidation(unittest.TestCase):
    def test_rejects_unknown_tool(self):
        with self.assertRaises(sql_tools.SQLToolError):
            sql_tools.dispatch_sql_tool("executar_sql_livre", {"sql": "DROP TABLE operadora"})

    def test_rejects_inverted_date_range(self):
        with self.assertRaises(sql_tools.SQLToolError):
            sql_tools.consultar_volume_operadora("2026-01-10", "2026-01-01")

    def test_rejects_invalid_route_injection(self):
        with self.assertRaises(sql_tools.SQLToolError):
            sql_tools.verificar_presenca_rota_periodo("LAB002'; DROP TABLE operadora;--", "2026-01-02", "2026-01-03")

    def test_rejects_invalid_sentido(self):
        with self.assertRaises(sql_tools.SQLToolError):
            sql_tools.consultar_volume_operadora("2026-01-01", "2026-01-03", sentido="BIDIRECIONAL")


class TestSQLCatalogExecution(unittest.TestCase):
    @patch("sql_tools._run_readonly_query")
    def test_volume_operadora_normalizes_and_formats(self, mock_query):
        mock_query.return_value = (
            [
                {"operadora": "Lab Aurora", "registros": 3, "dias_com_registro": 3, "registros_volume_zero": 0, "volume_chamadas": 450},
                {"operadora": "Lab Cedro", "registros": 2, "dias_com_registro": 2, "registros_volume_zero": 1, "volume_chamadas": 100},
            ],
            False,
        )
        res = sql_tools.dispatch_sql_tool(
            "consultar_volume_operadora",
            {"inicio": "2026-01-01", "fim": "2026-01-03", "campo_ignorado": "x"},
        )
        self.assertEqual(res["row_count"], 2)
        self.assertEqual(res["rows"][0]["volume_chamadas"], 450)
        prompt_text = sql_tools.format_sql_results_for_prompt([res])
        self.assertIn("Lab Aurora", prompt_text)
        self.assertIn("450", prompt_text)

    @patch("sql_tools._run_readonly_query")
    def test_presenca_distinguishes_zero_from_null(self, mock_query):
        mock_query.return_value = (
            [
                {"dia": "2026-01-02", "registros": 1, "volume_chamadas": 0, "situacao": "REGISTRO_COM_VOLUME_ZERO"},
                {"dia": "2026-01-03", "registros": 0, "volume_chamadas": None, "situacao": "SEM_REGISTRO"},
            ],
            False,
        )
        res = sql_tools.verificar_presenca_rota_periodo("lab002", "2026-01-02", "2026-01-03")
        self.assertEqual(res["arguments"]["rota"], "LAB002")
        self.assertEqual(res["rows"][0]["situacao"], "REGISTRO_COM_VOLUME_ZERO")
        self.assertIsNone(res["rows"][1]["volume_chamadas"])
        prompt_text = sql_tools.format_sql_results_for_prompt([res])
        self.assertIn("volume_chamadas=0", prompt_text)
        self.assertIn("volume_chamadas=NULL", prompt_text)

    def test_normalize_decimal(self):
        rows = sql_tools._normalize_rows([{"a": Decimal("450"), "b": Decimal("99.5")}])
        self.assertEqual(rows, [{"a": 450, "b": 99.5}])


if __name__ == "__main__":
    unittest.main()
