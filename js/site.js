(function () {
  "use strict";
  if (!window.APP_CONFIG) return;
  document.querySelectorAll(".pix-link, #support-link").forEach((link) => link.href = APP_CONFIG.pixUrl);
  document.querySelectorAll(".contact-link").forEach((link) => link.href = "mailto:" + APP_CONFIG.contactEmail);
  document.querySelectorAll(".contact-link").forEach((link) => link.textContent = APP_CONFIG.contactEmail);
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
