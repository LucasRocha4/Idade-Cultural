(function () {
  "use strict";

  if (!window.AdaptiveAgeMotor || !window.QUESTIONS || !window.APP_CONFIG) return;
  const engine = AdaptiveAgeMotor;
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
    info: [
      (q) => q.categoria + ": essa resposta deixou registro.",
      (q) => q.categoria + ": anotado. Isso diz bastante.",
      (q) => "Sua resposta em " + q.categoria + " foi uma boa prova.",
      (q) => q.categoria + ": essa resposta pesa na ficha."
    ],
    streak: [
      (q) => "Mais um não em " + q.categoria + ". Estou anotando.",
      (q) => q.categoria + ": também não. Interessante.",
      (q) => "Outra resposta negativa, agora em " + q.categoria + ".",
      (q) => q.categoria + ": outro não. Isso também conta."
    ],
    confidence: [
      (q) => "Sua resposta em " + q.categoria + " reforçou o palpite.",
      (q) => q.categoria + ": a ficha está ficando convincente.",
      (q) => "Depois dessa de " + q.categoria + ", estou mais seguro.",
      (q) => q.categoria + ": mais um detalhe registrado."
    ],
    surprise: [
      (q) => "Sua resposta em " + q.categoria + " contrariou meu palpite.",
      (q) => q.categoria + ": essa eu não esperava.",
      (q) => "A resposta sobre " + q.categoria + " mudou a conta.",
      (q) => q.categoria + ": vou rever minhas suspeitas."
    ]
  };
  const answerLabels = { yes: "Vivi, sim.", no: "Não vivi.", unsure: "Não tenho certeza." };

  function updateLinks() {
    document.querySelectorAll(".pix-link").forEach((link) => { if (APP_CONFIG.pixUrl) { link.href = APP_CONFIG.pixUrl; link.hidden = false; } });
    document.querySelectorAll(".contact-link").forEach((link) => { if (APP_CONFIG.contactEmail) { link.href = "mailto:" + APP_CONFIG.contactEmail; link.hidden = false; } });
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

  function pickReaction(key, question) {
    const list = reactions[key];
    const previous = lastReaction[key];
    let index = Math.floor(Math.random() * list.length);
    if (list.length > 1 && index === previous) index = (index + 1) % list.length;
    lastReaction[key] = index;
    return list[index](question);
  }

  function expectedAnswer(question, year) {
    return engine.pVivi(question, year) >= .5 ? "yes" : "no";
  }

  function chooseReaction(entry) {
    const noStreak = state.answered.slice(-3).every((item) => item.answer === "no") && state.answered.length >= 3;
    const confidence = engine.concentration(state.posterior, state.years) >= .6;
    const peakIndex = state.posterior.indexOf(Math.max(...state.posterior));
    const question = QUESTIONS.find((q) => q.id === entry.questionId);
    if (noStreak) return pickReaction("streak", question);
    if (entry.entropyDrop > .25) return pickReaction("info", question);
    if (entry.answer !== "unsure" && expectedAnswer(question, state.years[peakIndex]) !== entry.answer) return pickReaction("surprise", question);
    if (confidence) return pickReaction("confidence", question);
    return pickReaction("info", question);
  }

  function renderQuestion(initial = false) {
    const question = state.currentQuestion;
    if (!question || state.finished) return renderResult();
    $("category").textContent = categoryNames[question.categoria] || question.categoria;
    $("question-text").textContent = question.texto;
    $("question-hint").textContent = question.dica || "";
    $("question-hint").hidden = !question.dica;
    $("back-button").disabled = state.history.length === 0;
    $("progress-fill").style.width = Math.max(5, engine.concentration(state.posterior, state.years) * 100) + "%";
    $("question-count").textContent = "Pergunta " + (state.answered.length + 1);
    $("micro-reaction").textContent = initial ? "" : (state.lastReactionText || "");
    questionView.hidden = false;
    resultView.hidden = true;
    requestAnimationFrame(() => $("question-text").focus({ preventScroll: true }));
  }

  function respond(answer) {
    initAudio(); tone(480 + (answer === "yes" ? 80 : answer === "no" ? -50 : 0));
    state = engine.answer(state, answer, Math.random);
    if (!state.finished) {
      state.lastReactionText = chooseReaction(state.answered[state.answered.length - 1]);
    }
    renderQuestion();
  }

  function factorText() {
    const decisive = state.result.decisive;
    if (!decisive) return "Não houve uma resposta conclusiva para destacar.";
    return "Você respondeu “" + answerLabels[decisive.answer] + "” a “" + decisive.question.texto + "” Essa foi a prova mais forte.";
  }

  function revealingAnswers() {
    const entries = state.answered.filter((entry) => entry.answer !== "unsure").map((entry) => {
      const question = state.questions.find((q) => q.id === entry.questionId);
      const probability = engine.pVivi(question, state.result.birthYear);
      const winning = entry.answer === "yes" ? probability : 1 - probability;
      const odds = winning / (1 - winning || Number.EPSILON);
      return { entry, question, strength: Math.abs(Math.log(odds || Number.EPSILON)) };
    }).sort((a, b) => b.strength - a.strength).slice(0, 3);
    if (!entries.length) return "Nenhuma resposta conclusiva foi registrada.";
    return entries.map(({ entry, question }) => answerLabels[entry.answer] + ": " + question.texto).join(" • ");
  }

  function comments(age) {
    if (age <= 14) return "Suas lembranças são recentes. Já deixaram pistas suficientes.";
    if (age <= 22) return "Suas referências têm endereço próprio. Eu anotei.";
    if (age <= 35) return "Suas respostas entregaram mais do que você planejava.";
    if (age <= 50) return "Você reconheceu as pistas. Eu reconheci o padrão.";
    if (age <= 62) return "Tem muita história nas suas respostas. E algumas provas.";
    return "Suas lembranças têm repertório. Minha estimativa tem recibo.";
  }

  function renderResult() {
    questionView.hidden = true;
    resultView.hidden = false;
    $("result-age").textContent = state.result.age;
    const range = $("result-range");
    range.hidden = state.result.confident;
    range.textContent = state.result.confident ? "" :
      "Faixa de confiança: entre " + state.result.ageRange.minimum + " e " + state.result.ageRange.maximum + " anos.";
    $("result-comment").textContent = comments(state.result.age);
    $("decisive-factor").textContent = factorText();
    $("revealing-answers").textContent = revealingAnswers();
    $("result-title").focus({ preventScroll: true });
    resultSound();
  }

  function start() {
    state = engine.initialize(QUESTIONS);
    state.lastReactionText = "";
    renderQuestion(true);
  }

  function goBack() {
    if (!engine.undo(state)) return;
    state.lastReactionText = "Pergunta anterior. Sua resposta saiu da ficha.";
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
  $("result-back-button").addEventListener("click", goBack);
  $("restart-button").addEventListener("click", start);
  $("answers-button").addEventListener("click", showAnswers);
  $("share-button").addEventListener("click", () => window.ShareCard.open(state.result, factorText()));
  updateLinks();
  document.querySelector(".sound-button").setAttribute("aria-pressed", String(soundEnabled));
  document.querySelector(".sound-button").setAttribute("aria-label", soundEnabled ? "Desativar sons" : "Ativar sons");
  start();
})();
