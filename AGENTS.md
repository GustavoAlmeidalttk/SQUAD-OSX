# AGENTS.md — instruções para agente de codificação (Claude Code / Codex)

Este arquivo é para quem (ou o quê) está escrevendo código neste repositório de forma
autônoma ou semi-autônoma — não substitui o [`ONBOARDING.md`](./ONBOARDING.md), que
continua sendo a referência de arquitetura e contexto. Este arquivo existe porque
instrução escrita para estudante júnior ("deixe mais realista", "decida com o mentor")
não é precisa o suficiente para execução por agente. Aqui, toda meta é testável e toda
decisão que seria "a combinar" já está fechada.

Se há conflito entre este arquivo e o `ONBOARDING.md`, **este arquivo prevalece** para
questões de execução técnica; o `ONBOARDING.md` prevalece para contexto de produto.

## Regra zero: nunca commitar direto em `master`

Todo trabalho é feito em branch própria, com Pull Request. O repositório tem branch
protection configurada em `master`: PR obrigatório, pelo menos 1 aprovação humana antes
do merge. Não existe exceção a isso, inclusive para mudança "trivial" ou "só de texto".

## Restrições de escopo — proibições explícitas, não sugestões

**Nunca edite estes arquivos/comportamentos nesta fase (G1/G2), mesmo que pareça uma
melhoria óbvia ou um efeito colateral natural do que está sendo pedido:**

- `src/agent/intentClassifier.js` — o classificador de intenção por regra de palavra-chave
  fica como está. Trocar por classificação real é G3, não esta tarefa.
- `src/agent/mockAgent.js`, função `montarResposta()` — a síntese de resposta por
  template fica como está. Gerar resposta com um modelo de linguagem real é G3.
- `src/agent/mockAgent.js`, função `queryMockData()` e os arrays `ALERTS`/`LCBR_RECS` em
  `src/data/` — tool-calling continua sobre dado mock estático. Nunca conectar a um
  backend real, nem mesmo de teste.
- Qualquer arquivo em `public/docs/acordos/` além de regenerá-los via
  `scripts/gerar_acordos.py` com conteúdo sintético — nunca substituir por documento real.
- Nunca adicionar nome de operadora real (Claro, Embratel, Vivo, TIM, Algar, Oi,
  Telefônica ou qualquer outra) a qualquer arquivo deste repositório, em código, dado,
  comentário ou commit message. Os nomes fictícios já em uso (Boreal, Meridiana, Austral,
  Zênite, Planalto, Hiperescala Alfa, CDN Beta, Streaming Gama) são os únicos permitidos.
- Nunca integrar este repositório a qualquer sistema externo, API paga sem aprovação
  prévia, ou serviço de nuvem que exija credencial de produção.

Se a tarefa que você recebeu parece exigir tocar em algo desta lista, **pare e sinalize
no PR antes de prosseguir** — não decida sozinho que "neste caso específico" é seguro.

## G1 — expandir o corpus: critério de aceite testável

Estado atual do corpus (`src/data/mockCorpus.js`): 23 documentos — 10 acordos de
interconexão, 4 ofertas comerciais, 4 normas Anatel, 5 eTOM/TMF; 21 vigentes, 1 revogado,
1 com vigência futura.

**Meta G1, por categoria** (adicionar, não substituir os documentos existentes):

| Corpus | Hoje | Meta G1 | Observação |
|---|---|---|---|
| `acordo_interconexao` | 10 | ≥ 16 | cobrir voz, trânsito IP e peering em proporção parecida com o que já existe |
| `oferta_comercial` | 4 | ≥ 8 | variar faixa de capacidade/preço e critério de elegibilidade |
| `normatizacao_anatel` | 4 | ≥ 7 | incluir ao menos uma norma sobre numeração E.164 e uma sobre remuneração de rede |
| `etom_tmf` | 5 | ≥ 8 | cobrir os 5 subprocessos S/PRM já usados em `intentClassifier.js` |

**Cobertura de vigência — motivo para exigir mais de 1 exemplo por estado:** com apenas
1 documento revogado e 1 futuro no corpus atual, qualquer teste desses estados vale só
para aquele documento específico, não prova que a lógica generaliza. Meta:
- `vigencia.status === "revogada"`: **≥ 3** documentos, em pelo menos 2 corpora diferentes.
- `vigencia.status === "futura"`: **≥ 3** documentos, em pelo menos 2 corpora diferentes.
- Ao menos 1 documento com vigência que expira em menos de 30 dias a partir de hoje
  (caso de borda "vence em breve", hoje sem tratamento especial — não precisa criar
  tratamento especial nesta fase, só garantir que existe um documento para testar isso
  quando G2/G3 tratar o caso).

