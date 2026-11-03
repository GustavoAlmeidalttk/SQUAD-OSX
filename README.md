# ITXView Local — React + RAG/Ollama

Aplicação ITXView com o frontend React original em `frontend/` e o backend documental FastAPI em `backend/`. O assistente usa recuperação semântica no PDF local, embeddings BGE-M3 e respostas do Qwen 2.5 3B via Ollama. Não usa serviços externos de IA.

## Pré-requisitos

- Windows 10/11, VS Code, Python 3.11+ (validado com Python 3.14), Node.js 20+ e npm.
- Ollama instalado e iniciado localmente.
- Modelos `qwen2.5:3b` e `bge-m3`.

Instale os modelos se ainda não estiverem disponíveis:

```powershell
ollama pull qwen2.5:3b
ollama pull bge-m3
```

O backend usa `127.0.0.1:8000`; Ollama usa `127.0.0.1:11434`. O Vite encaminha as chamadas `/api` e `/documents` ao backend. O navegador não acessa a porta do Ollama.

## Iniciar no Windows

Abra dois terminais PowerShell na pasta do projeto.

### Terminal 1 — backend

```powershell
Set-Location "$env:USERPROFILE\Desktop\ITXView-Local\backend"
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Se já existe o ambiente `.venv`, pule `py -m venv .venv`. O `.env` é opcional para os valores padrão; ajuste `OLLAMA_HOST`, `LLM_MODEL`, `EMBEDDING_MODEL` ou `PDF_PATH` quando necessário.

### Terminal 2 — frontend

```powershell
Set-Location "$env:USERPROFILE\Desktop\ITXView-Local\frontend"
npm install
npm run dev -- --open
```

Abra o endereço mostrado pelo Vite, geralmente `http://localhost:5173`. A API pode levar alguns segundos na primeira inicialização para gerar embeddings do PDF; verifique `http://127.0.0.1:8000/health` até `rag_index_ready` ficar `true`.

### CMD

No CMD, os diretórios equivalentes são `%USERPROFILE%\Desktop\ITXView-Local\backend` e `%USERPROFILE%\Desktop\ITXView-Local\frontend`. O comando Python do backend é `\.venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000`; no frontend, execute `npm install` e depois `npm run dev -- --open`.

## Testar

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/ask -ContentType 'application/json' -Body '{"question":"Qual é a disponibilidade mínima mensal do PPI-01 Boreal?"}'
```

A resposta contém trechos recuperados, páginas e links para o PDF. A API distingue estado da aplicação, disponibilidade do Ollama, presença dos modelos e estado do índice em `/health`.

## Estrutura

```text
ITXView-Local/
├── frontend/   # aplicação React original e integração do painel Assistente
├── backend/    # FastAPI, RAG, PDF sintético e dependências Python
├── README.md
└── .gitignore
```

Os dados de rede, alertas e gráficos do frontend continuam sendo demonstrações sintéticas. O RAG responde apenas sobre o PDF em `backend/documents/flowdesk.pdf`; não acessa telemetria nem sistemas operacionais.

## Histórico e revisão

O histórico Git do frontend foi usado como base. A integração está na branch `codex/itxview-local-integrated`. A migração é experimental G3 e, conforme `frontend/AGENTS.md` e `frontend/ONBOARDING.md`, precisa de revisão/autorização do mentor Vísent antes de qualquer merge.
