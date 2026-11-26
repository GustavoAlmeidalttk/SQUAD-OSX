-- Recorte convertido dos DDLs Oracle do ITXView.

BEGIN;

CREATE SCHEMA interconexao;

CREATE TABLE interconexao.operadora (
    id_operadora numeric NOT NULL,
    nome_filtro varchar(50) NOT NULL,
    nome_tela varchar(50) NOT NULL,
    cod_rn1 numeric,
    cod_csp numeric,
    CONSTRAINT operadora_pk PRIMARY KEY (id_operadora)
);

CREATE TABLE interconexao.vw_itxview_routes (
    central varchar(128) NOT NULL,
    rota_id varchar(50) NOT NULL,
    operadora varchar(60),
    sigla_pitx_claro varchar(128),
    sigla_pitx_operadora varchar(128),
    codigo_eot numeric(10,0),
    adnum numeric(10,0),
    ativacao_real timestamp(0) without time zone,
    desativacao timestamp(0) without time zone
);

CREATE TABLE interconexao.vw_itxview_route_group (
    rn1 numeric(10,0) NOT NULL,
    id numeric(19,0) NOT NULL,
    status varchar(20) NOT NULL,
    tipo_trafego varchar(128),
    id_rota numeric(19,0) NOT NULL,
    id_central numeric(19,0) NOT NULL,
    rota_id varchar(50) NOT NULL,
    central varchar(128) NOT NULL,
    numero numeric(10,0) NOT NULL,
    nome varchar(60) NOT NULL,
    obs_rota varchar(256),
    obs_grupo varchar(1024),
    adnum numeric(10,0)
);

CREATE TABLE interconexao.matriz_itx_stfc_dia (
    bilhetador varchar(45) NOT NULL,
    data timestamp(0) without time zone NOT NULL,
    cn_b varchar(2),
    csp varchar(2),
    partetarifada varchar(2),
    tipotarifa varchar(10),
    rota varchar(10),
    servico_rota varchar(45),
    cns_rota varchar(4),
    operadora_rota varchar(45),
    pitx_claro varchar(10),
    pitx_operadora varchar(10),
    status_rota varchar(20),
    sentido_trafego varchar(15) NOT NULL,
    qtd_e1s numeric,
    cham numeric,
    co0 numeric,
    co1 numeric,
    co2 numeric,
    co3 numeric,
    dsc numeric,
    fa0 numeric,
    fa1 numeric,
    fa2 numeric,
    lo numeric,
    mm numeric,
    nr numeric,
    nr1 numeric,
    nr5 numeric,
    ok1 numeric,
    ok5 numeric,
    oko numeric,
    ou numeric,
    ou3 numeric,
    ou5 numeric,
    ou7 numeric,
    ou8 numeric,
    ouo numeric,
    ttc_fixa numeric,
    ttocfg numeric,
    cnl_a varchar(20),
    cnl_b varchar(20),
    arl_a varchar(20),
    arl_b varchar(20),
    rota_fabricante varchar(40),
    tta numeric,
    cn_a varchar(2),
    oprorigem_abr varchar(55),
    oprdestino_abr varchar(55),
    eot_a_abr varchar(10),
    eot_b_abr varchar(10),
    CHECK (octet_length(cnl_a) <= 20),
    CHECK (octet_length(cnl_b) <= 20),
    CHECK (octet_length(arl_a) <= 20),
    CHECK (octet_length(arl_b) <= 20),
    CHECK (octet_length(rota_fabricante) <= 40),
    CHECK (octet_length(cn_a) <= 2),
    CHECK (octet_length(oprorigem_abr) <= 55),
    CHECK (octet_length(oprdestino_abr) <= 55),
    CHECK (octet_length(eot_a_abr) <= 10),
    CHECK (octet_length(eot_b_abr) <= 10)
);

CREATE VIEW interconexao.vw_grupo_rota AS
SELECT tab.ID AS GRUPO_ROTA,
  tab.ROTA_ID AS ROTA,
  tab.central AS bilhetador
FROM interconexao.vw_itxview_route_group tab
WHERE tab.STATUS = 'Ativo';

CREATE VIEW interconexao.vw_rota AS
select 
CENTRAL as BILHETADOR,
ROTA_ID AS ROTA,
CODIGO_EOT AS EOT_ROTA,
SIGLA_PITX_OPERADORA AS PITX_OPERADORA,
SIGLA_PITX_CLARO AS PITX_CLARO,
ADNUM AS ADNUM,
'interconexao' as tipo
from interconexao.vw_itxview_routes;

-- Índice de apoio do piloto, sem reproduzir a configuração física Oracle.

CREATE INDEX matriz_data_idx ON interconexao.matriz_itx_stfc_dia (data);

COMMIT;
