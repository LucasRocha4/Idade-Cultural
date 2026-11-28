"use strict";
const fs = require("node:fs");
const path = require("node:path");
const folder = process.argv[2];
if (!folder) throw new Error("Uso: node tests/aggregate-simulation.js <pasta-com-jsons>");
const records = fs.readdirSync(folder).filter((name) => name.endsWith(".json")).flatMap((name) => JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")));
if (!records.length) throw new Error("Nenhum registro encontrado.");
function avg(values) { return values.reduce((a, b) => a + b, 0) / values.length; }
function percentile(values, p) { const s = values.slice().sort((a, b) => a - b); return s[Math.max(0, Math.min(s.length - 1, Math.ceil(s.length * p) - 1))]; }
const years = [...new Set(records.map((r) => r.birthYear))].sort((a, b) => a - b);
const byBand = [[1951, 1962], [1963, 1974], [1975, 1986], [1987, 2000], [2001, years[years.length - 1]]].map(([from, to]) => {
  const rows = records.filter((r) => r.birthYear >= from && r.birthYear <= to);
  return { faixa: from + "–" + to, partidas: rows.length, erroMedio: avg(rows.map((r) => r.error)), medianaErro: percentile(rows.map((r) => r.error), .5), acertos3: rows.filter((r) => r.error <= 3).length / rows.length };
});
const report = {
  conjunto: "validação", partidas: records.length, partidasPorAno: Object.fromEntries(years.map((year) => [year, records.filter((r) => r.birthYear === year).length])),
  erroMedio: avg(records.map((r) => r.error)), medianaErro: percentile(records.map((r) => r.error), .5),
  acertos3: records.filter((r) => r.error <= 3).length / records.length,
  perguntasMedia: avg(records.map((r) => r.questions)), perguntasP90: percentile(records.map((r) => r.questions), .9),
  faixas: byBand,
  observacao: "Gerador logístico independente, 10% de troca, 5% de incerteza entre itens vividos, deslocamento e viés individuais; sementes separadas da calibração."
};
console.log(JSON.stringify(report, null, 2));
