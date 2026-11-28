/* Motor adaptativo bayesiano, sem dependências e executado localmente. */
(function (root) {
  "use strict";

  const CONSTANTS = Object.freeze({
    minimumBirthYearOffset: 85,
    maximumBirthYearOffset: 8,
    minimumQuestions: 8,
    maximumQuestions: 25,
    stoppingMass: 0.8,
    stoppingWindowYears: 3,
    topCandidates: 3,
    broadWindowYears: 8,
    ageTooYoung: 7,
    ageTooOld: 50,
    pVivi: 0.92,
    pTooYoung: 0.04,
    pTooOld: 0.15
  });

  function birthDomain(currentYear = new Date().getFullYear()) {
    const first = currentYear - CONSTANTS.minimumBirthYearOffset;
    const last = currentYear - CONSTANTS.maximumBirthYearOffset;
    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  }

  function pVivi(question, birthYear) {
    const ageAtEnd = question.fim - birthYear;
    const ageAtStart = question.inicio - birthYear;
    if (ageAtEnd < CONSTANTS.ageTooYoung) return CONSTANTS.pTooYoung;
    if (ageAtStart > CONSTANTS.ageTooOld) return CONSTANTS.pTooOld;
    return CONSTANTS.pVivi;
  }

  function normalize(values) {
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!Number.isFinite(total) || total <= 0) throw new Error("Não foi possível normalizar a distribuição.");
    return values.map((value) => value / total);
  }

  function entropy(distribution) {
    return -distribution.reduce((sum, probability) =>
      sum + (probability > 0 ? probability * Math.log2(probability) : 0), 0);
  }

  function updatePosterior(prior, question, answer, years) {
    if (!["yes", "no", "unsure"].includes(answer)) throw new Error("Resposta inválida: " + answer);
    if (answer === "unsure") return prior.slice();
    return normalize(prior.map((probability, index) => {
      const likelihood = pVivi(question, years[index]);
      return probability * (answer === "yes" ? likelihood : 1 - likelihood);
    }));
  }

  function expectedEntropy(prior, question, years) {
    const yesMass = prior.reduce((sum, probability, index) =>
      sum + probability * pVivi(question, years[index]), 0);
    const yes = updatePosterior(prior, question, "yes", years);
    const no = updatePosterior(prior, question, "no", years);
    return yesMass * entropy(yes) + (1 - yesMass) * entropy(no);
  }

  function concentration(distribution, years, width = CONSTANTS.stoppingWindowYears) {
    let best = 0;
    for (let start = 0; start <= distribution.length - width; start += 1) {
      let mass = 0;
      for (let offset = 0; offset < width; offset += 1) mass += distribution[start + offset];
      best = Math.max(best, mass);
    }
    return best;
  }

  function isConfident(state) {
    return concentration(state.posterior, state.years) >= CONSTANTS.stoppingMass;
  }

  function shouldStop(state) {
    if (state.answered.length >= CONSTANTS.maximumQuestions) return true;
    return state.answered.length >= CONSTANTS.minimumQuestions && isConfident(state);
  }

  function chooseNextQuestion(state, random = Math.random) {
    const used = new Set(state.answered.map((entry) => entry.questionId));
    let candidates = state.questions.filter((question) => !used.has(question.id));
    if (state.answered.length < 2) {
      const broad = candidates.filter((question) =>
        question.fim - question.inicio >= CONSTANTS.broadWindowYears);
      const balanced = broad.filter((question) => {
        const yesMass = state.posterior.reduce((sum, probability, index) =>
          sum + probability * pVivi(question, state.years[index]), 0);
        return yesMass >= 0.35 && yesMass <= 0.65;
      });
      if (balanced.length) candidates = balanced;
      else if (broad.length) candidates = broad;
    }
    const ranked = candidates.map((question) => ({
      question,
      expected: expectedEntropy(state.posterior, question, state.years)
    })).sort((left, right) => left.expected - right.expected || left.question.id.localeCompare(right.question.id));
    if (!ranked.length) return null;
    const top = ranked.slice(0, CONSTANTS.topCandidates);
    return top[Math.min(top.length - 1, Math.floor(random() * top.length))].question;
  }

  function weightedMedian(distribution, years, quantile = 0.5) {
    let cumulative = 0;
    for (let index = 0; index < distribution.length; index += 1) {
      cumulative += distribution[index];
      if (cumulative >= quantile) return years[index];
    }
    return years[years.length - 1];
  }

  function makeResult(state) {
    const birthYear = weightedMedian(state.posterior, state.years);
    const age = state.currentYear - birthYear;
    const answers = state.answered.map((entry) => ({
      ...entry,
      question: state.questions.find((question) => question.id === entry.questionId)
    }));
    const decisive = answers.filter((entry) => entry.answer !== "unsure").sort((left, right) => {
      const strength = (entry) => {
        const probability = pVivi(entry.question, birthYear);
        const likelihood = entry.answer === "yes" ? probability : 1 - probability;
        return Math.abs(Math.log(likelihood / (1 - likelihood || Number.EPSILON)));
      };
      return strength(right) - strength(left);
    })[0] || null;
    const lowBirthYear = weightedMedian(state.posterior, state.years, 0.1);
    const highBirthYear = weightedMedian(state.posterior, state.years, 0.9);
    return {
      age,
      birthYear,
      decisive,
      answers,
      confident: isConfident(state),
      confidence: concentration(state.posterior, state.years),
      ageRange: {
        minimum: state.currentYear - highBirthYear,
        maximum: state.currentYear - lowBirthYear
      }
    };
  }

  function initialize(questions, options = {}) {
    const currentYear = options.currentYear || new Date().getFullYear();
    const years = birthDomain(currentYear);
    const state = {
      questions: questions.slice(),
      currentYear,
      years,
      posterior: years.map(() => 1 / years.length),
      answered: [],
      history: [],
      currentQuestion: null,
      finished: false,
      result: null
    };
    state.currentQuestion = chooseNextQuestion(state, options.random || Math.random);
    if (!state.currentQuestion) throw new Error("O banco não contém perguntas disponíveis.");
    return state;
  }

  function answer(state, selectedAnswer, random = Math.random) {
    if (state.finished || !state.currentQuestion) return state;
    const question = state.currentQuestion;
    state.history.push({
      questionId: question.id,
      posterior: state.posterior.slice(),
      answered: state.answered.slice()
    });
    const previousEntropy = entropy(state.posterior);
    state.posterior = updatePosterior(state.posterior, question, selectedAnswer, state.years);
    state.answered.push({
      questionId: question.id,
      answer: selectedAnswer,
      posterior: state.posterior.slice(),
      entropyDrop: (previousEntropy - entropy(state.posterior)) / (previousEntropy || 1)
    });
    state.finished = shouldStop(state);
    state.result = state.finished ? makeResult(state) : null;
    state.currentQuestion = state.finished ? null : chooseNextQuestion(state, random);
    if (!state.finished && !state.currentQuestion) {
      state.finished = true;
      state.result = makeResult(state);
    }
    return state;
  }

  function undo(state) {
    const snapshot = state.history.pop();
    if (!snapshot) return null;
    state.posterior = snapshot.posterior.slice();
    state.answered = snapshot.answered.slice();
    state.finished = false;
    state.result = null;
    state.currentQuestion = state.questions.find((question) => question.id === snapshot.questionId) || null;
    return snapshot;
  }

  const api = {
    CONSTANTS, birthDomain, pVivi, normalize, entropy, updatePosterior,
    expectedEntropy, concentration, isConfident, shouldStop, chooseNextQuestion,
    weightedMedian, makeResult, initialize, answer, undo
  };
  root.AdaptiveAgeMotor = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
