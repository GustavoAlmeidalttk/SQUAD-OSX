// Testes do esquema e da ingestão do corpus (SCRUM-23).
// Rodar: npm test   (usa o test runner nativo do Node, sem dependências)

import { test } from "node:test";
import assert from "node:assert/strict";
import { validarRegistro, dataIsoValida, statusDerivado } from "../src/data/corpusSchema.js";
import { ingerirCorpus, formatarRejeitado } from "../src/data/ingestaoCorpus.js";

const HOJE = "2026-07-17";

const acordo = (extra = {}) => ({
  id: "doc-100",
  corpus: "acordo_interconexao",
  titulo: "Acordo de Teste — Fictícia Um",
  vigencia: { inicio: "2024-01-01", fim: null, status: "vigente" },
  partner: "Fictícia Um",
  sla: { disponibilidade_pct: 99.5, latencia_max_ms: 20 },
  texto: "Texto sintético de teste.",
  docUrl: "/docs/acordos/doc-100.docx",
  pdfUrl: "/docs/acordos/doc-100.pdf",
  ...extra,
});

const norma = (extra = {}) => ({
  id: "doc-101",
  corpus: "normatizacao_anatel",
  titulo: "Norma de Teste",
  vigencia: { inicio: "2020-01-01", fim: null, status: "vigente" },
  texto: "Texto sintético de teste.",
  ...extra,
});

const campos = (r) => r.erros.map((e) => e.campo);
const mensagemDe = (r, campo) => r.erros.find((e) => e.campo === campo)?.mensagem ?? "";

/* ---------------------------- registros válidos --------------------------- */

test("acordo válido não gera erros nem avisos", () => {
  const r = validarRegistro(acordo(), { hoje: HOJE });
  assert.deepEqual(r.erros, []);
  assert.deepEqual(r.avisos, []);
});

test("norma, oferta e eTOM válidos (sem partner/sla/urls) passam", () => {
  assert.deepEqual(validarRegistro(norma(), { hoje: HOJE }).erros, []);
  assert.deepEqual(validarRegistro(norma({ corpus: "oferta_comercial" })).erros, []);
  assert.deepEqual(validarRegistro(norma({ corpus: "etom_tmf" })).erros, []);
});

test("documento revogado (com fim) e futuro são válidos na data certa", () => {
  const revogada = norma({ vigencia: { inicio: "2015-01-01", fim: "2023-12-31", status: "revogada" } });
  const futura = norma({ vigencia: { inicio: "2027-03-01", fim: null, status: "futura" } });
  assert.deepEqual(validarRegistro(revogada, { hoje: HOJE }).erros, []);
  assert.deepEqual(validarRegistro(futura, { hoje: HOJE }).erros, []);
});

/* ------------------------------- estrutura -------------------------------- */

test("registro que não é objeto é rejeitado", () => {
  for (const ruim of [null, undefined, "texto", 42, []]) {
    assert.deepEqual(campos(validarRegistro(ruim)), ["(registro)"]);
  }
});

test("campos obrigatórios ausentes são todos apontados", () => {
  const c = campos(validarRegistro({}));
  for (const esperado of ["id", "corpus", "titulo", "texto", "vigencia"]) {
    assert.ok(c.includes(esperado), `faltou erro para ${esperado}`);
  }
});

test("id com formato inválido", () => {
  const r = validarRegistro(norma({ id: "documento-1" }));
  assert.match(mensagemDe(r, "id"), /formato inválido/);
});

test("corpus fora da lista mostra os valores permitidos", () => {
  const r = validarRegistro(norma({ corpus: "contrato" }));
  assert.match(mensagemDe(r, "corpus"), /acordo_interconexao/);
});

test("titulo e texto vazios (só espaços) são rejeitados", () => {
  const c = campos(validarRegistro(norma({ titulo: "   ", texto: "" })));
  assert.ok(c.includes("titulo") && c.includes("texto"));
});

/* -------------------------------- vigência -------------------------------- */

