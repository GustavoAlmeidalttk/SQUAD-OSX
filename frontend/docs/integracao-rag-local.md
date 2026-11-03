# Integração experimental G3 — Assistente documental local

O painel Assistente envia perguntas à API FastAPI local, que recupera trechos do PDF ingerido e solicita uma resposta ao Qwen via Ollama. O Vite encaminha `/api/*` e `/documents/*` para `http://127.0.0.1:8000`; o navegador não acessa Ollama nem serviços externos.

As cinco telas, gráficos e conversas independentes por tela foram preservados. A integração troca apenas o adapter do agente, o estado de espera/erro e a apresentação das fontes recuperadas. O `mockAgent.js` e o classificador permanecem sem alterações. Os dados operacionais exibidos nas telas continuam sendo sintéticos de demonstração e não são confirmados pelo RAG.

Consulte o `README.md` do projeto backend para instalação, modelos, comandos Windows e diagnóstico. Execute o backend e o frontend em terminais separados. O proxy Vite só existe no servidor de desenvolvimento.

Esta migração altera o escopo G1/G2 descrito em `AGENTS.md` e `ONBOARDING.md`; ambos reservam a integração com SLM real para G3 e exigem revisão/autorização do mentor Vísent antes de merge. A implementação está isolada, mas não deve ser integrada à branch protegida antes dessa revisão.

## Verificações executadas

- `npm test`: 36 testes passaram.
- `python -m py_compile main.py ai.py search.py chunks.py pdf.py`: passou.
- API real com Ollama local: `GET /health`, PDF de origem e pergunta vazia (422) passaram.
- Quatro consultas reais ao RAG passaram: Boreal 99,5% (página 6); PPI-05 Zéfiro 85% pela versão vigente de 2024; contrato Boreal Fibra sem inventar valor mensal; sessão BGP sem alegar telemetria atual.
- `testar.py --only 1,8,13,14`: 4 OK, 0 revisar, 0 falhas, 0 bloqueadas. Relatórios foram gravados em pasta temporária para preservar os arquivos de resultados que já existiam.
- A mensagem de falha de conexão do adapter foi verificada com `fetch` simulando indisponibilidade.
- Lint, build e guardrails não puderam ser executados: `npm ci --offline` falhou porque o cache npm não contém o pacote Vite. A tentativa de `npm ci` online não concluiu no ambiente.
- O teste manual no navegador, incluindo navegação pelas cinco telas e queda real do backend, não foi executado porque as dependências do frontend não foram instaladas.
