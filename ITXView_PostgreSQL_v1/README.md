# ITXView PostgreSQL v1

Banco sintético de laboratório para a equipe Católica ITXView (UCB). O pacote
funciona de forma independente do frontend, do backend FastAPI, do Ollama e do
RAG documental. O recorte usa quatro tabelas e duas views dos DDLs recebidos.

## Subir o banco

Pré-requisitos: Docker com Compose v2. Extraia o ZIP e abra um terminal na pasta
que contém `compose.yaml`. Execute cada etapa separadamente e pare se houver erro.

Copie `.env.example` para `.env` e substitua os dois marcadores por senhas locais
distintas. O Compose exige `ITXVIEW_ADMIN_PASSWORD` e
`ITXVIEW_READER_PASSWORD` antes de iniciar. O arquivo `.env` fica fora do Git.
Para um volume já inicializado, mantenha as senhas vigentes ou altere os papéis
no próprio banco antes de trocar as variáveis. O Compose não redefine senhas
em volumes existentes.

```sh
cp .env.example .env
# Edite .env com as senhas escolhidas antes do próximo comando.
```

```sh
docker compose -p itxview-pg-lab-v1 up -d --wait
```

```sh
docker compose -p itxview-pg-lab-v1 exec -T postgres sh -c 'PGPASSWORD="$ITXVIEW_READER_PASSWORD" psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U itxview_leitor -d itxview_lab -f /validacao/assert.sql'
```

A saída esperada é `OK: cenários e permissões validados`. Para rodar as três
consultas de referência:

```sh
docker compose -p itxview-pg-lab-v1 exec -T postgres sh -c 'PGPASSWORD="$ITXVIEW_READER_PASSWORD" psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U itxview_leitor -d itxview_lab -f /validacao/consultas.sql'
```

Os scripts de inicialização rodam apenas quando o volume está vazio. Para
encerrar preservando os dados, use `docker compose -p itxview-pg-lab-v1 down`.
Para criar outra instância vazia sem apagar a primeira, escolha outro nome
em `-p` e, se necessário, outra porta via variável `ITXVIEW_PORT`.

## Carga alternativa quando a pasta de inicialização está vazia

No Mac mini com Colima, o contêiner chegou ao estado `healthy`, mas
`/docker-entrypoint-initdb.d` apareceu vazio. O PostgreSQL subiu sem o
schema e sem o usuário leitor. O erro `role "itxview_leitor" does not exist`
foi o primeiro sinal. Confira a pasta antes de aplicar a carga alternativa.
Use um terminal Bash ou Zsh com acesso ao Docker Compose, na pasta do pacote.

```sh
echo "=== ITX-PG-03A: CONFERIR PASTA DE INICIALIZACAO ==="
docker compose -p itxview-pg-lab-v1 exec -T postgres \
  ls -l /docker-entrypoint-initdb.d &&
  echo "=== ITX-PG-03A CONCLUIDA ==="
```

Se a pasta aparecer vazia, use o bloco abaixo. Ele confere os arquivos locais e
recusa a carga se o schema ou o usuário leitor já existirem. A carga usa o
volume existente e executa os três scripts em uma única transação.

```sh
bash -e -o pipefail -c '
echo "=== ITX-PG-03B: CARREGAR O BANCO PELO TERMINAL ==="

echo
echo "=== CONFERIR ARQUIVOS E ESTADO DO BANCO ==="
for arquivo in init/01_schema.sql init/02_dados.sql init/03_leitura.sql; do
  if [ ! -r "$arquivo" ] || [ ! -s "$arquivo" ]; then
    echo "Arquivo ausente, vazio ou ilegivel: $arquivo"
    exit 1
  fi
done

ESTADO="$(docker compose -p itxview-pg-lab-v1 exec -T postgres \
  psql -XAt -v ON_ERROR_STOP=1 -U itxview_admin -d itxview_lab \
  -c "SELECT to_regnamespace(\$\$interconexao\$\$) IS NULL
             AND NOT EXISTS (SELECT FROM pg_roles
                             WHERE rolname = \$\$itxview_leitor\$\$);")"
if [ "$ESTADO" != t ]; then
  echo "O schema ou o usuario leitor ja existe. Pare e confira o banco."
  exit 1
fi

echo
echo "=== APLICAR CARGA EM UMA TRANSACAO ==="
sed -E "/^[[:space:]]*(BEGIN|COMMIT);[[:space:]]*\$/d" \
  init/01_schema.sql init/02_dados.sql init/03_leitura.sql |
  docker compose -p itxview-pg-lab-v1 exec -T postgres \
    psql -X -q -v ON_ERROR_STOP=1 --single-transaction \
      -U itxview_admin -d itxview_lab -f -

echo
echo "=== ITX-PG-03B CONCLUIDA ==="
'
```

Valide pelo terminal também. O comando lê os arquivos no computador, mesmo
se a pasta `/validacao` estiver vazia dentro do contêiner.

```sh
bash -e -o pipefail -c '
echo "=== ITX-PG-03C: VALIDAR A MASSA E AS CONSULTAS ==="

cat validacao/assert.sql validacao/consultas.sql |
  docker compose -p itxview-pg-lab-v1 exec -T \
    postgres sh -c 'PGPASSWORD="$ITXVIEW_READER_PASSWORD" exec psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U itxview_leitor -d itxview_lab -f -'

echo
echo "=== ITX-PG-03C CONCLUIDA ==="
'
```

