# Esquema do corpus e regras de ingestão

Fonte única da verdade no código: [`src/data/corpusSchema.js`](../src/data/corpusSchema.js).
Este documento descreve as mesmas regras para leitura humana — se mudar uma, mude a outra.

## Campos de um documento

| Campo | Tipo | Obrigatório | Regra |
|-------|------|-------------|-------|
| `id` | texto | sempre | Formato `doc-NNN` (3 ou mais dígitos), **único** no corpus. |
| `corpus` | texto | sempre | Um de: `acordo_interconexao`, `oferta_comercial`, `normatizacao_anatel`, `etom_tmf`. |
| `titulo` | texto | sempre | Não vazio. É o que aparece na citação. |
| `texto` | texto | sempre | Não vazio. É o conteúdo buscado e resumido. |
| `vigencia` | objeto | sempre | `{ inicio, fim, status }` — ver abaixo. |
| `partner` | texto | só em `acordo_interconexao` | Se presente em outro corpus, não pode ser vazio. |
| `sla` | objeto | só em `acordo_interconexao` | **Proibido** nos demais corpora. Ver abaixo. |
| `docUrl`, `pdfUrl` | texto | só em `acordo_interconexao` | Links do documento-fonte citável (`.docx` / `.pdf`). No app são preenchidos pelo `.map()` no fim de `mockCorpus.js`; num JSON externo precisam vir no registro. |

Qualquer outro campo gera **aviso** (o registro é aceito, mas é provável erro de digitação).

## Vigência

| Campo | Regra |
|-------|-------|
| `inicio` | Data real no formato `AAAA-MM-DD` (rejeita `2023-02-30`). |
| `fim` | Data real `AAAA-MM-DD` **ou `null`** (sem data final). Não pode ser omitido. Não pode ser anterior a `inicio`. O dia do `fim` ainda é vigente. |
| `status` | `vigente`, `revogada` ou `futura`. `revogada` exige `fim` preenchido. |

**Coerência status × datas.** Quando a validação recebe uma data de referência (`hoje`), o `status`
precisa bater com as datas naquele dia:

- `inicio` depois de `hoje` → `futura`
- `fim` antes de `hoje` → `revogada`
- caso contrário → `vigente`

O app (`mockCorpus.js`) valida **sem** data de referência — só a estrutura —, para não rejeitar
documentos só porque o tempo passou. A coerência é checada com data fixa em `npm run check:guardrails`
(usa `_HOJE_REFERENCIA` de `mockAgent.js`) e com a data de hoje na CLI. Na G2 o status passa a ser
**calculado** das datas, e esta regra de coerência deixa de ser necessária.

## SLA (`sla`)

Objeto com ao menos um parâmetro. Cada chave em `snake_case` minúsculo; cada valor um número finito ≥ 0.
Chaves terminadas em `_pct` devem estar entre 0 e 100.

Em uso hoje: `erlang_max_pct`, `disponibilidade_pct`, `latencia_max_ms`, `capacidade_contratada_gbps`.
Parâmetros novos (ex.: `janela_medicao_horas`) são aceitos desde que sigam essas regras. Valores que não
sejam número (objetos aninhados, texto) são rejeitados — se a G1 precisar deles, o esquema muda antes.

## O que acontece com um registro inválido

- **No app:** `mockCorpus.js` ingere o corpus ao carregar. Registro rejeitado **não entra** em
  `MOCK_CORPUS` (não é buscável nem citável), vai para `CORPUS_REJEITADOS` e é logado com
  `console.error`, com id, campo e motivo. O restante do corpus segue normal.
- **Na CLI:** `npm run ingerir:corpus -- arquivo.json` imprime o relatório, sai com código 1 se houver
  rejeitados e, com `--rejeitados saida.json`, grava os registros rejeitados com os erros.
- **Em teste/CI:** `npm run check:guardrails` falha (regressão) se qualquer documento do corpus for
  rejeitado.

Exemplo de mensagem:

```
Registro doc-102 (posição 2) rejeitado:
  - vigencia.fim: 2023-01-01 é anterior a vigencia.inicio (2024-01-01)
```

## Como adicionar documentos

1. Acrescente o registro em `src/data/mockCorpus.js`, no formato acima (nomes de operadoras **fictícios**).
2. Para acordos de interconexão, atualize também `scripts/gerar_acordos.py` e regenere os documentos.
3. Rode `npm test` e `npm run check:guardrails`. Se o registro tiver erro, a mensagem diz o campo.
