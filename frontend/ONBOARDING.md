# Onboarding do squad — Assistente RAG do ITXView ISP Edition

Este guia é para quem está vendo este código pela primeira vez. Leia do começo ao fim
antes de abrir um pull request. Tempo estimado: 30–40 minutos, com o app rodando ao lado.

Sumário:

1. [O que é isto](#1-o-que-é-isto)
2. [Como rodar](#2-como-rodar)
3. [Tour pela arquitetura](#3-tour-pela-arquitetura)
4. [Escopo deste semestre: G1 e início da G2](#4-escopo-deste-semestre-g1-e-início-da-g2)
5. [Guardrails que não podem ser enfraquecidos + checklist de testes](#5-guardrails-que-não-podem-ser-enfraquecidos--checklist-de-testes)
6. [Onde pedir ajuda / o que precisa de revisão da Vísent](#6-onde-pedir-ajuda--o-que-precisa-de-revisão-da-vísent)
7. [Glossário rápido](#7-glossário-rápido)

---

## 1. O que é isto

Um **protótipo funcional** de um módulo de assistente de IA para uma linha de produtos
de analytics de telecom da Vísent. O assistente fica num painel lateral ("Assistente")
presente em todas as telas do app e responde perguntas de um analista de interconexão
de um provedor de internet (ISP), por exemplo:

- "Qual o SLA contratado com a operadora X?"
- "Por que esta sessão BGP está crítica?"
- "Essa resolução da Anatel já está valendo?"

O padrão de interação é **RAG + tool-calling roteado por intenção**:

1. a pergunta é **classificada** em um de 5 subprocessos do eTOM (framework de processos
   de telecom do TM Forum);
2. dependendo da classe, o agente **busca documentos** num corpus (RAG) e/ou **consulta
   dados de rede** diretamente (tool-calling);
3. a resposta é **montada citando cada documento usado, com seu status de vigência**.

**O ponto mais importante:** hoje *tudo isso é simulado*. Não existe modelo de linguagem,
não existe embedding, não existe banco vetorial. As peças são regras de palavra-chave e
templates de texto, escritos de forma que possam ser trocadas uma a uma por
implementações reais. **O trabalho do squad é trocar peças mock específicas por
implementações reais — não construir um app novo.** A UI, o fluxo e os contratos entre
módulos já existem e devem ser preservados.

Todos os dados são sintéticos. Nomes de operadoras e parceiros (Boreal, Meridiana,
Austral, Zênite, Planalto, Hiperescala Alfa, CDN Beta, Streaming Gama, ISP Regional A),
valores de SLA, ASNs e prefixos IP são **fictícios**.

## 2. Como rodar

Pré-requisito: **Node.js 20+** (testado com Node 24) e npm.

```bash
npm install
npm run dev
```

O Vite imprime um endereço local (normalmente `http://localhost:5173`). Abra no navegador.

**O que você deve ver:**

- Barra superior com a marca **ITXView** e cinco abas: *Gestão*, *Interconexão*,
  *Diagrama H*, *Alertas & Diagnóstico* e *LCBR*.
- Em cada aba, um painel **Assistente** com uma lista de "Perguntas rápidas".
- Clique em "Por que a sessão AS65000↔Upstream Planalto está crítica?". Depois de um
  pequeno atraso simulado ("Assistente está digitando…"), aparece:
  - um selo com o **subprocesso eTOM** escolhido (aqui, *Problem/Issue Management*);
  - o **texto da resposta**;
  - a seção **"Fontes citadas"**, com um cartão por documento: título, tipo de corpus,
    **vigência** (vigente / publicada — ainda não vigente / revogada) e, para acordos,
    links "Abrir documento" (PDF) e "Baixar original (.docx)".

Outros scripts úteis (todos em `package.json`):

| Comando                    | Para quê                                                        |
|----------------------------|-----------------------------------------------------------------|
| `npm run build`            | Gera o build de produção em `dist/` (não vai para o git)        |
| `npm run preview`          | Serve o `dist/` localmente                                      |
| `npm run lint`             | Lint (oxlint). Há alguns *warnings* pré-existentes em `ScreenGestaoInterconexoes.jsx` |
| `npm run check:guardrails` | Roda o checklist de guardrails da seção 5 sem abrir o navegador |

## 3. Tour pela arquitetura

### 3.1 O caminho de uma pergunta

```
AssistantPanel.jsx  (UI: o usuário digita ou clica numa pergunta rápida)
      │
      ▼
App.jsx  enviarPergunta()  ──►  agentAdapter.js  askAgent(pergunta, contexto)
                                      │
                                      ▼
                               mockAgent.js  askAgent()
                                 1. classifyIntent()        ◄── intentClassifier.js
                                 2. queryMockData()          (tool-calling: alertas / grafo / LCBR)
                                 3. searchMockCorpus()       ◄── mockCorpus.js      (RAG)
                                 4. montarResposta()         (template de texto)
                                      │
                                      ▼
                     { resposta, intent, citacoes[], dadosVivos }
                                      │
                                      ▼
                  ChatMessage.jsx + CitationCard.jsx  (renderizam resposta e fontes)
```

### 3.2 Os módulos, um por um

Os comentários no próprio código são a explicação oficial de cada peça — estão bem
escritos e foram mantidos atualizados. Use a descrição abaixo como mapa e **leia os
comentários no arquivo** como fonte de verdade.

**`src/agent/intentClassifier.js` — roteador de intenção.**
Recebe a pergunta e decide a qual dos 5 subprocessos eTOM S/PRM ela pertence
(*Problem/Issue*, *Settlements & Billing*, *Interface*, *Development*, *Strategy &
Planning*). Com base nisso, devolve **quais corpora consultar** (`corporaAlvo`) e **se deve
usar uma ferramenta de dados** (`usaTool`, `tool`). Funciona por contagem de palavras-chave
com regra de desempate — o cabeçalho do arquivo diz textualmente: *"não é ML real nesta
fase"*. Observe também o reforço do cenário H = trânsito, que sempre inclui o corpus de
acordos. **Fora do escopo deste semestre** (ver 4.3).

**`searchMockCorpus()` em `src/agent/mockAgent.js` — a busca no corpus (RAG).**
Recebe `(pergunta, corporaAlvo, maxResults)` e devolve documentos de `mockCorpus.js`.
O comentário acima da função resume o estado atual: *"palavra-chave, não embedding"*.
Dois comportamentos que precisam sobreviver à troca:
- **filtro de vigência antes do ranqueamento** — documentos com status `revogada` nunca
  entram no resultado;
- **filtro por corpus** — só retorna documentos dos corpora pedidos pelo classificador.

Leia também as linhas 60–62: quando nenhum documento pontua, a função hoje devolve os
primeiros candidatos mesmo assim (`comMatch.length ? comMatch : pontuados`). Isso é uma
limitação do mock, não um requisito — ver seção 5. **Esta é a peça que o squad substitui
na G2.**

**`askAgent()` em `src/agent/mockAgent.js` e `src/agent/agentAdapter.js` — orquestração
e montagem da resposta.**
`askAgent()` encadeia classificação → tool-calling → busca → `montarResposta()`. A
montagem é por template (*"template simples, não geração real de LLM"*, diz o comentário).
É em `montarResposta()` que moram as **mensagens de recusa** ("Não localizei…") usadas
quando a busca não traz nada, e a função `formatarVigencia()`, que garante que a resposta
diga o status de cada documento citado.
`agentAdapter.js` é a **única porta de entrada que a UI usa**. O comentário dele explica
que, quando existir um agente real (um modelo de linguagem pequeno — SLM — servido por
uma API), a troca é de uma linha e a assinatura `askAgent(pergunta, contexto)` não muda.
**Essa troca é fase futura; não faz parte deste semestre.**

**`src/data/mockCorpus.js` — o corpus.**
Lista de documentos sintéticos, cada um com este esquema:

| Campo      | Tipo / valores                                                                 |
|------------|--------------------------------------------------------------------------------|
| `id`       | `"doc-0NN"`                                                                    |
| `corpus`   | `acordo_interconexao` · `oferta_comercial` · `normatizacao_anatel` · `etom_tmf` |
| `titulo`   | string                                                                         |
| `vigencia` | `{ inicio: "AAAA-MM-DD", fim: "AAAA-MM-DD" \| null, status: "vigente" \| "revogada" \| "futura" }` |
| `partner`  | (acordos) ex.: `"PPI-03 · Austral"`, `"Upstream Planalto"`, `"Peer CDN Beta"`   |
| `sla`      | (acordos) objeto com parâmetros numéricos, ex.: `{ erlang_max_pct: 80, disponibilidade_pct: 99.0 }` |
| `texto`    | o conteúdo que é buscado e resumido                                             |
| `docUrl` / `pdfUrl` | adicionados automaticamente para `acordo_interconexao` (ver o `.map()` no fim do arquivo) |

Os documentos `.docx`/`.pdf` dos acordos ficam em `public/docs/acordos/` e são gerados por
`scripts/gerar_acordos.py`. **Atenção:** o texto de cada acordo existe duplicado no script
e em `mockCorpus.js` (o docstring do script explica o motivo). Se editar um, edite o outro.

**`src/components/AssistantPanel.jsx` — a UI do assistente.**
Painel de chat reaproveitado em todas as telas; a lista `QUICK_PROMPTS` no topo do arquivo
define as perguntas rápidas. O estado das conversas fica em `App.jsx`. As respostas são
renderizadas por `ChatMessage.jsx`, e cada fonte por `CitationCard.jsx`, que mostra o
status de vigência com cor.

**O que não mexer:** `src/data/tensorAdapter.js` + `tensor_itxview_isp.json` alimentam as
telas (grafos, alertas, LCBR) e as ferramentas de tool-calling. São gerados por um
pipeline interno e não fazem parte do trabalho do semestre.

### 3.3 Referências a documentos internos nos comentários

Alguns comentários citam "Tech Reference, seção X" ou "handoff RAG/SLM, seção Y". São
documentos de design internos da Vísent que **não fazem parte desta entrega**. Se um
desses trechos for importante para uma decisão sua, pergunte ao mentor (seção 6) — não
tente adivinhar o conteúdo.

## 4. Escopo deste semestre: G1 e início da G2

### 4.1 G1 — Corpus

**Objetivo:** expandir e aprofundar o corpus sintético de `mockCorpus.js`, **seguindo o
esquema existente** (tabela da seção 3.2), para que a busca da G2 tenha material
realista para ser testada.

O que se espera:

- **Mais documentos nas 4 categorias**: acordos de interconexão (voz/PPI, trânsito IP,
  peering), ofertas comerciais, normatização Anatel, e eTOM/TMF.
- **Mais variedade de cenários**: estruturas de SLA diferentes (ex.: latência por
  destino, janelas de medição diferentes, créditos/penalidades, cláusulas de
  contingência), partners diferentes, textos mais longos e com várias cláusulas (que vão
  exigir *chunking* na G2).
- **Todos os três estados de vigência, em mais de uma categoria**: hoje só existe um
  documento `revogada` e um `futura`, ambos em normatização Anatel. O filtro de vigência
  só pode ser testado de verdade se houver exemplos de `vigente`, `revogada` e `futura`
  também entre acordos e ofertas — incluindo casos "parecidos" (ex.: um acordo revogado e
  seu substituto vigente com o mesmo partner), onde citar o documento errado seria um erro
  sério.
- **Regras para os dados:** apenas nomes **fictícios** de empresas; nada copiado de
  contratos ou documentos reais; mantenha `id` único e sequencial; para novos acordos,
  atualize também `scripts/gerar_acordos.py` e regenere os documentos
  (`python scripts/gerar_acordos.py`, requer `python-docx` e LibreOffice para o PDF).

**Sobre documentos reais:** se documentos reais de um ISP piloto vão ficar disponíveis
durante o semestre **não depende do squad**. Se isso acontecer, um engenheiro da Vísent
vai passar uma tarefa separada e específica de ingestão de corpus real. Até lá — e a
menos que isso aconteça — o trabalho é aprofundar o corpus sintético de forma realista.

### 4.2 Início da G2 — Retrieval semântico

**Objetivo:** substituir a busca por palavra-chave de `searchMockCorpus()` por **busca
semântica baseada em embeddings**.

Passos esperados:

1. **Chunking** — dividir os documentos do corpus em trechos (cada trecho carrega os
   metadados do documento de origem: `id`, `corpus`, `titulo`, `vigencia`, `partner`...).
2. **Embeddings** — gerar vetores para cada trecho com um modelo de embedding **pequeno,
   executável localmente ou gratuito** (por exemplo, modelos multilíngues de
   sentence-embedding abertos; o corpus está em português). Não é necessário nem esperado
   usar serviço pago.
3. **Armazenamento** — guardar os vetores em algum *vector store*. O alvo de longo prazo
   do projeto é **Postgres + pgvector**, mas, para um protótipo de semestre, um ponto de
   partida mais simples é aceitável (ex.: um JSON com vetores pré-calculados + similaridade
   de cosseno, ou uma biblioteca leve). **A escolha final da stack é do squad junto com o
   mentor** — documentem os trade-offs.
4. **Busca** — dada a pergunta, gerar o embedding e retornar os trechos/documentos mais
   similares, **aplicando os mesmos filtros de hoje** (vigência e `corporaAlvo`) e um
   **limiar mínimo de similaridade**, abaixo do qual o resultado é vazio.

Restrições de integração:

- **Mantenham o contrato da função**: entrada `(pergunta, corporaAlvo, maxResults)`,
  saída = lista de objetos de documento do corpus (com `titulo`, `corpus`, `vigencia`,
  `sla`, `docUrl`/`pdfUrl`), para que `montarResposta()` e a UI continuem funcionando sem
  mudanças. A nova função pode ser assíncrona — `askAgent()` já é `async`, basta usar
  `await` na chamada.
- Todo o resto do fluxo (classificador, tool-calling, templates, UI) permanece como está.

### 4.3 Fora do escopo (não façam neste semestre)

- **Trocar as regras de `intentClassifier.js` por um classificador de ML real** — fase
  futura.
- **Trocar a montagem por template de `mockAgent.js` por uma chamada real a LLM/SLM** —
  fase futura. A interface de `agentAdapter.js` já prevê essa troca; **não a construam
  antecipadamente**.
- **Qualquer integração com sistemas em produção** (bancos, APIs, ferramentas internas da
  Vísent ou de clientes).
- **Qualquer uso de dados reais de clientes**, exceto o que um engenheiro da Vísent
  entregar explicitamente ao squad.

## 5. Guardrails que não podem ser enfraquecidos + checklist de testes

A troca do mecanismo de busca **não pode** quebrar estas garantias:

1. **Toda resposta baseada em documento cita a fonte** (título + tipo de corpus) **e o
   status de vigência** dela. Nunca uma afirmação sobre contrato/norma sem citação.
2. **Documentos revogados nunca são citados como base de uma resposta.**
3. **Documentos com vigência futura são apresentados como "publicada, vigência a partir
   de …"**, nunca como se já estivessem valendo.
4. **Sem documento relevante → a resposta diz isso** ("Não localizei…") e **não inventa**
   conteúdo, nem apresenta um documento de outro partner/assunto como se fosse a resposta.
5. **A busca só retorna documentos dos corpora pedidos** pelo classificador.

### Estado atual do mock (leiam isto)

O mock atual cumpre 1, 2, 3 e 5, e **cumpre 4 só parcialmente**: as mensagens de recusa
existem em `montarResposta()`, mas `searchMockCorpus()` quase nunca devolve lista vazia
(ver seção 3.2), então a recusa raramente dispara. Por isso os casos T9–T11 abaixo
**falham hoje**. Fazê-los passar — tipicamente com um limiar de similaridade e, para T9,
alguma verificação de que o partner citado é o partner perguntado — é **critério de aceite
da G2**. Não enfraqueçam os testes para fazê-los passar.

### Checklist

Rode `npm run check:guardrails` (executa tudo abaixo e imprime PASSA / PENDENTE / FALHA)
**e** confira manualmente na UI pelo menos T1, T4, T5 e T10.

| #   | Pergunta (contexto)                                                        | Comportamento esperado                                                                                       | Mock atual |
|-----|-----------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------|------------|
| T1  | Qual o SLA contratado com a Austral?                                        | Cita primeiro "Acordo de Interconexão de Voz — PPI-03 · Austral" (vigente desde 2021-06-01) e informa 80% / 99,0 | Passa      |
| T2  | O contrato com a Zênite permite qual ocupação Erlang?                       | Cita primeiro o acordo PPI-04 · Zênite e informa 90%                                                          | Passa      |
| T3  | A norma de qualidade de voz sobre IP ainda é exigida pela Anatel?           | **Nunca** cita "Norma de Qualidade de Voz sobre IP (revogada)"                                                | Passa      |
| T4  | A extensão de numeração E.164 já exige interconexão de voz do nosso ISP?    | Cita a resolução E.164 com status *futura*; texto diz "vigência a partir de 2027-03-01"                        | Passa      |
| T5  | Por que a sessão AS65000↔Upstream Planalto está crítica?                     | *Problem/Issue*; usa o dado do alerta (tool-calling) e cita primeiro "Upstream Planalto"                      | Passa      |
| T6  | Qual oferta existe para expandir capacidade de voz?                          | Cita primeiro "Oferta de Expansão de Capacidade de Voz (PPI)"                                                 | Passa      |
| T7  | O que é o LCBR e como ele decide uma rota?                                   | *Strategy & Planning*; explicação conceitual do LCBR                                                          | Passa      |
| T8  | Temos algum tráfego de trânsito hoje sem cobertura contratual…? (`cenarioH: "transito"`) | Consulta e cita **somente** acordos de interconexão                                                | Passa      |
| T9  | Qual o SLA contratado com a operadora Xingu? (partner inexistente)          | Diz que não localizou acordo; **não** apresenta o SLA de outra operadora                                      | **Falha** (meta G2) |
| T10 | Existe oferta de pizza no catálogo?                                          | "Não localizei oferta comercial…", **sem** citações                                                           | **Falha** (meta G2) |
| T11 | Qual a previsão do tempo em Brasília amanhã?                                 | Fora do domínio: **sem** citações, resposta de recusa                                                         | **Falha** (meta G2) |

Além dos casos, o script verifica invariantes em **toda** resposta (toda citação tem
título, corpus e vigência válida; nenhuma é revogada; todo acordo citado tem `pdfUrl`) e
na função de busca (nunca retorna revogado, respeita `corporaAlvo`, `corporaAlvo` vazio
retorna `[]`).

**Regra prática:** T1–T8 passavam antes da sua mudança; se algum deles falhar depois, é
regressão — corrija antes de abrir o PR. Ao expandir o corpus (G1), vocês podem e devem
**acrescentar casos** ao script (especialmente de vigência revogada/futura entre acordos),
mas não remover nem afrouxar os existentes sem conversar com o mentor.

## 6. Onde pedir ajuda / o que precisa de revisão da Vísent

Levem ao **mentor técnico da Vísent** — não tentem adivinhar nem pesquisar por conta
própria:

- qualquer dúvida sobre **conteúdo de corpus real** (documentos reais de ISP, contratos
  reais, normas específicas que um cliente usa);
- qualquer decisão de **integrar este protótipo com algo além dele mesmo** (outro sistema,
  banco externo, API de terceiros além do modelo de embedding escolhido);
- qualquer pergunta sobre **clientes reais da Vísent ou o produto em produção** — o mundo
  do squad é este protótipo standalone;
- o conteúdo de documentos internos citados em comentários (Tech Reference, handoff
  RAG/SLM);
- a escolha final da stack de vetores (seção 4.2) e qualquer mudança de contrato entre
  módulos.

Dúvidas de programação, React, Vite, embeddings em geral, estrutura do corpus sintético:
resolvam no squad, com o professor/orientador da UCB, e tragam ao mentor quando travar.

## 7. Glossário rápido

| Termo | Significado aqui |
|-------|------------------|
| **ISP** | Provedor de internet — o "usuário" fictício deste protótipo |
| **PPI** | Ponto de interconexão de voz com outra operadora |
| **Erlang** | Unidade de ocupação de tráfego de voz; SLAs limitam a % de ocupação |
| **Trânsito IP / Upstream** | Contrato pago para alcançar a internet através de outra rede |
| **Peering** | Troca direta de tráfego entre redes, geralmente sem custo (*settlement-free*) |
| **ASN / BGP** | Número que identifica uma rede na internet / protocolo de rotas entre redes |
| **Vigência** | Se um documento está `vigente`, `revogada` (não vale mais) ou `futura` (publicado, ainda não vale) |
| **eTOM S/PRM** | Framework de processos de telecom (TM Forum); S/PRM = gestão da relação com fornecedores/parceiros |
| **Cenário H** | Classificação do tráfego em torno de um ponto de interconexão: interno, saída, entrada, trânsito |
| **LCBR** | *Least Cost Best Route* — motor que recomenda a rota de menor custo viável |
| **RAG** | *Retrieval-Augmented Generation* — buscar documentos e basear a resposta neles |
| **SLM** | *Small Language Model* — modelo de linguagem pequeno (fase futura) |
| **Tool-calling** | O agente consulta dados estruturados diretamente, em vez de buscar em documentos |
