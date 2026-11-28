"use strict";
const assert = require("node:assert/strict");
const questions = require("../js/questions.js");

assert.ok(questions.length >= 150, "banco deve ter ao menos 150 perguntas");
assert.equal(new Set(questions.map((q) => q.id)).size, questions.length, "IDs devem ser únicos");
for (const q of questions) {
  assert.match(q.id, /^.+$/, "id obrigatório");
  assert.ok(q.categoria, q.id + ": categoria obrigatória");
  assert.ok(q.texto.length <= 90, q.id + ": texto excede 90 caracteres");
  assert.ok(Array.isArray(q.periodo) && q.periodo.length > 0, q.id + ": periodo inválido");
  q.periodo.forEach(([start, end]) => {
    assert.ok(start === "atual" || Number.isFinite(start), q.id + ": início inválido");
    assert.ok(end === "atual" || Number.isFinite(end), q.id + ": fim inválido");
    assert.ok(start === "atual" || end === "atual" || start <= end, q.id + ": período invertido");
  });
  assert.equal(q.idade.length, 2, q.id + ": idade inválida");
  assert.ok(Number.isFinite(q.inicio), q.id + ": início da janela inválido");
  assert.ok(Number.isFinite(q.fim) && q.inicio <= q.fim, q.id + ": fim da janela inválido");
  assert.equal(typeof q.revisar, "boolean", q.id + ": indicador de revisão inválido");
  assert.ok(q.idade[0] >= 1, q.id + ": idade mínima inválida");
  assert.ok(q.idade[1] === null || q.idade[1] >= q.idade[0], q.id + ": idade máxima inválida");
  assert.ok(["V", "C"].includes(q.tipo), q.id + ": tipo inválido");
  assert.ok(q.piso >= 0 && q.piso <= 1, q.id + ": piso deve ser probabilidade");
  assert.ok(q.pisoAntes >= 0 && q.pisoAntes <= 1, q.id + ": pisoAntes deve ser probabilidade");
  assert.ok(["alta", "baixa"].includes(q.confianca), q.id + ": confiança inválida");
}
console.log("✓ " + questions.length + " perguntas válidas");
console.log("✓ " + questions.filter((q) => q.confianca === "baixa").length + " perguntas de baixa confiança identificadas");