test("dataIsoValida rejeita formato errado e data inexistente", () => {
  assert.equal(dataIsoValida("2024-02-29"), true); // bissexto
  assert.equal(dataIsoValida("2023-02-29"), false);
  assert.equal(dataIsoValida("2023-02-30"), false);
  assert.equal(dataIsoValida("01/02/2024"), false);
  assert.equal(dataIsoValida("2024-1-5"), false);
  assert.equal(dataIsoValida(20240101), false);
});

test("vigencia.inicio inválido", () => {
  const r = validarRegistro(norma({ vigencia: { inicio: "2023-02-30", fim: null, status: "vigente" } }));
  assert.match(mensagemDe(r, "vigencia.inicio"), /data inválida/);
});

test("vigencia.fim ausente exige null explícito", () => {
  const r = validarRegistro(norma({ vigencia: { inicio: "2020-01-01", status: "vigente" } }));
  assert.match(mensagemDe(r, "vigencia.fim"), /use null/);
});

test("vigencia.fim anterior ao início", () => {
  const r = validarRegistro(
    norma({ vigencia: { inicio: "2024-01-01", fim: "2023-01-01", status: "revogada" } })
  );
  assert.match(mensagemDe(r, "vigencia.fim"), /anterior a vigencia\.inicio/);
});

test("status fora da lista", () => {
  const r = validarRegistro(norma({ vigencia: { inicio: "2020-01-01", fim: null, status: "ativo" } }));
  assert.match(mensagemDe(r, "vigencia.status"), /vigente, revogada, futura/);
});

test('status "revogada" sem fim é rejeitado mesmo sem data de referência', () => {
  const r = validarRegistro(norma({ vigencia: { inicio: "2020-01-01", fim: null, status: "revogada" } }));
  assert.match(mensagemDe(r, "vigencia.status"), /exige vigencia\.fim/);
});

test("coerência status × datas só é checada quando há data de referência", () => {
  const vencido = norma({ vigencia: { inicio: "2020-01-01", fim: "2021-01-01", status: "vigente" } });
  assert.deepEqual(validarRegistro(vencido).erros, []); // sem `hoje`: estrutura apenas
  const r = validarRegistro(vencido, { hoje: HOJE });
  assert.match(mensagemDe(r, "vigencia.status"), /incoerente.*seria "revogada"/);
});

test('"futura" com início já passado e "vigente" com início futuro são incoerentes', () => {
  const futuraErrada = norma({ vigencia: { inicio: "2020-01-01", fim: null, status: "futura" } });
  const vigenteErrada = norma({ vigencia: { inicio: "2027-03-01", fim: null, status: "vigente" } });
  assert.match(mensagemDe(validarRegistro(futuraErrada, { hoje: HOJE }), "vigencia.status"), /seria "vigente"/);
  assert.match(mensagemDe(validarRegistro(vigenteErrada, { hoje: HOJE }), "vigencia.status"), /seria "futura"/);
});

test("statusDerivado: fim é inclusivo (no dia do fim ainda é vigente)", () => {
  const v = { inicio: "2026-01-01", fim: "2026-07-17" };
  assert.equal(statusDerivado(v, "2026-07-17"), "vigente");
  assert.equal(statusDerivado(v, "2026-07-18"), "revogada");
  assert.equal(statusDerivado(v, "2025-12-31"), "futura");
});

test("data de referência inválida lança erro (bug de quem chama)", () => {
  assert.throws(() => validarRegistro(norma(), { hoje: "17/07/2026" }), /data de referência inválida/);
});

/* ------------------------------ acordos e SLA ------------------------------ */

test("acordo sem partner, sla, pdfUrl e docUrl", () => {
  const a = acordo();
  delete a.partner;
  delete a.sla;
  delete a.pdfUrl;
  delete a.docUrl;
  const c = campos(validarRegistro(a));
  for (const esperado of ["partner", "sla", "pdfUrl", "docUrl"]) {
    assert.ok(c.includes(esperado), `faltou erro para ${esperado}`);
  }
});

test("sla fora de acordo_interconexao é rejeitado", () => {
  const r = validarRegistro(norma({ sla: { disponibilidade_pct: 99 } }));
  assert.match(mensagemDe(r, "sla"), /apenas acordo_interconexao/);
});

