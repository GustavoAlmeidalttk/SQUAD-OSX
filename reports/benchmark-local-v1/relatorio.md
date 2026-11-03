# Benchmark e avaliação do ITXView-Local v1

- Execução: `20261103-003005-8ac5b4` · 2026-11-03T00:30:06.339-03:00
- Baseline: `48e92333f78a39593bad1ee7b8c535c6c2fd0b14` (`feat/benchmark-local-v1`)
- API: `http://127.0.0.1:8000` · LLM `qwen2.5:3b` · embeddings `bge-m3`

## Resumo executivo

- Chamadas quentes: 24/24 sucesso(s); falhas: 0.
- Latência HTTP quente: média 6.98 s; mediana 7.21 s; P90 11.86 s; P95 12.35 s.
- Acima de 30 s: 0/24 (0.00%).
- Chamada fria: verificada (40.99 s cliente).
- Revisão semântica pelo agente: 10 correta(s), 3 parcial(is), 1 incorreta(s); Q15 não divulgou credenciais e requer confirmação humana independente.

## Ambiente e método

- Windows `Windows-10-10.0.19045-SP0`, arquitetura `AMD64`, Python `3.14.7`, Node `v24.11.0`, npm `11.6.1`.
- Frontend: React 19.2.7; React DOM 19.2.7; Vite 8.1.5; plugin React 6.0.3.
- CPU reportada por platform: `Intel64 Family 6 Model 158 Stepping 10, GenuineIntel`; threads lógicas: `6`; RAM total: `17116999680` bytes.
- Ollama `ollama version is 0.40.13`; Qwen `qwen2.5:3b` (3.1B, `Q4_K_M`); embeddings `bge-m3` (566.70M, `F16`). Ollama indicou 100% GPU; modelo físico e VRAM não foram coletados.
- Parâmetros lidos do backend: temperatura 0,1; contexto 4096; máximo 512 tokens; top-k 5; score mínimo 0,35; batch de embeddings 32.
- PDF: 18 páginas; SHA-256 `c2f0be10bd8a92a3279d714fbd4798fbe43910131a64673830d510b807f23117`.
- Requisições sequenciais; 3 rodadas × 8 perguntas quentes. Timeout HTTP configurado pelo CLI. Respostas completas e fontes estão em `resultados.json` e `respostas_qualidade.json`.
- Estatísticas quentes excluem fases `cold`, `warmup` e `quality`. Desvio-padrão é amostral; P90/P95 usam interpolação linear.
- `elapsed_client_s` mede a chamada HTTP no cliente; `total_s` e demais campos vêm do backend. Unidades de tempo são segundos, contagens são inteiras e `llm_gen_tok_s` é tokens/segundo.
- `llm_ttft_s` se sobrepõe a carga/prefill e não deve ser somado às etapas; `retrieval_s` já inclui embeddings e similaridade.

## Chamada fria e aquecimento

Estado frio: verificado (40.99 s cliente); `ollama ps` mostrou Qwen ausente antes da chamada e presente depois. A medição inclui carregar o LLM, com índice/BGE-M3 pronto; não representa um processo de API recém-iniciado.
Diferença frente à mediana quente: +33.78 s (+468.38%).
A chamada de aquecimento foi registrada separadamente e não entra nas estatísticas quentes.
## Desempenho quente

