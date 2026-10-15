// Testes dos documentos da ampliação sintética G1 (SCRUM-24).
// Rodar: npm test
// As contagens por categoria do corpus inteiro são checadas em npm run check:guardrails.

import { test } from "node:test";
import assert from "node:assert/strict";
import { DOCS_AMPLIACAO_G1 } from "../src/data/corpusAmpliacaoG1.js";
import { ingerirCorpus, formatarRelatorio } from "../src/data/ingestaoCorpus.js";

// mockCorpus.js acrescenta docUrl/pdfUrl aos acordos; aqui fazemos o mesmo.
const comUrls = DOCS_AMPLIACAO_G1.map((d) =>
  d.corpus === "acordo_interconexao"
    ? { ...d, docUrl: `/docs/acordos/${d.id}.docx`, pdfUrl: `/docs/acordos/${d.id}.pdf` }
    : d
);

test("os documentos novos passam no esquema, com status coerente em duas datas de referência", () => {
  for (const hoje of ["2026-07-17", "2026-10-14"]) {
    const r = ingerirCorpus(comUrls, { hoje });
    assert.equal(r.rejeitados.length, 0, formatarRelatorio(r));
    assert.equal(r.avisos.length, 0, formatarRelatorio(r));
  }
});

test("ids sequenciais e únicos a partir de doc-040", () => {
  const ids = DOCS_AMPLIACAO_G1.map((d) => d.id);
  const esperados = ids.map((_, i) => `doc-${String(40 + i).padStart(3, "0")}`);
  assert.equal(new Set(ids).size, ids.length, "há ids repetidos");
  assert.deepEqual([...ids].sort(), esperados);
});

test("cobre os três estados de vigência em mais de um corpus", () => {
  for (const status of ["revogada", "futura"]) {
    const docs = DOCS_AMPLIACAO_G1.filter((d) => d.vigencia.status === status);
    assert.ok(docs.length >= 3, `${status}: só ${docs.length} documento(s)`);
    assert.ok(new Set(docs.map((d) => d.corpus)).size >= 2, `${status}: precisa de 2+ corpora`);
  }
});

test("sucessão de versões: cada parceiro com versão revogada tem exatamente uma vigente, posterior", () => {
  const porParceiro = new Map();
  for (const d of DOCS_AMPLIACAO_G1.filter((x) => x.partner)) {
    porParceiro.set(d.partner, [...(porParceiro.get(d.partner) || []), d]);
  }
  let pares = 0;
  for (const [parceiro, docs] of porParceiro) {
    const revogados = docs.filter((d) => d.vigencia.status === "revogada");
    if (!revogados.length) continue;
    pares++;
    const vigentes = docs.filter((d) => d.vigencia.status === "vigente");
    assert.equal(vigentes.length, 1, `${parceiro}: esperava 1 versão vigente, achou ${vigentes.length}`);
    for (const antigo of revogados) {
      assert.ok(antigo.vigencia.fim < vigentes[0].vigencia.inicio, `${parceiro}: versão revogada termina depois do início da vigente`);
    }
  }
  assert.ok(pares >= 2, "esperava ao menos 2 pares revogado → vigente entre acordos");
});

test("há um documento vigente com data de fim definida (caso 'vence em breve')", () => {
  const comFim = DOCS_AMPLIACAO_G1.filter((d) => d.vigencia.status === "vigente" && d.vigencia.fim);
  assert.ok(comFim.length >= 1);
});

test("textos novos são realistas: ao menos 250 caracteres e nenhum duplicado", () => {
  const textos = DOCS_AMPLIACAO_G1.map((d) => d.texto);
  textos.forEach((t, i) => assert.ok(t.length >= 250, `${DOCS_AMPLIACAO_G1[i].id}: texto curto (${t.length})`));
  assert.equal(new Set(textos).size, textos.length, "há textos repetidos");
});
