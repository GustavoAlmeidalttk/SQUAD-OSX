# Integração ITXView — RAG Local (SQUAD-OSX) + Consultas SQL (PostgreSQL)

## O que foi integrado

O backend FastAPI do `SQUAD-OSX-feat-benchmark-local-v1` agora se conecta diretamente ao laboratório PostgreSQL (`ITXView_PostgreSQL_v1`) via driver nativo `psycopg[binary]` usando o papel somente leitura `itxview_leitor` — eliminando a dependência de `docker exec ... psql` e integrando as consultas SQL ao fluxo do Qwen no endpoint `/ask`.

### Catálogo fechado de ferramentas SQL (`backend/sql_tools.py`)

Nenhuma consulta aceita SQL arbitrário. Todas as chamadas usam parâmetros bind (`%s`), transação `READ ONLY`, `statement_timeout` de 5s e limite de linhas:

1. `consultar_volume_operadora(inicio, fim, operadora?, rota?, sentido?)` — soma de `cham` em `interconexao.matriz_itx_stfc_dia`.
2. `consultar_rotas_ativas(rota?, operadora?, incluir_inativas?)` — grupos ativos em `interconexao.vw_grupo_rota` (ou todos os status em `vw_itxview_route_group` quando `incluir_inativas=true`).
3. `verificar_presenca_rota_periodo(rota, inicio, fim)` — série diária com `LEFT JOIN` distinguindo `REGISTRO_COM_VOLUME_ZERO` (`cham = 0`) de `SEM_REGISTRO` (`0 linhas` / `volume_chamadas = NULL`).
4. `listar_operadoras(filtro?)` — consulta `interconexao.operadora`.
5. `resumo_base_sql()` — contagem de registros, janela de datas e totais de operadoras/grupos ativos e inativos.

### Novos endpoints e contratos

- `POST /ask` — preserva 100% o contrato anterior (`question`, `answer`, `chunks_used`, `pages`, `sources`, `timings`) e adiciona `mode` (`"rag"`, `"sql"` ou `"hybrid"`) e `sql_results`. Perguntas puramente contratuais seguem direto para o RAG sem custo extra de latência.
- `GET /sql/catalog` — lista as ferramentas fechadas e seus parâmetros.
- `POST /sql/query` — executa uma ferramenta fechada diretamente (`{"tool": "...", "arguments": {...}}`).
- `GET /health` e `GET /diagnostico` — agora reportam também o bloco `sql` (disponibilidade do PostgreSQL sem expor senhas).
- Frontend (`agentAdapter.js`, `ChatMessage.jsx`, `AssistantPanel.jsx`) — repassa `sql_results` em `dadosVivos`, exibe tabela compacta abaixo da resposta e inclui perguntas rápidas de SQL + RAG.

## Ordem de execução local

1. **Subir o PostgreSQL sintético**:
   ```bash
   cd ITXView_PostgreSQL_v1
   cp .env.example .env
   # Edite .env e defina senhas locais distintas para administrador e leitor.
   docker compose -p itxview-pg-lab-v1 up -d --wait
   ```
2. **Instalar dependências e subir o backend FastAPI**:
   ```bash
   cd SQUAD-OSX-feat-benchmark-local-v1/backend
   python -m venv .venv
   # Windows PowerShell: .\.venv\Scripts\Activate.ps1
   # Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt
   cp .env.example .env
   # Configure PGPASSWORD com a mesma senha local do leitor do PostgreSQL.
   python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
   ```
3. **Subir o frontend React/Vite** (outro terminal):
   ```bash
   cd SQUAD-OSX-feat-benchmark-local-v1/frontend
   npm install
   npm run dev
   ```
4. **Verificar saúde da integração**:
   - `GET http://127.0.0.1:8000/health` (conferir `rag_index_ready: true` e `sql.available: true`)
   - `GET http://127.0.0.1:8000/sql/catalog`

## Observações de segurança e ambiente

- Os dados do laboratório são sintéticos. Os arquivos `.env.example` contêm apenas marcadores. Configure as senhas em arquivos `.env` locais, excluídos do Git.
- O painel `ITXView_Consultas_Web_v1/` foi preservado intacto como utilitário opcional.
