"use strict";
const assert = require("node:assert/strict");
const E = require("../js/engine.js");
const questions = require("../js/questions.js");
const config = require("../js/config.js").engine;

function check(name, fn) {
  try { fn(); console.log("✓ " + name); }
  catch (error) { console.error("✗ " + name); throw error; }
}

check("normalização preserva uma distribuição", () => {
  const result = E.normalize([2, 3, 5]);
  assert.equal(Number(result.reduce((a, b) => a + b, 0).toFixed(12)), 1);
  assert.deepEqual(result, [0.2, 0.3, 0.5]);
});

check("janela nasce a partir de período e idade", () => {
  const q = { periodo: [[1992, 1998]], idade: [8, 20] };
  assert.deepEqual(E.birthWindows(q, 2026, { minAge: 10, maxAge: 75 }), [[1972, 1990]]);
});

check("idade máxima nula usa o início do domínio", () => {
  const q = { periodo: [[1994, 1994]], idade: [6, null] };
  assert.deepEqual(E.birthWindows(q, 2026, { minAge: 10, maxAge: 75 }), [[1951, 1988]]);
});

check("pisos interno, posterior-cultural e anterior são aplicados", () => {
  const q = { periodo: [[2000, 2004]], idade: [10, 20], tipo: "C", piso: 0.3, pisoAntes: 0.06 };
  assert.equal(E.probability(q, 1990, 2026), 0.88);
  assert.equal(E.probability(q, 2008, 2026), 0.3);
  assert.equal(E.probability(q, 1960, 2026), 0.06);
});

check("posterior soma 1 após cada tipo de resposta", () => {
  const q = { periodo: [[2000, 2004]], idade: [10, 20], tipo: "V", piso: 0.08, pisoAntes: 0.08 };
  const years = E.birthDomain(2026, {});
  for (const answer of ["yes", "no", "unsure"]) {
    const p = E.posteriorAfter(years.map(() => 1 / years.length), q, answer, years, 2026, {});
    assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  }
});

check("parada exige mínimo e respeita confiança", () => {
  const years = [1990, 1991, 1992, 1993, 1994, 1995];
  const base = { years, answered: Array(8).fill({}), posterior: [0.01, 0.01, 0.96, 0.01, 0.005, 0.005] };
  assert.equal(E.shouldStop(base, { minQuestions: 8, maxQuestions: 20 }), true);
  assert.equal(E.shouldStop({ ...base, answered: Array(7).fill({}) }, { minQuestions: 8, maxQuestions: 20 }), false);
});

check("desfazer restaura exatamente pergunta, respostas e posterior", () => {
  const questions = [
    { id: "a", categoria: "tv", periodo: [[1990, 1995]], idade: [5, 15], tipo: "V" },
    { id: "b", categoria: "games", periodo: [[2000, 2010]], idade: [8, 25], tipo: "V" },
    { id: "c", categoria: "música", periodo: [[1980, 2000]], idade: [10, 40], tipo: "C" }
  ];
  let state = E.initialize(questions, { minQuestions: 1, maxQuestions: 2 }, { currentYear: 2026, random: () => 0 });
  const before = { posterior: state.posterior.slice(), questionId: state.currentQuestion.id };
  state = E.answer(state, "yes", () => 0);
  E.undo(state);
  assert.equal(state.currentQuestion.id, before.questionId);
  assert.deepEqual(state.posterior, before.posterior);
  assert.equal(state.answered.length, 0);
});

check("primeiras perguntas são sorteadas entre candidatas amplas e informativas", () => {
  const first = E.initialize(questions, config, { currentYear: 2026, random: () => 0 });
  const other = E.initialize(questions, config, { currentYear: 2026, random: () => 0.999 });
  assert.notEqual(first.currentQuestion.id, other.currentQuestion.id);

  for (const state of [first, other]) {
    assert.ok(E.windowWidth(E.birthWindows(state.currentQuestion, 2026, config)) >= 20);
  }

  const secondFirst = E.answer(first, "yes", () => 0);
  const firstId = secondFirst.answered[0].questionId;
  const secondId = secondFirst.currentQuestion.id;
  const secondOther = E.chooseNextQuestion(secondFirst, config, () => 0.999);
  assert.notEqual(secondId, secondOther.id);
  assert.notEqual(firstId, secondId);
  assert.notEqual(firstId, secondOther.id);
  assert.ok(E.windowWidth(E.birthWindows(secondOther, 2026, config)) >= 20);
});

check("partidas completas variam sem repetir perguntas e continuam reproduzíveis por semente", () => {
  function play(seed) {
    const random = E.seededRandom(seed);
    const state = E.initialize(questions, config, { currentYear: 2026, random });
    while (!state.finished) E.answer(state, "yes", random);
    return state.answered.map((entry) => entry.questionId);
  }

  const sequences = Array.from({ length: 20 }, (_, i) => play(i + 1));
  assert.deepEqual(play(1), sequences[0]);
  assert.ok(new Set(sequences.map((sequence) => sequence[0])).size >= 4);
  for (const sequence of sequences) {
    assert.equal(new Set(sequence).size, sequence.length);
    assert.ok(sequence.length >= config.minQuestions && sequence.length <= config.maxQuestions);
  }
});

check("categoria repetida recebe penalidade", () => {
  const q = { id: "new", categoria: "tv", periodo: [[1990, 1995]], idade: [5, 15], tipo: "V" };
  const old = { id: "old", categoria: "tv", periodo: [[1970, 1975]], idade: [5, 15], tipo: "V" };
  const years = E.birthDomain(2026, {}), prior = years.map(() => 1 / years.length);
  const plain = E.penalizedScore(q, [], prior, years, 2026, {});
  const penalized = E.penalizedScore(q, [old], prior, years, 2026, {});
  assert.ok(penalized < plain);
});

check("janela sobreposta recebe penalidade adicional", () => {
  const q = { id: "new", categoria: "games", periodo: [[1990, 1995]], idade: [5, 15], tipo: "V" };
  const old = { id: "old", categoria: "tv", periodo: [[1988, 1996]], idade: [5, 15], tipo: "V" };
  const years = E.birthDomain(2026, {}), prior = years.map(() => 1 / years.length);
  assert.ok(E.penalizedScore(q, [old], prior, years, 2026, {}) < E.penalizedScore(q, [], prior, years, 2026, {}));
});

check("distribuição bimodal continua até o teto", () => {
  const years = Array.from({ length: 31 }, (_, i) => 1970 + i);
  const posterior = years.map(() => 0.001);
  posterior[2] = 0.35;
  posterior[27] = 0.35;
  const normalized = E.normalize(posterior);
  const state = { years, posterior: normalized, answered: Array(8).fill({}) };
  assert.equal(E.analyzePosterior(normalized, years).bimodal, true);
  assert.equal(E.shouldStop(state, { minQuestions: 8, maxQuestions: 20 }), false);
  state.answered = Array(20).fill({});
  assert.equal(E.shouldStop(state, { minQuestions: 8, maxQuestions: 20 }), true);
});

console.log("Testes unitários concluídos.");
