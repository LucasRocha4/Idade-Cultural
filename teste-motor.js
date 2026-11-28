"use strict";

const assert = require("node:assert/strict");
const motor = require("./js/motor.js");
const questions = require("./js/questions.js");

function seededRandom(seed) {
  let value = seed >>> 0;
  return function () {
    value += 0x6D2B79F5;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function median(values) {
  const sorted = values.slice().sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function summarize(records) {
  return {
    erroMedio: records.reduce((sum, record) => sum + record.error, 0) / records.length,
    erroMediano: median(records.map((record) => record.error)),
    acertosAte3: records.filter((record) => record.error <= 3).length / records.length * 100,
    perguntasMedia: records.reduce((sum, record) => sum + record.questions, 0) / records.length
  };
}

function play(birthYear, noisy, seed, currentYear) {
  const random = seededRandom(seed);
  let state = motor.initialize(questions, { currentYear, random });
  while (!state.finished) {
    const expected = motor.pVivi(state.currentQuestion, birthYear) > 0.5 ? "yes" : "no";
    let response = expected;
    if (noisy) {
      if (random() < 0.15) response = "unsure";
      else if (random() < 0.10) response = expected === "yes" ? "no" : "yes";
    }
    state = motor.answer(state, response, random);
  }
  assert.equal(new Set(state.answered.map((entry) => entry.questionId)).size, state.answered.length);
  const trueAge = currentYear - birthYear;
  return {
    birthYear,
    questions: state.answered.length,
    age: state.result.age,
    error: Math.abs(state.result.age - trueAge)
  };
}

const currentYear = new Date().getFullYear();
const sample = motor.initialize(questions, { currentYear, random: () => 0 });
const initialQuestionId = sample.currentQuestion.id;
const initialPosterior = sample.posterior.slice();
const initialAnswered = sample.answered.slice();
const sampleQuestion = sample.currentQuestion;
assert.equal(motor.pVivi(sampleQuestion, sampleQuestion.fim + 1), motor.CONSTANTS.pTooYoung);
assert.ok(motor.updatePosterior(sample.posterior, sampleQuestion, "no", sample.years).every((value) => value > 0));
assert.deepEqual(motor.updatePosterior(sample.posterior, sampleQuestion, "unsure", sample.years), sample.posterior);
assert.equal(motor.makeResult({
  ...sample,
  answered: [{ questionId: sampleQuestion.id, answer: "unsure" }]
}).decisive, null);
motor.answer(sample, "yes", () => 0);
motor.undo(sample);
assert.equal(sample.currentQuestion.id, initialQuestionId);
assert.deepEqual(sample.posterior, initialPosterior);
assert.deepEqual(sample.answered, initialAnswered);

const ideal = [];
const noisy = [];
for (let birthYear = 1955; birthYear <= 2012; birthYear += 1) {
  ideal.push(play(birthYear, false, 20261128 + birthYear, currentYear));
  noisy.push(play(birthYear, true, 20261128 + birthYear * 17, currentYear));
}

const idealSummary = summarize(ideal);
const noisySummary = summarize(noisy);
assert.ok(ideal.every((record) => record.questions >= motor.CONSTANTS.minimumQuestions));
assert.ok(ideal.every((record) => record.questions <= motor.CONSTANTS.maximumQuestions));
assert.ok(noisy.every((record) => record.questions >= motor.CONSTANTS.minimumQuestions));
assert.ok(noisy.every((record) => record.questions <= motor.CONSTANTS.maximumQuestions));

console.log("Simulação do motor adaptativo (" + currentYear + "; anos de nascimento 1955–2012)");
console.log("Tipo | Partidas | Erro médio | Erro mediano | Acertos ±3 anos | Perguntas médias");
for (const [label, records, summary] of [
  ["Ideal", ideal, idealSummary],
  ["Ruidoso", noisy, noisySummary]
]) {
  console.log([
    label,
    records.length,
    summary.erroMedio.toFixed(2),
    summary.erroMediano.toFixed(2),
    summary.acertosAte3.toFixed(1) + "%",
    summary.perguntasMedia.toFixed(2)
  ].join(" | "));
}

if (idealSummary.erroMediano > 3) {
  console.error("ATENÇÃO: erro mediano ideal acima de 3 anos; revise as janelas ou os parâmetros.");
  process.exitCode = 1;
}