**Todo documento novo segue exatamente o schema já usado** (`corpus`, `titulo`,
`vigencia{inicio,fim,status}`, `partner`, `texto`, `sla` quando aplicável, `docUrl`,
`pdfUrl`). Rode `scripts/gerar_acordos.py` para qualquer novo acordo de interconexão que
precise de PDF/.docx citável — não crie esses arquivos à mão.

**Pronto quando:** `npm run check:guardrails` passa, as contagens acima batem, e uma
inspeção manual confirma que nenhum documento novo reusa texto/SLA de um existente com
só o nome trocado (precisa ser cenário genuinamente diferente, não cópia).

## G2 (início) — busca real: decisões já fechadas

**Contrato a preservar, sem exceção:** `searchMockCorpus(pergunta, corporaAlvo, maxResults)`
mantém exatamente essa assinatura e o mesmo formato de retorno (array dos objetos de
documento, shape idêntico ao de hoje). Todo o resto do código (`montarResposta()`,
`AssistantPanel.jsx`, `ChatMessage.jsx`, `CitationCard.jsx`) não deve precisar de
nenhuma mudança além da própria `searchMockCorpus()` — se precisar mudar mais alguma
coisa para a troca funcionar, isso é sinal de que o contrato não foi preservado; pare e
reavalie antes de continuar.

**Modelo de embedding — decisão fechada:** `@xenova/transformers` (roda localmente em
Node, sem chave de API, sem custo), modelo
`Xenova/paraphrase-multilingual-MiniLM-L12-v2` (multilíngue, cobre português,
~470MB, inferência em CPU é aceitável para o volume do corpus deste protótipo). Não
pesquisar nem avaliar outro modelo — esta escolha já está feita. Se houver um motivo
técnico forte para divergir, documentar no PR e aguardar aprovação do mentor antes de
trocar, não trocar primeiro.

**Vetor store — decisão fechada (ver também a proposta §4.6, decisão "4A"):**
PostgreSQL com extensão `pgvector`, rodando **localmente** (ex.: `docker run` com uma
imagem Postgres+pgvector, como `pgvector/pgvector:pg16`) — ambiente de desenvolvimento,
não infraestrutura de produção (sem dimensionamento, alta disponibilidade, multi-tenant
ou custo em escala — isso é G3). Não é opcional usar um store mais simples "para ganhar
tempo": a decisão de usar pgvector real, só que local, já foi tomada.

**Limiar de relevância — corrige o bug já documentado.** Hoje `searchMockCorpus()`
sempre retorna os candidatos de maior pontuação, mesmo com pontuação zero
(`comMatch.length ? comMatch : pontuados`), então a recusa "não localizei" quase nunca
dispara. A implementação real precisa de um limiar mínimo de similaridade abaixo do qual
a função retorna array vazio — e `montarResposta()`/os textos de fallback já tratam
array vazio corretamente, então nenhuma mudança adicional deveria ser necessária ali.

**Vigência calculada na hora — também já é critério de aceite do G2.** `HOJE` está
definido em `mockAgent.js` mas não é usado para nada hoje. O status de vigência
(`vigente`/`revogada`/`futura`) deve passar a ser **calculado** a partir de
`vigencia.inicio`/`vigencia.fim` comparado à data da consulta, não lido de
`vigencia.status` como campo estático. Use os documentos de borda criados no G1
(vence em breve, revogado, futuro) para testar isso.

**Pronto quando:** `npm run check:guardrails` passa incluindo os testes T9–T11 (hoje
marcados como falha conhecida — devem passar depois desta mudança), uma pergunta sem
nenhum documento relevante no corpus retorna a recusa "não localizei" (e não os
candidatos mais próximos), e uma mesma pergunta feita hoje e com uma data futura simulada
(além da vigência de um documento de teste) muda de resposta corretamente.

## G3 — antecipação opcional, mesma regra de sempre

Se o squad (ou o agente, sob supervisão do squad) tiver tempo e quiser antecipar algo da
G3 (ver proposta §4.6: classificador real, síntese por SLM real, tool-calling real), isso
é opção, não obrigação, e **sempre** passa por aprovação do mentor Vísent antes de
começar — nunca decisão unilateral do agente, mesmo que a mudança pareça pequena.

## Antes de abrir qualquer PR

1. `npm run lint`
2. `npm run check:guardrails`
3. `npm run build` (confirma que não há erro de build)
4. Descrever no PR exatamente quais dos critérios de aceite acima a mudança cobre —
   não "melhorias gerais", itens específicos e verificáveis.
