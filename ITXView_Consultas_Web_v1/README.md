# ITXView | Consultas do laboratório

Página local para consultar o PostgreSQL do pacote ITXView_PostgreSQL_v1.
Os resultados vêm do banco em execução e são dados sintéticos.

## Abrir o painel

Suba e valide o banco conforme o README do pacote PostgreSQL. Depois, extraia
este ZIP e abra o terminal na pasta que contém `servidor.py` e `index.html`.

Requisitos: Python 3.10 ou posterior, Docker acessível no mesmo terminal e
contêiner do piloto ativo. O painel usa o `psql` que já vem no contêiner.

No macOS ou Linux:

```sh
python3 servidor.py
```

No Windows, com o inicializador do Python instalado:

```powershell
py -3 servidor.py
```

Abra http://127.0.0.1:8766 no navegador **da mesma máquina**. Se o banco e o
painel estiverem no Mac mini, abra o navegador no Mac mini, inclusive quando
estiver operando via Compartilhamento de Tela. Use Ctrl+C para parar o painel.

Se a porta HTTP estiver ocupada, execute o mesmo comando com `--porta 8767` e
abra o endereço que aparecer no terminal.

## Consultas disponíveis

- Explore as quatro tabelas e duas views, com até 100 linhas por página.
- Escolha **Volume por operadora** e use 01/01/2026 a 03/01/2026. A saída
  esperada é Lab Aurora = 450 e Lab Cedro = 100.
- Escolha **Grupos de rota ativos** para visualizar a view filtrada.
- Escolha **Volume zero e ausência de registro** para comparar os dias 2 e 3
  de janeiro de 2026 na rota LAB002. O dia 2 tem volume zero. O dia 3 tem
  zero registros e volume NULL.
- Escolha **Total de registros de tráfego**. A saída esperada é 8765.
- Use **Ver SQL executado** para estudar cada consulta.

O navegador chama um servidor Python local. O servidor monta consultas de um
catálogo fixo e usa o papel `itxview_leitor` em uma transação somente de
leitura. A consulta de volume aceita datas inclusivas. `CHAM` representa
volume por convenção deste piloto. A interface usa opções e filtros. Perguntas
em linguagem natural e SQL digitado livremente ficam fora desta versão.

O nome padrão do contêiner é `itxview-pg-lab-v1-postgres-1`. Se você iniciou
outro projeto Compose, defina `ITXVIEW_CONTAINER` com o nome mostrado por
`docker ps` antes de rodar o servidor. Defina `ITXVIEW_SENHA_LEITOR` no
ambiente do servidor com o valor local de `ITXVIEW_READER_PASSWORD` do
PostgreSQL. A senha é usada pelo
cliente no contêiner e não vai para a página nem para a URL.

Se o painel abrir e a consulta retornar erro, confira se o contêiner está ativo
e se a validação do pacote PostgreSQL passa com o usuário leitor.
