# ITXView ISP Edition — Protótipo do Assistente (RAG + tool-calling)

Protótipo funcional de um **módulo de assistente de IA** para uma linha de produtos de
analytics de telecom da Vísent. O assistente responde perguntas sobre interconexão de
voz e dados (acordos, SLA, regulação Anatel, alertas de rede) **citando o documento de
origem e a vigência de cada fonte**.

Hoje, **tudo roda com lógica simulada (mock)**: não há modelo de linguagem real nem
busca vetorial real. O trabalho do squad é **substituir peças mock específicas por
implementações reais** — não construir um app novo do zero.

> **Leitura obrigatória antes de escrever código:** [`ONBOARDING.md`](./ONBOARDING.md)
> (arquitetura, escopo do semestre, guardrails e checklist de testes).

## Como rodar

Pré-requisito: Node.js 20 ou superior (testado com Node 24).

```bash
npm install
npm run dev
```

Abra o endereço que o Vite imprimir no terminal (por padrão `http://localhost:5173`).

Outros scripts (definidos em `package.json`):

| Script            | O que faz                                              |
|-------------------|--------------------------------------------------------|
| `npm run dev`     | Servidor de desenvolvimento com hot reload             |
| `npm run build`   | Build de produção em `dist/` (não versionado)          |
| `npm run preview` | Serve o conteúdo de `dist/` localmente                 |
| `npm run lint`    | Lint com oxlint                                        |

## Mapa rápido do código

```
src/
  agent/
    agentAdapter.js      porta de entrada única que a UI chama (askAgent)
    intentClassifier.js  roteia a pergunta para 1 de 5 subprocessos eTOM S/PRM (regras de palavra-chave)
    mockAgent.js         busca no corpus (searchMockCorpus) + montagem da resposta por template
  data/
    mockCorpus.js        corpus sintético de documentos (o que o RAG "lê")
    tensor*.js/.json     dados de rede usados pelas telas e pelo tool-calling (não mexer)
  components/
    AssistantPanel.jsx   painel de chat do assistente (presente em todas as telas)
    ChatMessage.jsx      balão de resposta + lista de "Fontes citadas"
    CitationCard.jsx     cartão de citação (título, corpus, vigência, link para o documento)
public/docs/acordos/     documentos .docx/.pdf dos acordos de interconexão (citáveis)
scripts/gerar_acordos.py gera os .docx/.pdf acima (requer python-docx + LibreOffice)
```

## Avisos importantes

- **Todos os dados são sintéticos.** Nomes de operadoras e parceiros (Boreal, Meridiana,
  Austral, Zênite, Planalto etc.), números de SLA, ASNs e prefixos IP são fictícios.
  Não adicione nomes de empresas reais ao corpus.
- Este repositório é **standalone**: não se conecta a nenhum sistema de produção e não
  deve ser integrado a nenhum sem aprovação do mentor técnico da Vísent.
- Dúvidas sobre conteúdo real, clientes ou integrações → mentor técnico da Vísent
  (ver seção 6 do `ONBOARDING.md`).

## Integração experimental G3 — RAG local

O painel Assistente pode consultar o RAG local em FastAPI + Ollama. A API ingere o PDF `flowdesk.pdf` do projeto backend, cria embeddings BGE-M3 e gera respostas com Qwen local. As fontes mostradas pela interface são trechos recuperados com a página e o link para o PDF; isso não declara que cada trecho fundamentou diretamente a resposta.

Para iniciar API e frontend em Windows, instalar os modelos, testar uma pergunta e diagnosticar falhas, siga o [README integrado](../README.md). Rode os processos em terminais separados. O Vite encaminha as requisições ao FastAPI em `127.0.0.1:8000` e o navegador não chama Ollama diretamente.

Gráficos, alertas e outras informações das telas continuam sintéticos de demonstração. O RAG não conhece telemetria atual nem sistemas operacionais. Esta migração experimental G3 conflita com o escopo G1/G2 descrito em `AGENTS.md` e `ONBOARDING.md`; exige revisão/autorização do mentor Vísent antes de qualquer merge. Detalhes da integração estão em [`docs/integracao-rag-local.md`](docs/integracao-rag-local.md).
