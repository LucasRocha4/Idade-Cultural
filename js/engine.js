/* Motor bayesiano puro, sem dependências e reutilizável em navegador e Node. */
(function (root) {
  "use strict";

  const EPSILON = 1e-15;
  const windowCache = new WeakMap();
  const probabilityCache = new WeakMap();
  const likelihoodCache = new WeakMap();

  function getConfig(config) {
    return Object.assign({
      minAge: 10, maxAge: 75, minQuestions: 8, maxQuestions: 20,
      insideProbability: 0.88, defaultFutureFloor: 0.08, defaultPastFloor: 0.08,
      confidentMass: 0.75, maxStandardDeviation: 2.2,
      uncertainLikelihood: 0.15, uncertainWeakLikelihoodWeight: 0.7,
      repeatCategoryPenalty: 0.35, repeatWindowPenalty: 0.5, topCandidates: 5
    }, config || {});
  }

  function birthDomain(currentYear, config) {
    const c = getConfig(config);
    return Array.from({ length: c.maxAge - c.minAge + 1 }, (_, i) => currentYear - c.maxAge + i);
  }

  function resolvePeriod(period, currentYear) {
    return [period[0] === "atual" ? currentYear : Number(period[0]), period[1] === "atual" ? currentYear : Number(period[1])];
  }

  function mergeWindows(windows) {
    const sorted = windows.map((w) => w.slice().map(Number)).filter((w) => Number.isFinite(w[0]) && Number.isFinite(w[1])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const merged = [];
    sorted.forEach(([start, end]) => {
      const previous = merged[merged.length - 1];
      if (!previous || start > previous[1] + 1) merged.push([start, end]);
      else previous[1] = Math.max(previous[1], end);
    });
    return merged;
  }

  function birthWindows(question, currentYear, config) {
    const c = getConfig(config);
    const cacheKey = currentYear + ":" + c.minAge + ":" + c.maxAge;
    let questionCache = windowCache.get(question);
    if (questionCache && questionCache[cacheKey]) return questionCache[cacheKey];
    const domainStart = currentYear - c.maxAge;
    const domainEnd = currentYear - c.minAge;
    const [ageMin, ageMax] = question.idade;
    const periods = question.periodo || [];
    const windows = mergeWindows(periods.map((period) => {
      const [start, end] = resolvePeriod(period, currentYear);
      return [
        ageMax == null ? domainStart : start - ageMax,
        end - ageMin
      ];
    }).map(([start, end]) => [Math.max(domainStart, start), Math.min(domainEnd, end)])
      .filter(([start, end]) => start <= end));
    questionCache = questionCache || {};
    questionCache[cacheKey] = windows;
    windowCache.set(question, questionCache);
    return windows;
  }

  function windowWidth(windows) {
    return windows.reduce((sum, [start, end]) => sum + end - start + 1, 0);
  }

  function overlapRatio(a, b) {
    const union = mergeWindows(a.concat(b));
    let intersection = 0;
    let total = 0;
    a.forEach(([a1, a2]) => b.forEach(([b1, b2]) => { intersection += Math.max(0, Math.min(a2, b2) - Math.max(a1, b1) + 1); }));
    union.forEach(([s, e]) => { total += e - s + 1; });
    return total ? Math.min(1, intersection / total) : 0;
  }

  function distanceToWindow(year, windows) {
    let distance = Infinity;
    let direction = "future";
    windows.forEach(([start, end]) => {
      let d = 0;
      if (year < start) d = start - year;
      if (year > end) d = year - end;
      if (d < distance) {
        distance = d;
        direction = year < start ? "past" : "future";
      }
    });
    return { distance, direction };
  }

  function probability(question, birthYear, currentYear, config) {
    const c = getConfig(config);
    const key = [currentYear, birthYear, c.minAge, c.maxAge, c.insideProbability, c.defaultFutureFloor, c.defaultPastFloor, question.piso, question.pisoAntes].join(":");
    let cache = probabilityCache.get(question);
    if (cache && Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
    const windows = birthWindows(question, currentYear, c);
    const inside = windows.some(([start, end]) => birthYear >= start && birthYear <= end);
    if (inside) return c.insideProbability;
    const { distance, direction } = distanceToWindow(birthYear, windows);
    const floor = direction === "past"
      ? (question.pisoAntes == null ? c.defaultPastFloor : question.pisoAntes)
      : (question.piso == null ? (question.tipo === "C" ? 0.30 : c.defaultFutureFloor) : question.piso);
    const value = Math.max(floor, c.insideProbability - (c.insideProbability - floor) * distance / 8);
    cache = cache || {};
    cache[key] = value;
    probabilityCache.set(question, cache);
    return value;
  }

  function likelihood(question, answer, birthYear, currentYear, config) {
    const c = getConfig(config);
    const p = probability(question, birthYear, currentYear, c);
    if (answer === "yes") return p;
    if (answer === "no") return 1 - p;
    if (answer === "unsure") return c.uncertainWeakLikelihoodWeight * (1 - p) + c.uncertainLikelihood;
    throw new Error("Resposta inválida: " + answer);
  }

  function normalize(values) {
    const sum = values.reduce((a, b) => a + b, 0);
    if (!Number.isFinite(sum) || sum <= EPSILON) return values.map(() => 1 / values.length);
    return values.map((value) => value / sum);
  }

  function entropy(probabilities) {
    return -probabilities.reduce((sum, value) => sum + (value > EPSILON ? value * Math.log2(value) : 0), 0);
  }

  function posteriorAfter(prior, question, answer, years, currentYear, config) {
    return normalize(prior.map((value, i) => value * likelihood(question, answer, years[i], currentYear, config)));
  }

  function informationGain(prior, question, years, currentYear, config) {
    const c = getConfig(config);
    const key = [currentYear, years[0], years[years.length - 1], c.uncertainWeakLikelihoodWeight, c.uncertainLikelihood, c.insideProbability, c.defaultFutureFloor, c.defaultPastFloor, question.piso, question.pisoAntes].join(":");
    let vectorCache = likelihoodCache.get(question);
    if (!vectorCache || !vectorCache[key]) {
      const yes = years.map((year) => probability(question, year, currentYear, c));
      vectorCache = vectorCache || {};
      vectorCache[key] = [yes, yes.map((p) => 1 - p), yes.map((p) => c.uncertainWeakLikelihoodWeight * (1 - p) + c.uncertainLikelihood)];
      likelihoodCache.set(question, vectorCache);
    }
    const outcomes = vectorCache[key].map((vector) => {
      const raw = prior.map((value, i) => value * vector[i]);
      const mass = raw.reduce((a, b) => a + b, 0);
      return { mass, posterior: normalize(raw) };
    });
    const totalMass = outcomes.reduce((sum, outcome) => sum + outcome.mass, 0);
    return entropy(prior) - outcomes.reduce((sum, outcome) => sum + (outcome.mass / (totalMass || 1)) * entropy(outcome.posterior), 0);
  }

  function penalizedScore(question, recentQuestions, prior, years, currentYear, config) {
    const c = getConfig(config);
    let penalty = 1;
    const windows = birthWindows(question, currentYear, c);
    recentQuestions.slice(-2).forEach((recent) => {
      if (recent.categoria === question.categoria) penalty *= 1 - c.repeatCategoryPenalty;
      penalty *= 1 - c.repeatWindowPenalty * overlapRatio(windows, birthWindows(recent, currentYear, c));
    });
    return informationGain(prior, question, years, currentYear, c) * penalty;
  }

  function meanAndDeviation(values, years) {
    const mean = values.reduce((sum, p, i) => sum + p * years[i], 0);
    const variance = values.reduce((sum, p, i) => sum + p * (years[i] - mean) ** 2, 0);
    return { mean, deviation: Math.sqrt(variance) };
  }

  function median(probabilities, years) {
    let cumulative = 0;
    for (let i = 0; i < probabilities.length; i += 1) {
      cumulative += probabilities[i];
      if (cumulative >= 0.5) return years[i];
    }
    return years[years.length - 1];
  }

  function peakMass(probabilities, peakIndex, radius = 2) {
    let sum = 0;
    for (let i = Math.max(0, peakIndex - radius); i <= Math.min(probabilities.length - 1, peakIndex + radius); i += 1) sum += probabilities[i];
    return sum;
  }

  function peakIndices(probabilities) {
    return probabilities.map((value, i) => ({ value, i })).filter(({ value, i }) =>
      value >= (probabilities[i - 1] == null ? -Infinity : probabilities[i - 1]) &&
      value >= (probabilities[i + 1] == null ? -Infinity : probabilities[i + 1]))
      .sort((a, b) => b.value - a.value);
  }

  function isBimodal(probabilities, years) {
    const peaks = peakIndices(probabilities);
    for (let i = 0; i < peaks.length; i += 1) for (let j = i + 1; j < peaks.length; j += 1) {
      if (Math.abs(years[peaks[i].i] - years[peaks[j].i]) >= 15 &&
          peakMass(probabilities, peaks[i].i) >= 0.25 && peakMass(probabilities, peaks[j].i) >= 0.25) return true;
    }
    return false;
  }

  function analyzePosterior(probabilities, years) {
    let maxIndex = 0;
    probabilities.forEach((p, i) => { if (p > probabilities[maxIndex]) maxIndex = i; });
    return {
      peakYear: years[maxIndex],
      massNearPeak: peakMass(probabilities, maxIndex),
      deviation: meanAndDeviation(probabilities, years).deviation,
      bimodal: isBimodal(probabilities, years)
    };
  }

  function shouldStop(state, config) {
    const c = getConfig(config);
    if (state.answered.length >= c.maxQuestions) return true;
    if (state.answered.length < c.minQuestions) return false;
    const summary = analyzePosterior(state.posterior, state.years);
    return !summary.bimodal && (summary.massNearPeak >= c.confidentMass || summary.deviation <= c.maxStandardDeviation);
  }

  function seededRandom(seed) {
    let value = seed >>> 0;
    return function () {
      value += 0x6D2B79F5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function chooseNextQuestion(state, config, random = Math.random, forceTop = false) {
    const c = getConfig(config);
    const used = new Set(state.answered.map((item) => item.questionId));
    const recent = state.answered.slice(-2).map((item) => state.questions.find((q) => q.id === item.questionId)).filter(Boolean);
    let candidates = state.questions.filter((q) => !used.has(q.id));
    if (state.answered.length < 2 && !forceTop) {
      const broad = candidates.filter((q) => windowWidth(birthWindows(q, state.currentYear, c)) >= 20);
      if (broad.length) candidates = broad;
    }
    const ranked = candidates.map((question) => ({ question, score: state.answered.length < 2 ? informationGain(state.posterior, question, state.years, state.currentYear, c) : penalizedScore(question, recent, state.posterior, state.years, state.currentYear, c) }))
      .sort((a, b) => b.score - a.score || a.question.id.localeCompare(b.question.id));
    if (!ranked.length) return null;
    if (state.answered.length < 2 && !forceTop) return ranked[0].question;
    const pool = ranked.slice(0, c.topCandidates);
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))].question;
  }

  function initialize(questions, config, options = {}) {
    const currentYear = options.currentYear || new Date().getFullYear();
    const c = getConfig(config);
    const years = birthDomain(currentYear, c);
    const prior = normalize((options.prior || years.map(() => 1)).slice(0, years.length));
    const state = { config: c, questions: questions.slice(), currentYear, years, posterior: prior, answered: [], history: [], currentQuestion: null, finished: false, result: null, entropy: entropy(prior) };
    state.currentQuestion = chooseNextQuestion(state, c, options.random || Math.random);
    return state;
  }

  function scoreAnswerForResult(answer, question, resultYear, otherYears, currentYear, config) {
    const winning = likelihood(question, answer, resultYear, currentYear, config);
    const averageOther = otherYears.reduce((sum, year) => sum + likelihood(question, answer, year, currentYear, config), 0) / otherYears.length;
    return Math.log((winning + EPSILON) / (averageOther + EPSILON));
  }

  function makeResult(state) {
    const bimodal = isBimodal(state.posterior, state.years);
    const strongestPeak = peakIndices(state.posterior).sort((a, b) => peakMass(state.posterior, b.i) - peakMass(state.posterior, a.i))[0];
    const birthYear = bimodal && strongestPeak ? state.years[strongestPeak.i] : median(state.posterior, state.years);
    const otherYears = state.years.filter((year) => year !== birthYear);
    const answers = state.answered.map((entry) => {
      const question = state.questions.find((q) => q.id === entry.questionId);
      return Object.assign({}, entry, { question, score: scoreAnswerForResult(entry.answer, question, birthYear, otherYears, state.currentYear, state.config) });
    }).sort((a, b) => b.score - a.score);
    return {
      age: state.currentYear - birthYear,
      birthYear,
      decisive: answers[0] || null,
      answers: state.answered.map((entry) => Object.assign({}, entry, { question: state.questions.find((q) => q.id === entry.questionId) })),
      summary: analyzePosterior(state.posterior, state.years),
      isBimodalAtLimit: isBimodal(state.posterior, state.years)
    };
  }

  function answer(state, selectedAnswer, random = Math.random) {
    if (state.finished || !state.currentQuestion) return state;
    const question = state.currentQuestion;
    const priorSnapshot = {
      questionId: question.id,
      answer: selectedAnswer,
      posterior: state.posterior.slice(),
      answered: state.answered.slice(),
      entropy: state.entropy
    };
    state.history.push(priorSnapshot);
    state.posterior = posteriorAfter(state.posterior, question, selectedAnswer, state.years, state.currentYear, state.config);
    const newEntropy = entropy(state.posterior);
    state.answered.push({ questionId: question.id, answer: selectedAnswer, entropyDrop: Math.max(0, (state.entropy - newEntropy) / (state.entropy || 1)), posterior: state.posterior.slice() });
    state.entropy = newEntropy;
    state.finished = shouldStop(state, state.config);
    state.result = state.finished ? makeResult(state) : null;
    state.currentQuestion = state.finished ? null : chooseNextQuestion(state, state.config, random);
    return state;
  }

  function undo(state) {
    const snapshot = state.history.pop();
    if (!snapshot) return null;
    state.posterior = snapshot.posterior.slice();
    state.answered = snapshot.answered.slice();
    state.entropy = snapshot.entropy;
    state.finished = false;
    state.result = null;
    state.currentQuestion = state.questions.find((q) => q.id === snapshot.questionId) || null;
    return snapshot;
  }

  const api = {
    birthDomain, birthWindows, windowWidth, overlapRatio, probability, likelihood,
    normalize, entropy, posteriorAfter, informationGain, penalizedScore, median,
    analyzePosterior, shouldStop, seededRandom, chooseNextQuestion, initialize, answer,
    undo, makeResult
  };
  root.AgeEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
