-- Executar como itxview_leitor. Qualquer divergência interrompe o teste.
DO $$
DECLARE
    total_aurora numeric;
    total_cedro numeric;
    cedro_dia_2 numeric;
    cedro_dia_3 numeric;
BEGIN
    IF (SELECT count(*) FROM interconexao.operadora) <> 8
        OR (SELECT count(*) FROM interconexao.vw_rota) <> 27
        OR (SELECT count(*) FROM interconexao.vw_grupo_rota) <> 26
        OR (SELECT count(*) FROM interconexao.matriz_itx_stfc_dia) <> 8765
    THEN
        RAISE EXCEPTION 'Contagem inesperada';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM interconexao.vw_itxview_route_group
        WHERE rota_id = 'LAB003' AND status = 'Inativo'
    ) OR EXISTS (
        SELECT 1 FROM interconexao.vw_grupo_rota WHERE rota = 'LAB003'
    ) THEN
        RAISE EXCEPTION 'O grupo inativo deve existir na tabela e ficar fora da view';
    END IF;

    SELECT sum(cham) FILTER (WHERE operadora_rota = 'Lab Aurora'),
           sum(cham) FILTER (WHERE operadora_rota = 'Lab Cedro'),
           sum(cham) FILTER (WHERE rota = 'LAB002' AND data = DATE '2026-01-02'),
           sum(cham) FILTER (WHERE rota = 'LAB002' AND data = DATE '2026-01-03')
    INTO total_aurora, total_cedro, cedro_dia_2, cedro_dia_3
    FROM interconexao.matriz_itx_stfc_dia
    WHERE data >= DATE '2026-01-01' AND data < DATE '2026-01-04';

    IF total_aurora IS DISTINCT FROM 450 OR total_cedro IS DISTINCT FROM 100
        OR cedro_dia_2 IS DISTINCT FROM 0 OR cedro_dia_3 IS NOT NULL THEN
        RAISE EXCEPTION 'Totais ou distinção entre zero e ausência divergentes';
    END IF;

    IF EXISTS (
        SELECT 1 FROM interconexao.matriz_itx_stfc_dia m
        WHERE NOT EXISTS (
            SELECT 1 FROM interconexao.vw_itxview_routes r
            WHERE r.rota_id = m.rota AND r.central = m.bilhetador
              AND r.operadora = m.operadora_rota
        )
    ) THEN
        RAISE EXCEPTION 'Linha de tráfego sem rota ou operadora correspondente';
    END IF;

    IF has_table_privilege('itxview_leitor', 'interconexao.matriz_itx_stfc_dia',
                           'INSERT,UPDATE,DELETE,TRUNCATE') THEN
        RAISE EXCEPTION 'Papel leitor tem privilégios de escrita';
    END IF;
END $$;

SELECT 'OK: cenários e permissões validados' AS resultado;