test("sla vazio ou que não é objeto", () => {
  assert.deepEqual(campos(validarRegistro(acordo({ sla: {} }))), ["sla"]);
  assert.deepEqual(campos(validarRegistro(acordo({ sla: "99%" }))), ["sla"]);
});

test("sla com valor não numérico, negativo ou percentual > 100", () => {
  const r = validarRegistro(
    acordo({ sla: { disponibilidade_pct: "99,5%", latencia_max_ms: -1, erlang_max_pct: 120 } })
  );
  assert.ok(campos(r).includes("sla.disponibilidade_pct"));
  assert.ok(campos(r).includes("sla.latencia_max_ms"));
  assert.match(mensagemDe(r, "sla.erlang_max_pct"), /acima de 100/);
});

test("sla aceita parâmetros novos em snake_case, mas rejeita nomes fora do padrão", () => {
  assert.deepEqual(
    validarRegistro(acordo({ sla: { janela_medicao_horas: 24, credito_max_pct: 10 } })).erros,
    []
  );
  assert.deepEqual(campos(validarRegistro(acordo({ sla: { "Latência Máx": 20 } }))), ["sla.Latência Máx"]);
});

test("campo fora do esquema vira aviso, não erro", () => {
  const r = validarRegistro(norma({ vigencai: {} }));
  assert.deepEqual(r.erros, []);
  assert.equal(r.avisos[0].campo, "vigencai");
});

/* -------------------------------- ingestão -------------------------------- */

test("lote misto: aceita os válidos, rejeita os inválidos e explica por quê", () => {
  const lote = [
    acordo(),
    norma({ id: "doc-102", vigencia: { inicio: "2024-01-01", fim: "2023-01-01", status: "revogada" } }),
    norma({ id: "doc-103" }),
  ];
  const r = ingerirCorpus(lote, { hoje: HOJE });

  assert.deepEqual(r.resumo, { total: 3, aceitos: 2, rejeitados: 1 });
  assert.deepEqual(r.aceitos.map((d) => d.id), ["doc-100", "doc-103"]);
  assert.equal(r.rejeitados[0].id, "doc-102");
  assert.equal(r.rejeitados[0].posicao, 2);

  const texto = formatarRejeitado(r.rejeitados[0]);
  assert.match(texto, /doc-102 \(posição 2\) rejeitado/);
  assert.match(texto, /vigencia\.fim: 2023-01-01 é anterior a vigencia\.inicio \(2024-01-01\)/);
});

test("id duplicado: o primeiro fica, o segundo é rejeitado apontando a posição do primeiro", () => {
  const r = ingerirCorpus([norma(), norma({ titulo: "Outra norma" })]);
  assert.equal(r.aceitos.length, 1);
  assert.equal(r.rejeitados.length, 1);
  assert.match(r.rejeitados[0].erros[0].mensagem, /id duplicado.*posição 1/);
});

test("registro sem id é rejeitado e identificado pela posição", () => {
  const r = ingerirCorpus([norma({ id: undefined })]);
  assert.equal(r.rejeitados[0].id, null);
  assert.match(formatarRejeitado(r.rejeitados[0]), /na posição 1 rejeitado/);
});

test("lote vazio e entrada que não é array", () => {
  assert.deepEqual(ingerirCorpus([]).resumo, { total: 0, aceitos: 0, rejeitados: 0 });
  assert.throws(() => ingerirCorpus({ docs: [] }), /esperado um array/);
});

test("modo estrito lança com o relatório quando há rejeitados", () => {
  assert.throws(() => ingerirCorpus([norma({ corpus: "x" })], { estrito: true }), /corpus: valor inválido/);
  assert.doesNotThrow(() => ingerirCorpus([norma()], { estrito: true }));
});

test("avisos de campo desconhecido não impedem a aceitação", () => {
  const r = ingerirCorpus([norma({ extra: 1 })]);
  assert.equal(r.aceitos.length, 1);
  assert.equal(r.avisos[0].campo, "extra");
});
