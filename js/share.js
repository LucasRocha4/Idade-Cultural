(function () {
  "use strict";

  const dialog = document.getElementById("share-dialog");
  if (!dialog) return;
  let result, factor, format = "feed", blob;

  function roundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r); ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r); ctx.closePath();
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text).split(/\s+/), lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
    });
    if (line) lines.push(line);
    const visible = maxLines ? lines.slice(0, maxLines) : lines;
    visible.forEach((value, i) => {
      let output = value;
      if (i === visible.length - 1 && lines.length > visible.length) output = output.replace(/\.?$/, "…");
      ctx.fillText(output, x, y + i * lineHeight);
    });
    return y + visible.length * lineHeight;
  }

  function buildQr(canvas) {
    if (!window.QRCode) return null;
    const holder = document.createElement("div"); holder.style.position = "fixed"; holder.style.left = "-10000px";
    document.body.append(holder);
    try {
      const qr = new QRCode(holder, { text: APP_CONFIG.shortUrl, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M });
      const source = holder.querySelector("canvas");
      if (source) canvas.getContext("2d").drawImage(source, 0, 0, 180, 180);
      holder.remove(); return qr;
    } catch (_) { holder.remove(); return null; }
  }

  async function renderCard() {
    const width = format === "stories" ? APP_CONFIG.share.storiesWidth : APP_CONFIG.share.feedWidth;
    const height = format === "stories" ? APP_CONFIG.share.storiesHeight : APP_CONFIG.share.feedHeight;
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#fff8e9"); gradient.addColorStop(.6, "#fff1ce"); gradient.addColorStop(1, "#f1c36c");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(219,107,44,.13)";
    for (let i = 0; i < 12; i += 1) { ctx.beginPath(); ctx.arc((i * 193) % width, 90 + (i * 227) % height, 55, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#fffdf5"; roundedRect(ctx, 60, 70, width - 120, height - 140, 48); ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#a94319"; ctx.font = "800 28px Trebuchet MS, sans-serif"; ctx.fillText("ADIVINHO SUA IDADE", width / 2, 150);
    ctx.fillStyle = "#28251f"; ctx.font = "800 54px Trebuchet MS, sans-serif"; ctx.fillText("Eu tenho", width / 2, 270);
    ctx.fillStyle = "#db6b2c"; ctx.font = "900 210px Georgia, serif"; ctx.fillText(String(result.age), width / 2, 480);
    ctx.fillStyle = "#28251f"; ctx.font = "800 50px Trebuchet MS, sans-serif"; ctx.fillText("anos, segundo o jogo!", width / 2, 545);
    const boxY = height > 1500 ? 670 : 620;
    ctx.fillStyle = "#f7ecd7"; roundedRect(ctx, 110, boxY, width - 220, height > 1500 ? 350 : 260, 26); ctx.fill();
    ctx.textAlign = "left"; ctx.fillStyle = "#a94319"; ctx.font = "800 24px Trebuchet MS, sans-serif"; ctx.fillText("FATOR DECISIVO", 155, boxY + 65);
    ctx.fillStyle = "#28251f"; ctx.font = "700 30px Trebuchet MS, sans-serif";
    wrapText(ctx, factor, 155, boxY + 120, width - 310, 42, height > 1500 ? 5 : 4);
    const footerY = height - 310;
    ctx.textAlign = "center"; ctx.fillStyle = "#28251f"; ctx.font = "800 40px Trebuchet MS, sans-serif"; ctx.fillText("Descubra a sua", width / 2, footerY - 75);
    ctx.fillStyle = "#746b5d"; ctx.font = "600 25px Trebuchet MS, sans-serif"; ctx.fillText(APP_CONFIG.shortUrl, width / 2, footerY - 32);
    const qrCanvas = document.createElement("canvas"); qrCanvas.width = qrCanvas.height = 180; buildQr(qrCanvas);
    ctx.fillStyle = "#fff"; roundedRect(ctx, width / 2 - 105, footerY - 5, 210, 210, 18); ctx.fill();
    ctx.drawImage(qrCanvas, width / 2 - 90, footerY + 10, 180, 180);
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const url = URL.createObjectURL(blob); const preview = document.getElementById("share-preview");
    if (preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);
    preview.src = url; preview.dataset.url = url;
  }

  async function open(gameResult, decisiveText) {
    result = gameResult; factor = decisiveText; format = "feed"; blob = null;
    dialog.showModal();
    document.querySelectorAll("[data-format]").forEach((button) => button.classList.toggle("active", button.dataset.format === format));
    await renderCard();
  }

  function download() {
    if (!blob) return;
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "adivinho-sua-idade-" + format + ".png"; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function copy() {
    const status = document.getElementById("share-status");
    try {
      if (!navigator.clipboard || !window.ClipboardItem || !blob) throw new Error("Clipboard indisponível");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); status.textContent = "Imagem copiada!";
    } catch (_) { download(); status.textContent = "Copiar não está disponível; salvei a imagem para você."; }
  }

  async function share() {
    const status = document.getElementById("share-status");
    if (navigator.share && blob) {
      const file = new File([blob], "adivinho-sua-idade.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ title: APP_CONFIG.siteName, text: "Eu tenho " + result.age + " anos, segundo o jogo!", files: [file] }); return; }
        catch (error) { if (error.name === "AbortError") return; }
      }
    }
    download(); status.textContent = "Compartilhamento do sistema indisponível; a imagem foi salva.";
  }

  document.querySelectorAll("[data-format]").forEach((button) => button.addEventListener("click", async () => {
    format = button.dataset.format; document.querySelectorAll("[data-format]").forEach((item) => item.classList.toggle("active", item === button)); await renderCard();
  }));
  document.getElementById("save-share").addEventListener("click", download);
  document.getElementById("copy-share").addEventListener("click", copy);
  document.getElementById("native-share").addEventListener("click", share);
  window.ShareCard = { open };
})();
