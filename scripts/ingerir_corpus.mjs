// ingerir_corpus.mjs — valida um arquivo JSON de corpus contra o esquema (SCRUM-23).
//
// Uso:
//   npm run ingerir:corpus -- caminho/do/corpus.json
//   npm run ingerir:corpus -- corpus.json --hoje 2026-10-14 --rejeitados rejeitados.json
//
// O arquivo deve conter um array JSON de registros no esquema de
// docs/esquema-corpus.md. Registros inválidos são rejeitados com mensagem
// explícita; os demais são aceitos. Não escreve nada no corpus do app — é a
// checagem que uma ingestão (sintética ou real) deve passar antes de entrar.
//
// Códigos de saída: 0 = tudo aceito · 1 = há rejeitados · 2 = erro de uso/leitura.

import { readFileSync, writeFileSync } from "node:fs";
import { ingerirCorpus, formatarRelatorio } from "../src/data/ingestaoCorpus.js";
import { dataIsoValida } from "../src/data/corpusSchema.js";

function dataLocalDeHoje() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function uso(mensagem) {
  if (mensagem) console.error(`Erro: ${mensagem}\n`);
  console.error(
    "Uso: node scripts/ingerir_corpus.mjs <arquivo.json> [--hoje AAAA-MM-DD] [--rejeitados saida.json]"
  );
  process.exit(2);
}

const args = process.argv.slice(2);
let arquivo = null;
let hoje = dataLocalDeHoje();
let saidaRejeitados = null;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--hoje") hoje = args[++i];
  else if (a === "--rejeitados") saidaRejeitados = args[++i];
  else if (a.startsWith("--")) uso(`opção desconhecida: ${a}`);
  else if (arquivo === null) arquivo = a;
  else uso(`argumento inesperado: ${a}`);
}

if (!arquivo) uso("informe o arquivo JSON do corpus");
if (!dataIsoValida(hoje)) uso(`--hoje inválido: "${hoje}" (use AAAA-MM-DD)`);

let registros;
try {
  registros = JSON.parse(readFileSync(arquivo, "utf8"));
} catch (e) {
  uso(`não foi possível ler/interpretar "${arquivo}": ${e.message}`);
}
if (!Array.isArray(registros)) uso("o JSON deve ser um array de registros");

const resultado = ingerirCorpus(registros, { hoje });
console.log(`Data de referência da vigência: ${hoje}\n`);
console.log(formatarRelatorio(resultado));

if (saidaRejeitados && resultado.rejeitados.length) {
  writeFileSync(saidaRejeitados, JSON.stringify(resultado.rejeitados, null, 2) + "\n", "utf8");
  console.log(`\nRejeitados gravados em ${saidaRejeitados}`);
}

process.exit(resultado.rejeitados.length ? 1 : 0);
