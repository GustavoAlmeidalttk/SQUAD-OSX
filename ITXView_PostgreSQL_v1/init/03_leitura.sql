BEGIN;
-- A senha é lida do ambiente do contêiner pelo psql durante a inicialização.
\getenv reader_password ITXVIEW_READER_PASSWORD
SELECT format('CREATE ROLE itxview_leitor LOGIN PASSWORD %L', :'reader_password') \gexec
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA interconexao TO itxview_leitor;
GRANT SELECT ON ALL TABLES IN SCHEMA interconexao TO itxview_leitor;
ALTER ROLE itxview_leitor SET default_transaction_read_only = on;
ALTER ROLE itxview_leitor SET statement_timeout = '5s';
COMMIT;
