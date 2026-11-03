# Benchmark local do RAG

Execute a partir da pasta `backend`:

```powershell
.\.venv\Scripts\python.exe tests\benchmark\run_benchmark.py
```

O padrão é 1 chamada fria quando `ollama ps` comprova que Qwen está descarregado, 1 chamada de aquecimento, 3 rodadas sequenciais das 8 perguntas de desempenho e as 15 perguntas de qualidade. Timeout padrão é 300 s por pergunta e pode ser ajustado, sem aceitar menos de 180 s:

```powershell
.\.venv\Scripts\python.exe tests\benchmark\run_benchmark.py --repeat 3 --warmup 1 --timeout 300
```

Os relatórios são gravados em `reports/benchmark-local-v1/`. O banco `questions.json` contém a rubrica separada; o cliente envia ao endpoint apenas a string `question`, nunca `expected_facts`, páginas esperadas ou o gabarito.

## Fases e interpretação

- `cold`: chamada P01 separada. Só é marcada verificada se `ollama ps` mostra Qwen ausente antes e presente depois. A criação do índice pode aquecer BGE-M3; por isso a chamada mede o carregamento frio do LLM, não uma API inteira recém-iniciada.
- `warmup`: chamada(s) separada(s), não incluída(s) nas estatísticas quentes.
- `hot`: três rodadas de oito perguntas, sequenciais. Apenas esta fase entra nas estatísticas quentes.
- `quality`: uma chamada por pergunta de qualidade, sem gabarito no prompt.

`elapsed_client_s` é a latência HTTP observada pelo processo benchmark. Os tempos em `timings` vêm da API e estão em segundos, exceto contadores e tokens/segundo. `llm_ttft_s` se sobrepõe a carga e prefill; não some esses valores. `retrieval_s` inclui embedding da pergunta e cálculo de similaridade. O desvio-padrão usa a fórmula amostral; percentis usam interpolação linear. Falhas HTTP, exceções e timeouts ficam nas linhas de resultado e não são retirados dos arquivos brutos.

`avaliacao_qualidade.csv` faz somente uma checagem automática de cobertura das páginas-alvo. Ela não classifica uma resposta como correta com base em palavras-chave. O campo de revisão semântica começa pendente e deve ser preenchido por um avaliador, mantendo separado o resultado de fonte/retrieval.

O script não modifica `main.py`, `ai.py`, `search.py` nem parâmetros do modelo. `benchmark.py` anterior executava perguntas/concorrência diferentes e sobrescrevia um CSV simples; este runner foi criado para guardar respostas completas, fontes, fases e estatísticas pedidas sem concorrência.
