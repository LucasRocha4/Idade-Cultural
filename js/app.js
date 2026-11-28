(function () {
  "use strict";

  if (!window.AgeEngine || !window.QUESTIONS || !window.APP_CONFIG) return;
  const engine = AgeEngine;
  const config = APP_CONFIG.engine;
  let state;
  let audioContext = null;
  let soundEnabled = new URLSearchParams(window.location.search).get("sound") === "1";
  const lastReaction = {};

  const $ = (id) => document.getElementById(id);
  const questionView = $("question-view");
  const resultView = $("result-view");
  const categoryNames = {
    cotidiano: "Cotidiano", tecnologia: "Tecnologia", internet: "Internet", games: "Games",
    tv: "TV e desenhos", música: "Música", gíria: "Gírias", história: "História e esporte"
  };
  const reactions = {
    info: ["Hmm, isso me ajudou muito…", "Essa lembrança acendeu um farol!", "Agora o mapa ficou mais claro.", "Boa pista. Minhas engrenagens gostaram.", "Essa resposta vale ouro!"],
    streak: ["Você é difícil de ler, hein?", "Três de três: o mistério aumenta!", "Tô folheando muitas gavetas por aqui.", "Seu tempo tem agenda própria, parece."],
    confidence: ["Estou chegando perto…", "A névoa está passando!", "Meu palpite ganhou confiança.", "A memória coletiva já está apontando."],
    surprise: ["Opa, essa me surpreendeu.", "Olha, não esperava essa lembrança!", "Essa mudou o rumo da conversa.", "Você gosta de desafiar minha bolinha, hein?"]
  };
  const answerLabels = { yes: "Sim, vivi isso", no: "Não vivi", unsure: "Não lembro bem" };

  function updateLinks() {
    document.querySelectorAll(".pix-link, #support-link").forEach((link) => link.href = APP_CONFIG.pixUrl);
    document.querySelectorAll(".contact-link").forEach((link) => { link.href = "mailto:" + APP_CONFIG.contactEmail; link.textContent = APP_CONFIG.contactEmail; });
  }

  function initAudio() {
    if (!audioContext) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio) audioContext = new Audio();
    }
    if (audioContext && audioContext.state === "suspended") audioContext.resume();
  }

  function tone(frequency = 520, duration = 0.06, offset = 0) {
    if (!soundEnabled || !audioContext) return;
    const start = audioContext.currentTime + offset;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.07, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(start); oscillator.stop(start + duration + 0.02);
  }

  function resultSound() { tone(440); tone(554, .07, .09); tone(659, .13, .18); }

  function toggleSound() {
    initAudio();
    soundEnabled = !soundEnabled;
    document.querySelector(".sound-button").setAttribute("aria-pressed", String(soundEnabled));
    document.querySelector(".sound-button").setAttribute("aria-label", soundEnabled ? "Desativar sons" : "Ativar sons");
    if (soundEnabled) tone(600);
  }

  function pickReaction(key) {
    const list = reactions[key];
    const previous = lastReaction[key];
    let index = Math.floor(Math.random() * list.length);
    if (list.length > 1 && index === previous) index = (index + 1) % list.length;
    lastReaction[key] = index;
    return list[index];
  }

  function expectedAnswer(question, year) {
    return engine.probability(question, year, state.currentYear, config) >= .5 ? "yes" : "no";
  }

  function chooseReaction(entry) {
    const noStreak = state.answered.slice(-3).every((item) => item.answer === "no") && state.answered.length >= 3;
    const confidence = engine.analyzePosterior(state.posterior, state.years).massNearPeak >= .6;
    const peakIndex = state.posterior.indexOf(Math.max(...state.posterior));
    const question = QUESTIONS.find((q) => q.id === entry.questionId);
    if (noStreak) return { text: pickReaction("streak"), mood: "thinking" };
    if (entry.entropyDrop > .25) return { text: pickReaction("info"), mood: "happy" };
    if (entry.answer !== "unsure" && expectedAnswer(question, state.years[peakIndex]) !== entry.answer) return { text: pickReaction("surprise"), mood: "surprised" };
    if (confidence) return { text: pickReaction("confidence"), mood: "happy" };
    return { text: "Sua memória está montando um quebra-cabeça…", mood: "thinking" };
  }

  function renderQuestion(initial = false) {
    const question = state.currentQuestion;
    if (!question || state.finished) return renderResult();
    $("category").textContent = categoryNames[question.categoria] || question.categoria;
    $("question-text").textContent = question.texto;
    $("question-hint").textContent = question.dica || "";
    $("question-hint").hidden = !question.dica;
    $("back-button").disabled = state.history.length === 0;
    $("progress-fill").style.width = Math.min(100, 5 + state.answered.length * 5) + "%";
    $("question-count").textContent = state.answered.length ? "Lembrança " + (state.answered.length + 1) : "Primeira lembrança";
    $("micro-reaction").textContent = initial ? "" : (state.lastReactionText || "");
    const mascot = $("mascot");
    mascot.className = "mascot mascot--" + (state.lastMood || "thinking") + " pop";
    setTimeout(() => mascot.classList.remove("pop"), 230);
    questionView.hidden = false;
    resultView.hidden = true;
    requestAnimationFrame(() => $("question-text").focus({ preventScroll: true }));
  }

  function respond(answer) {
    initAudio(); tone(480 + (answer === "yes" ? 80 : answer === "no" ? -50 : 0));
    state = engine.answer(state, answer, Math.random);
    if (!state.finished) {
      const reaction = chooseReaction(state.answered[state.answered.length - 1]);
      state.lastReactionText = reaction.text;
      state.lastMood = reaction.mood;
    }
    renderQuestion();
  }

  function factorText() {
    const decisive = state.result.decisive;
    if (!decisive) return "Sua combinação de respostas fez a diferença.";
    return "Você respondeu “" + answerLabels[decisive.answer] + "” a “" + decisive.question.texto.replace(/\?$/, "?") + "” — e essa foi a pista mais forte.";
  }

  function revealingAnswers() {
    const entries = state.answered.map((entry) => {
      const question = state.questions.find((q) => q.id === entry.questionId);
      const winning = engine.likelihood(question, entry.answer, state.result.birthYear, state.currentYear, config);
      const odds = winning / (1 - winning || Number.EPSILON);
      return { entry, question, strength: Math.abs(Math.log(odds || Number.EPSILON)) };
    }).sort((a, b) => b.strength - a.strength).slice(0, 3);
    return entries.map(({ entry, question }) => answerLabels[entry.answer] + ": " + question.texto).join(" • ");
  }

  function comments(age) {
    if (age <= 14) return "Tem memória novinha no pedaço — e já entende de nostalgia.";
    if (age <= 22) return "Você chegou a tempo de pegar telas, trends e muitas fases.";
    if (age <= 35) return "Seu catálogo vai de locadora a streaming — respeita isso!";
    if (age <= 50) return "Você viu tanta coisa mudar que quase precisa de controle remoto da vida.";
    if (age <= 62) return "Sua memória tem cheiro de papel, vinil e domingo em família.";
    return "Uma enciclopédia viva, com histórias pra muito além de qualquer algoritmo.";
  }

  function renderResult() {
    questionView.hidden = true;
    resultView.hidden = false;
    $("result-age").textContent = state.result.age;
    $("result-comment").textContent = comments(state.result.age);
    $("decisive-factor").textContent = factorText();
    $("revealing-answers").textContent = revealingAnswers();
    $("result-title").focus({ preventScroll: true });
    resultSound();
  }

  function start() {
    state = engine.initialize(QUESTIONS, config);
    state.lastReactionText = "";
    state.lastMood = "thinking";
    renderQuestion(true);
  }

  function goBack() {
    if (!engine.undo(state)) return;
    state.lastReactionText = "Voltei exatamente à pergunta anterior.";
    state.lastMood = "thinking";
    tone(350, .05);
    renderQuestion();
  }

  function showAnswers() {
    $("answers-list").replaceChildren();
    state.result.answers.forEach((entry) => {
      const li = document.createElement("li");
      const strong = document.createElement("strong");
      const small = document.createElement("small");
      strong.textContent = entry.question.texto;
      small.textContent = answerLabels[entry.answer] + (entry.question.dica ? " — " + entry.question.dica : "");
      li.append(strong, small); $("answers-list").append(li);
    });
    $("answers-dialog").showModal();
  }

  document.querySelectorAll("[data-answer]").forEach((button) => button.addEventListener("click", () => respond(button.dataset.answer)));
  document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => $(button.dataset.close).close()));
  document.querySelector(".sound-button").addEventListener("click", toggleSound);
  $("back-button").addEventListener("click", goBack);
  $("restart-button").addEventListener("click", start);
  $("answers-button").addEventListener("click", showAnswers);
  $("share-button").addEventListener("click", () => window.ShareCard.open(state.result, factorText()));
  updateLinks();
  document.querySelector(".sound-button").setAttribute("aria-pressed", String(soundEnabled));
  document.querySelector(".sound-button").setAttribute("aria-label", soundEnabled ? "Desativar sons" : "Ativar sons");
  start();
})();
