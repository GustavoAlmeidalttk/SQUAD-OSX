# ITXView — RAG local

API documental local em FastAPI. O pipeline lê `documents/flowdesk.pdf`, extrai cada página com PyMuPDF, divide o texto em chunks com overlap, cria embeddings BGE-M3 e mantém o índice NumPy em memória. As perguntas são respondidas pelo Qwen 2.5 3B via Ollama.

## Requisitos no Windows

- Python 3.11 ou superior (o projeto foi executado com Python 3.14).
- Ollama instalado e iniciado localmente.
- Modelos locais: `qwen2.5:3b` e `bge-m3`.
- VS Code com as pastas dos dois projetos abertas.

## Instalação

No PowerShell, abra a pasta `backend` dentro de `ITXView-Local`:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
ollama pull qwen2.5:3b
ollama pull bge-m3
```

No CMD, a ativação equivalente é:

```cmd
py -m venv .venv
.venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt
copy .env.example .env
ollama pull qwen2.5:3b
ollama pull bge-m3
```

Edite `.env` se o endereço do Ollama ou os modelos locais forem diferentes. O servidor FastAPI escuta somente em `127.0.0.1:8000` por padrão. O Ollama usa `127.0.0.1:11434`; o navegador nunca chama essa porta.

## Iniciar a API

Ative o ambiente virtual e execute:

```powershell
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Na primeira inicialização, o backend cria os embeddings e guarda o índice em memória; as próximas perguntas reutilizam o índice. Verifique a API e os modelos locais em `http://127.0.0.1:8000/health`. O endpoint retorna separadamente `api_available`, `ollama_available`, estado de instalação dos modelos e `rag_index_ready`.

## Iniciar o frontend ITXView

Em outro terminal, abra a pasta `frontend` dentro de `ITXView-Local`:

```powershell
npm install
npm run dev
```

Abra o endereço Vite exibido no terminal, normalmente `http://localhost:5173`. O proxy local encaminha `/api/*` para a API e `/documents/*` para o PDF. Para uma API em outra máquina local, configure `ITXVIEW_API_URL` no ambiente antes de iniciar Vite. Há duas inicializações separadas: Ollama, backend e frontend.

## Testar uma pergunta

Com Ollama, API e frontend iniciados, use uma pergunta rápida ou digite no painel Assistente, por exemplo:

> Qual é a disponibilidade mínima mensal do PPI-01 Boreal?

Também é possível testar diretamente a API:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/ask -ContentType 'application/json' -Body '{"question":"Qual é a disponibilidade mínima mensal do PPI-01 Boreal?"}'
```

A API preserva `question`, `answer`, `chunks_used`, `pages` e `timings` e acrescenta `sources`, com título e trecho obtidos dos chunks recuperados, página e link para abrir o PDF nessa página. São trechos recuperados, não uma declaração de que o modelo usou cada trecho como evidência final.

## Diagnóstico

- **API fora do ar:** inicie o comando Uvicorn acima; a UI informa que não conectou à API local.
- **Ollama indisponível:** abra/inicie o Ollama e confira `http://127.0.0.1:11434`.
- **Modelo ausente:** execute `ollama pull qwen2.5:3b` e `ollama pull bge-m3`.
- **Índice não preparado:** consulte `/health` e a saída do terminal do Uvicorn. Confira se `documents/flowdesk.pdf` existe e é válido.
- **Timeout:** o frontend aguarda até 180 segundos. Confirme que os modelos carregaram e tente novamente.
- **Sem trecho relevante:** a API informa que a informação não foi encontrada no documento e retorna `sources: []`.

Erros técnicos detalhados ficam no terminal do backend; a interface exibe mensagens em português sem stack traces.

## Verificações desta integração

O pipeline compilou com `python -m py_compile main.py ai.py search.py chunks.py pdf.py`. Com Ollama ativo, a API real passou em saúde, download do PDF e validação de pergunta vazia. As consultas documentais de Boreal, vigência do PPI-05, valor mensal ausente e estado BGP produziram os comportamentos esperados. O conjunto `python testar.py --only 1,8,13,14` terminou com 4 OK, 0 revisar, 0 falhas e 0 bloqueadas. Os tempos medidos variam conforme o carregamento dos modelos e não são garantia de latência.

## Escopo e revisão

Esta é uma migração experimental G3 do assistente documental para IA local. Os gráficos, alertas e demais dados das telas continuam sendo demonstrações sintéticas; a API RAG não tem telemetria nem integração operacional. `mockAgent.js` e `intentClassifier.js` permanecem intactos. Conforme `AGENTS.md` e `ONBOARDING.md` do frontend, a migração precisa de revisão/autorização do mentor Vísent antes de qualquer merge. O corpus permanece sintético.