A saída deve incluir `OK: cenários e permissões validados` e os totais 450
para Lab Aurora e 100 para Lab Cedro.

## Conectar o backend local

Use estes valores no mecanismo de configuração adotado pela equipe:

| Parâmetro | Valor de demonstração |
|---|---|
| Host (backend na mesma máquina, fora do Docker) | `127.0.0.1` |
| Porta | `55432` por padrão |
| Banco | `itxview_lab` |
| Schema | `interconexao` |
| Usuário | `itxview_leitor` |
| Senha | valor local de `ITXVIEW_READER_PASSWORD`, também configurado como `PGPASSWORD` no backend |

O Compose publica a porta apenas na interface local. Se o backend estiver em um
contêiner na mesma rede do banco, use o serviço `postgres` e a porta `5432`.
As senhas são locais, exclusivas deste laboratório. O usuário leitor
tem SELECT no recorte, sem privilégios de escrita nas tabelas, e tempo limite
de 5 s por comando. Use nomes qualificados, como
`interconexao.matriz_itx_stfc_dia`.

No primeiro teste com FastAPI, execute uma das consultas de referência e
compare os resultados com o gabarito antes de pedir que o Qwen interprete os
dados. Registre separadamente a duração do SQL e a duração da geração.

Com o cliente `psql` instalado no computador, você também pode conferir a
conexão pela porta publicada. Digite a senha de demonstração quando solicitada.
Se o cliente estiver fora do `PATH`, use o caminho completo do executável.

```sh
PGCONNECT_TIMEOUT=5 psql -X -W -v ON_ERROR_STOP=1 \
  -h 127.0.0.1 -p 55432 -U itxview_leitor -d itxview_lab \
  -c 'SELECT current_user AS usuario, current_database() AS banco,
             count(*) AS registros
      FROM interconexao.matriz_itx_stfc_dia;'
```

A linha esperada é `itxview_leitor | itxview_lab | 8765`.

## Conteúdo e gabarito

- 8 operadoras fictícias e 27 rotas.
- 27 grupos, dos quais 26 aparecem em `vw_grupo_rota`. O grupo de `LAB003`
  fica fora da view pelo filtro original de status.
- 8.765 registros de tráfego diário. São 5 registros de referência e 8.760
  registros gerados deterministicamente para 24 rotas em 365 dias, a partir de
  01/02/2026. A semente textual fixa é `itxview-v1`.
- A janela de 01 a 03/01/2026 tem gabarito fixo: 450 para Lab Aurora e 100
  para Lab Cedro. Em `LAB002`, 02/01 tem volume zero e 03/01 não tem registro.

A carga adota `CHAM` como volume sintético para os exercícios. Isso é uma
convenção didática. Os demais contadores e campos opcionais não usados no
piloto podem ficar nulos. Não há dados de clientes, indicadores homologados ou
conteúdo dos documentos de interconexão nesta massa.

## Origem e adaptação

| Objeto no schema `interconexao` | Tipo |
|---|---|
| `operadora` | Tabela de cadastro |
| `vw_itxview_routes` | Tabela de rotas, conforme o DDL original |
| `vw_itxview_route_group` | Tabela de grupos, conforme o DDL original |
| `matriz_itx_stfc_dia` | Tabela de tráfego diário |
| `vw_rota` | View de rotas |
| `vw_grupo_rota` | View que expõe os grupos ativos |

A conversão preserva as colunas do recorte, a chave primária de operadora,
os campos obrigatórios e as consultas das duas views. Converte `NUMBER` para
`numeric`, `DATE` Oracle para `timestamp(0)` sem fuso e `VARCHAR2` para
`varchar`. Nos campos originalmente limitados em bytes, aplica também uma
verificação em bytes na codificação do PostgreSQL. Os identificadores foram
normalizados para minúsculas. O particionamento e as opções físicas Oracle
ficaram fora do piloto. Há um índice local por data para apoiar os exercícios.

Os vínculos entre rotas e linhas de tráfego são mantidos pela carga e conferidos
no teste. O recorte não inventa chaves estrangeiras ausentes nos DDLs. O arquivo
recebido com nome de views materializadas era idêntico ao de views comuns,
portanto nenhuma view materializada integra o pacote.

Arquivos de origem, sem cópias no ZIP:

- `DDL_Tabelas_ITXView.sql`, SHA-256 `98aa22aa531d4f18ce1df24b543ff67470e0391cfb655818a7945882e62a60fa`.
- `DDL_Views_ITXView.sql`, SHA-256 `320a607e94783d518c8451e0159fcc55b9d9edbb7b7f5daa8105a24d8eb1f6ad`.

## O que foi validado

Os scripts SQL foram executados em duas instâncias limpas do motor PostgreSQL
via PGlite. As cargas foram idênticas. A validação confirmou o gabarito, a
consistência entre tráfego e rotas e o bloqueio de UPDATE para o papel leitor.
No ABELHAZ LAB, o contêiner PostgreSQL 16 subiu via Compose. A carga pelo
terminal e as consultas de referência passaram no Mac mini. Após desligar,
religar e iniciar o contêiner, o cliente `psql` no macOS autenticou pela porta
`55432` e consultou os mesmos 8.765 registros.
