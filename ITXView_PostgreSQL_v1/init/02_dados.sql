-- Massa inteiramente fictícia. Esta carga se destina a um schema vazio.
BEGIN;
SET LOCAL search_path TO interconexao, pg_catalog;

INSERT INTO operadora (id_operadora, nome_filtro, nome_tela, cod_rn1, cod_csp)
SELECT i, 'lab_' || i,
       CASE i WHEN 1 THEN 'Lab Aurora' WHEN 2 THEN 'Lab Cedro'
              ELSE 'Lab Operadora ' || i END,
       100 + i, 20 + i
FROM generate_series(1, 8) AS g(i);

INSERT INTO vw_itxview_routes (
    central, rota_id, operadora, sigla_pitx_claro, sigla_pitx_operadora,
    codigo_eot, adnum, ativacao_real, desativacao
)
SELECT 'LAB_CENTRAL', r.rota, o.nome_tela, 'LAB-A', 'LAB-B',
       o.id_operadora, r.id, DATE '2025-12-01',
       CASE WHEN r.id = 3 THEN DATE '2025-12-31' END
FROM (
    VALUES (1, 'LAB001', 1), (2, 'LAB002', 2), (3, 'LAB003', 1)
    UNION ALL
    SELECT 100 + i, 'SIM' || lpad(i::text, 3, '0'), (i - 1) % 8 + 1
    FROM generate_series(1, 24) AS g(i)
) AS r(id, rota, operadora_id)
JOIN operadora o ON o.id_operadora = r.operadora_id;

INSERT INTO vw_itxview_route_group (
    rn1, id, status, tipo_trafego, id_rota, id_central, rota_id, central,
    numero, nome, adnum
)
SELECT o.cod_rn1, 1000 + r.adnum, CASE WHEN r.desativacao IS NULL THEN 'Ativo'
       ELSE 'Inativo' END, 'STFC', r.adnum, 1, r.rota_id, r.central,
       r.adnum, 'Grupo ' || r.rota_id, r.adnum
FROM vw_itxview_routes r JOIN operadora o ON o.nome_tela = r.operadora;

-- Fixtures com total conhecido e ausência deliberada de registro.
INSERT INTO matriz_itx_stfc_dia (
    bilhetador, data, rota, operadora_rota, status_rota, sentido_trafego,
    servico_rota, cham
)
SELECT r.central, f.dia, r.rota_id, r.operadora, 'Ativo', 'SAIDA', 'STFC', f.cham
FROM (VALUES
    (DATE '2026-01-01', 'LAB001', 100),
    (DATE '2026-01-02', 'LAB001', 150),
    (DATE '2026-01-03', 'LAB001', 200),
    (DATE '2026-01-01', 'LAB002', 100),
    (DATE '2026-01-02', 'LAB002', 0)
) AS f(dia, rota, cham)
JOIN vw_itxview_routes r ON r.rota_id = f.rota;

-- Pseudoaleatório determinístico por chave e semente textual. Não depende
-- da ordem do plano SQL e produz a mesma linha para a mesma rota e dia.
WITH amostra AS (
    SELECT r.*, DATE '2026-02-01' + g.dia AS dia,
           ('x' || substr(md5('itxview-v1:' || r.rota_id || ':' || g.dia), 1, 8))
               ::bit(32)::bigint AS sorteio
    FROM vw_itxview_routes r CROSS JOIN generate_series(0, 364) AS g(dia)
    WHERE r.rota_id LIKE 'SIM%'
)
INSERT INTO matriz_itx_stfc_dia (
    bilhetador, data, rota, operadora_rota, status_rota, sentido_trafego,
    servico_rota, cn_b, cham
)
SELECT central, dia, rota_id, operadora, 'Ativo',
       CASE WHEN sorteio % 2 = 0 THEN 'ENTRADA' ELSE 'SAIDA' END,
       'STFC', (ARRAY['11', '21', '31', '61'])[1 + (adnum % 4)::int],
       sorteio % 2501
FROM amostra;

ANALYZE matriz_itx_stfc_dia;
COMMIT;