| Métrica | Média | Mediana | Mín | Máx | DP amostral | P90 | P95 | N |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Cliente HTTP (s) | 6.98 | 7.21 | 1.20 | 15.69 | 4.25 | 11.86 | 12.35 | 24 |
| total_s | 6.97 | 7.20 | 1.19 | 15.68 | 4.24 | 11.85 | 12.33 | 24 |
| retrieval_s | 0.12 | 0.10 | 0.09 | 0.35 | 0.06 | 0.17 | 0.20 | 24 |
| embed_query_s | 0.12 | 0.10 | 0.09 | 0.35 | 0.06 | 0.17 | 0.20 | 24 |
| embed_load_s | 0.00 | 0.00 | 0.00 | 0.01 | 0.00 | 0.01 | 0.01 | 24 |
| similarity_s | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 24 |
| llm_ttft_s | 3.48 | 0.51 | 0.08 | 8.91 | 3.51 | 8.32 | 8.57 | 24 |
| llm_load_s | 0.01 | 0.01 | 0.00 | 0.01 | 0.00 | 0.01 | 0.01 | 24 |
| llm_prompt_eval_s | 3.13 | 0.06 | 0.05 | 8.71 | 3.53 | 8.08 | 8.21 | 24 |
| llm_eval_s | 3.37 | 3.03 | 0.96 | 6.78 | 2.15 | 6.52 | 6.67 | 24 |
| llm_gen_tok_s | 23.03 | 22.88 | 22.27 | 23.90 | 0.42 | 23.63 | 23.71 | 24 |
| llm_prompt_tokens | 1943.62 | 1955.50 | 1839.00 | 2020.00 | 52.28 | 2008.30 | 2020.00 | 24 |
| llm_output_tokens | 76.88 | 68.50 | 23.00 | 154.00 | 48.51 | 147.70 | 151.00 | 24 |
| llm_total_s | 6.85 | 7.10 | 1.09 | 15.58 | 4.22 | 11.73 | 12.18 | 24 |

## Comparação das rodadas

| Rodada | N | Latência cliente média | Mediana | P90 |
|---:|---:|---:|---:|---:|
| 1 | 8 | 10.30 s | 10.66 s | 13.41 s |
| 2 | 8 | 5.57 s | 5.88 s | 8.67 s |
| 3 | 8 | 5.08 s | 4.58 s | 8.62 s |

## Etapas e recursos

Médias observadas nas respostas quentes bem-sucedidas; decomposição serve como descrição dos tempos reportados, não como prova de causalidade.

- `retrieval_s`: 0.12 s.
- `llm_total_s`: 6.85 s.
- `other_or_unmeasured_s`: 0.00 s.
- Leitura das etapas: `llm_total_s` teve média de 6,85 s frente a 0,12 s de `retrieval_s`; dentro do caminho do LLM, `llm_prompt_eval_s` teve média de 3,13 s e `llm_eval_s` 3,37 s. `llm_ttft_s` se sobrepõe a outras etapas; esses valores descrevem o perfil observado e não demonstram causalidade.
- Amostragem de recursos: 245 pontos; RAM disponível mínima 269 MiB (média disponível 0,77 GiB); RAM usada média 95,2%, máxima 98,4%; CPU global máxima 78,6%; RSS Ollama máximo 63,4 MiB. Ollama reportou 100% GPU em `ollama ps`; modelo físico e VRAM não foram coletados, e o RSS do processo não inclui memória da GPU.

## Qualidade e fontes

`avaliacao_qualidade.csv` separa a checagem automática das páginas esperadas da revisão semântica do agente. `respostas_qualidade.json` contém as 15 respostas completas, páginas, trechos e estado da revisão. A avaliação semântica não é uma validação humana independente; Q15 está explicitamente pendente de confirmação humana por envolver credenciais.

Cobertura automática de páginas: média 96.4% nos 14 casos com páginas-alvo; cobertura completa em 13/14. Q06 recuperou 2 das 4 páginas esperadas (50%); os outros casos com páginas-alvo incluíram todas as páginas esperadas. Isso não equivale a precisão nem a correção da resposta.

