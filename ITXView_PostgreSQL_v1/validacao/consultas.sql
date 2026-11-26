-- 1. Qual foi o volume por operadora entre 1 e 3 de janeiro de 2026?
-- Esperado: Lab Aurora = 450, Lab Cedro = 100.
SELECT operadora_rota, sum(cham) AS volume
FROM interconexao.matriz_itx_stfc_dia
WHERE data >= DATE '2026-01-01' AND data < DATE '2026-01-04'
GROUP BY operadora_rota
ORDER BY operadora_rota;

-- 2. Quais dos três grupos de referência estão ativos?
-- Esperado: 1001 / LAB001 e 1002 / LAB002.
SELECT grupo_rota, rota, bilhetador
FROM interconexao.vw_grupo_rota
WHERE rota IN ('LAB001', 'LAB002', 'LAB003')
ORDER BY rota;

-- 3. Houve registro em LAB002 nos dias 2 e 3 de janeiro?
-- Esperado: dia 2 = 1 linha com volume 0; dia 3 = 0 linhas e volume NULL.
SELECT dias.dia, count(m.data) AS registros, sum(m.cham) AS volume
FROM (VALUES (DATE '2026-01-02'), (DATE '2026-01-03')) AS dias(dia)
LEFT JOIN interconexao.matriz_itx_stfc_dia m
    ON m.rota = 'LAB002' AND m.data >= dias.dia AND m.data < dias.dia + 1
GROUP BY dias.dia
ORDER BY dias.dia;
