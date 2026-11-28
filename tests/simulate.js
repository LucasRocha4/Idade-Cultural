"use strict";
const E = require("../js/engine.js");
const questions = require("../js/questions.js");
const CONFIG = require("../js/config.js");

const args = process.argv.slice(2);
const runs = Number(args.includes("--runs") ? args[args.indexOf("--runs") + 1] : 200);
const runStart = Number(args.includes("--run-start") ? args[args.indexOf("--run-start") + 1] : 0);
const currentYear = Number(args.includes("--year") ? args[args.indexOf("--year") + 1] : new Date().getFullYear());
const seedOffset = Number(args.includes("--seed") ? args[args.indexOf("--seed") + 1] : 20261127);
const validation = !args.includes("--calibration");
const quickYears = args.includes("--quick")
  ? [currentYear - 75, currentYear - 65, currentYear - 55, currentYear - 45, currentYear - 35, currentYear - 25, currentYear - 15, currentYear - 10]
  : null;

function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

function simulationExposure(question, birthYear, player, year) {
  const windows = E.birthWindows(question, year, CONFIG.engine);
  let nearest = Infinity;
  let inside = false;
  windows.forEach(([start, end]) => {
    const shiftedStart = start + player.shift, shiftedEnd = end + player.shift;
    if (birthYear >= shiftedStart && birthYear <= shiftedEnd) inside = true;
    const distance = birthYear < shiftedStart ? shiftedStart - birthYear : birthYear > shiftedEnd ? birthYear - shiftedEnd : 0;
    nearest = Math.min(nearest, distance);
  });
  const sideFloor = question.tipo === "C" ? .22 : .055;
  const familiarity = player.bias + (question.tipo === "C" ? .32 : -.08);
  const p = inside ? sigmoid(2.05 + familiarity) : sigmoid(2.05 + familiarity - nearest * .47);
  return Math.max(sideFloor, Math.min(.94, p));
}

function percentile(sorted, p) { return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)]; }
function median(values) { const sorted = values.slice().sort((a, b) => a - b); return percentile(sorted, .5); }
function average(values) { return values.reduce((a, b) => a + b, 0) / values.length; }

const years = E.birthDomain(currentYear, CONFIG.engine);
const selectedYears = quickYears || years;
const records = [];
const byYear = new Map();

for (const birthYear of selectedYears) {
  const yearRecords = [];
  for (let run = runStart; run < runStart + runs; run += 1) {
    const seed = seedOffset + (validation ? 1000033 : 0) + (birthYear - years[0]) * 100000 + run * 37;
    const random = E.seededRandom(seed);
    const normal = Math.sqrt(-2 * Math.log(Math.max(Number.EPSILON, random()))) * Math.cos(2 * Math.PI * random());
    const player = { shift: random() * 4 - 2, bias: normal * .4 };
    let state = E.initialize(questions, CONFIG.engine, { currentYear, random });
    while (!state.finished && state.answered.length <= CONFIG.engine.maxQuestions) {
      const q = state.currentQuestion;
      const exposure = simulationExposure(q, birthYear, player, currentYear);
      const lived = random() < exposure;
      let answer = lived && random() < .05 ? "unsure" : (lived ? "yes" : "no");
      if (answer !== "unsure" && random() < .10) answer = answer === "yes" ? "no" : "yes";
      state = E.answer(state, answer, random);
    }
    const record = { birthYear, estimate: state.result.age, trueAge: currentYear - birthYear, error: Math.abs(state.result.age - (currentYear - birthYear)), questions: state.answered.length };
    records.push(record); yearRecords.push(record);
  }
  byYear.set(birthYear, { meanError: average(yearRecords.map((r) => r.error)), medianError: median(yearRecords.map((r) => r.error)), within3: yearRecords.filter((r) => r.error <= 3).length / yearRecords.length });
  if (!quickYears) console.error("ano " + birthYear + " concluído");
}

const errors = records.map((r) => r.error), questionsUsed = records.map((r) => r.questions);
const bands = [
  [1951, 1962], [1963, 1974], [1975, 1986], [1987, 2000], [2001, currentYear - 10]
].map(([from, to]) => {
  const rows = records.filter((r) => r.birthYear >= from && r.birthYear <= to);
  return { faixa: from + "–" + to, partidas: rows.length, erroMedio: rows.length ? average(rows.map((r) => r.error)) : null, mediana: rows.length ? median(rows.map((r) => r.error)) : null, acertos3: rows.length ? rows.filter((r) => r.error <= 3).length / rows.length : null };
});

const report = {
  conjunto: validation ? "validação" : "calibração", anoAtual: currentYear, partidasPorAno: runs,
  partidas: records.length, inicio: selectedYears[0], fim: selectedYears[selectedYears.length - 1],
  erroMedio: average(errors), medianaErro: median(errors), acertos3: records.filter((r) => r.error <= 3).length / records.length,
  perguntasMedia: average(questionsUsed), perguntasP90: percentile(questionsUsed.slice().sort((a, b) => a - b), .9),
  faixas: bands, porAno: Array.from(byYear, ([ano, metrics]) => ({ ano, ...metrics }))
};
if (args.includes("--raw")) console.log(JSON.stringify(records));
else console.log(JSON.stringify(report, null, 2));
