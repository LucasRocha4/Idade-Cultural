(function () {
  "use strict";
  if (!window.APP_CONFIG) return;
  document.querySelectorAll(".pix-link").forEach((link) => { if (APP_CONFIG.pixUrl) { link.href = APP_CONFIG.pixUrl; link.hidden = false; } });
  document.querySelectorAll(".contact-link").forEach((link) => {
    if (APP_CONFIG.contactEmail) {
      const target = link.matches("a") ? link : link.querySelector(".contact-email");
      target.href = "mailto:" + APP_CONFIG.contactEmail;
      link.hidden = false;
    }
  });
  const button = document.getElementById("landing-sound");
  const start = document.getElementById("start-button");
  if (button && start) button.addEventListener("click", () => {
    const enabled = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute("aria-label", enabled ? "Desativar sons" : "Ativar sons");
    start.href = enabled ? "jogo.html?sound=1" : "jogo.html";
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (enabled && Audio) {
      const context = new Audio(), oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.frequency.value = 560; gain.gain.setValueAtTime(.07, context.currentTime); gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + .08);
      oscillator.connect(gain).connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + .09);
      oscillator.onended = () => context.close();
    }
  });
})();