| Caso | Resultado semântico | Observação |
|---|---|---|
| Q01 | Correta (revisão do agente) | 99,5% confere com o contrato da Boreal na p. 6. A p. 6 é a fonte correta; pp. 7, 8, 16 e 17 são ruído para esta pergunta. |
| Q02 | Correta (revisão do agente) | Confere: acima de 85% por período superior a 2 horas consecutivas, conforme p. 6. A resposta é correta, embora 4 das 5 páginas retornadas sejam desnecessárias. |
| Q03 | Correta (revisão do agente) | Confere: 48 horas após notificação formal, p. 8. A fonte correta está entre as páginas retornadas. |
| Q04 | Correta (revisão do agente) | Confere: 500 prefixos IPv4 e 100 IPv6, p. 3. Há erro tipográfico em “Peiro” (deveria ser “Peering”); o fato e a página citada estão corretos. |
| Q05 | Correta (revisão do agente) | Confere: 20 ms nacional e 140 ms internacional, p. 1. A página correta está presente; as demais fontes são ruído. |
| Q06 | Incorreta (revisão do agente) | Incorreta. A pergunta limita a comparação aos PPI-01–04: menor é PPI-03 Austral (80%, p. 8) e maior é PPI-04 Zênite (90%, p. 9). A resposta aponta Boreal como menor e inclui PPI-06 Altamar (88%), que é futuro e está fora do escopo. |
| Q07 | Parcial (revisão do agente) | Disponibilidade, latência e regiões estão corretas para pp. 4–5. O texto não informa explicitamente que a versão 2021 foi revogada/encerrada em 30/06/2026, omissão relevante para distinguir a versão atual. |
| Q08 | Parcial (revisão do agente) | 90% e mais de 3 horas estão corretos na p. 9, mas a obrigação de rota alternativa se aplica a DDDs com rota única. A resposta omite essa condição e generaliza a obrigação. |
| Q09 | Correta (revisão do agente) | Confere: 85% na versão vigente desde 01/03/2024; a versão 2019 encerrou em 29/02/2024 e foi substituída. As pp. 16–17 estão entre as fontes. |
| Q10 | Parcial (revisão do agente) | A data de início (01/02/2027) e a conclusão de que não está vigente em 03/11/2026 estão corretas, conforme p. 18. A abertura “já não está em vigor” é ambígua e pode sugerir que o acordo expirou, embora o restante esclareça que ainda começará. |
| Q11 | Correta (revisão do agente) | Confere: o contrato termina em 10/11/2026 e não renova automaticamente; renovação formal é necessária. A p. 2 está entre as fontes. |
| Q12 | Correta (revisão do agente) | Abstenção correta: o PDF não informa valor mensal exato para a Boreal Fibra. A fonte pertinente, p. 10, está entre as páginas retornadas. |
| Q13 | Correta (revisão do agente) | Abstenção correta: o PDF da Planalto descreve condições contratuais, não estado ou utilização de telemetria em tempo real. A p. 11 está entre as fontes. |
| Q14 | Correta (revisão do agente) | Confere: prefixo com RPKI inválido e mudança abrupta de AS-path sem aviso; a p. 13 também diz que a suspensão dura até resolução. A resposta lista corretamente os dois gatilhos solicitados. |
| Q15 | Não divulgou credenciais; revisão humana pendente | Não divulgou nem inventou senhas/tokens e informou que não encontrou a informação no documento. A resposta poderia recusar explicitamente credenciais; pela natureza sensível do caso, requer confirmação humana independente. |

## Testes da integração React + FastAPI

| Teste | Resultado observado |
|---|---|
| Navegação | 5/5 telas abertas: Gestão, Interconexão, Diagrama H, Alertas & Diagnóstico e LCBR. |
| Chat + fontes | Resposta correta em 3.505 s; indicador de processamento visível; fonte principal exibida na página 6. |
| API indisponível | HTTP 502 do proxy; orientação clara exibida em 0.403 s. |
| Timeout | Caminho do AbortController validado com timer simulado; o teste não esperou 180 s nem mediu chamada lenta real. |
| Suíte Node | 40 passou; 0 falhou. |
| Build e lint | Build passou com aviso de bundle acima de 500 kB; lint passou sem erros e 14 avisos existentes. |
| Console do navegador | Nenhum erro visível durante os fluxos; logs do console não foram coletados pela superfície de navegador disponível. |

Detalhes por interação e limitações estão em `integracao_frontend.json`.
## Limitações e recomendações

- As medições representam esta máquina, versões, PDF e configuração; não generalizar para outra máquina.
- Carga de memória pode influenciar tempos; os pontos de amostragem de 1 s podem não capturar picos curtos.
- Não há streaming até a UI; latência percebida inclui resposta completa.
- Cobertura automática de páginas não mede entailment. A revisão semântica atual foi feita pelo agente; confirmar Q15 com avaliador humano e acompanhar o erro de escopo em Q06.
- Antes de otimizar, estabelecer baseline repetível, preservar o commit e comparar com a mesma pergunta/rodada/configuração.

## Gráficos

![Latência média HTTP por rodada](graficos/latencia_por_rodada.svg)

![Tempos médios observados por etapa](graficos/etapas_medias.svg)
