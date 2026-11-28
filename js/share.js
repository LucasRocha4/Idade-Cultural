(function () {
  "use strict";

  const dialog = document.getElementById("share-dialog");
  if (!dialog) return;
  let result, factor, format = "feed", blob, renderVersion = 0;
  const status = document.getElementById("share-status");

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text).split(/\s+/), lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
    });
    if (line) lines.push(line);
    const visible = lines.slice(0, maxLines);
    visible.forEach((value, i) => {
      let output = value;
      if (i === visible.length - 1 && lines.length > visible.length) output = output.replace(/\.?$/, "…");
      ctx.fillText(output, x, y + i * lineHeight);
    });
  }

  function buildQr(url) {
    if (!window.QRCode) throw new Error("Biblioteca de QR Code indisponível.");
    const holder = document.createElement("div");
    holder.style.position = "fixed"; holder.style.left = "-10000px";
    document.body.append(holder);
    try {
      new QRCode(holder, { text: url, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M });
      const source = holder.querySelector("canvas");
      if (!source) throw new Error("Não foi possível gerar o QR Code.");
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 180;
      canvas.getContext("2d").drawImage(source, 0, 0, 180, 180);
      return canvas;
    } finally { holder.remove(); }
  }

  async function renderCard() {
    const version = ++renderVersion;
    blob = null;
    status.textContent = "Preparando a ficha…";
    await Promise.all([
      document.fonts.load("700 60px ArchiveDisplay"),
      document.fonts.load("400 30px ArchiveSans"),
      document.fonts.load("400 26px ArchiveMono")
    ]);
    const width = format === "stories" ? APP_CONFIG.share.storiesWidth : APP_CONFIG.share.feedWidth;
    const height = format === "stories" ? APP_CONFIG.share.storiesHeight : APP_CONFIG.share.feedHeight;
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d");
    const ink = "#111111", paper = "#f5f0e2", white = "#fffdf6", red = "#9b1d13", yellow = "#f2c94c";
    ctx.fillStyle = paper; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = ink; ctx.fillRect(65, 75, width - 120, height - 130);
    ctx.fillStyle = white; ctx.fillRect(50, 60, width - 120, height - 130);
    ctx.lineWidth = 5; ctx.strokeStyle = ink; ctx.strokeRect(50, 60, width - 120, height - 130);
    ctx.fillStyle = yellow; ctx.fillRect(52, 62, width - 124, 92);
    ctx.strokeStyle = ink; ctx.beginPath(); ctx.moveTo(50, 154); ctx.lineTo(width - 70, 154); ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = "left"; ctx.font = "700 50px ArchiveDisplay";
    ctx.fillText("IDADE CULTURAL", 90, 124);
    ctx.font = "400 21px ArchiveMono"; ctx.textAlign = "right";
    ctx.fillText("FICHA / BR", width - 110, 120);
    ctx.textAlign = "left"; ctx.font = "400 27px ArchiveMono";
    ctx.fillText("SUA IDADE CULTURAL", 100, 235);
    ctx.fillStyle = red; ctx.font = "700 300px ArchiveDisplay";
    ctx.fillText(String(result.age), 95, 505);
    ctx.fillStyle = ink; ctx.font = "700 52px ArchiveDisplay";
    ctx.fillText("ANOS", 100, 560);
    ctx.strokeStyle = ink; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(100, 590); ctx.lineTo(width - 120, 590); ctx.stroke();
    ctx.font = "400 26px ArchiveMono";
    ctx.fillText("IDADE NO RG: ???", 100, 640);
    const boxY = height > 1500 ? 760 : 700;
    ctx.fillStyle = paper; ctx.fillRect(100, boxY, width - 220, 225);
    ctx.strokeStyle = ink; ctx.strokeRect(100, boxY, width - 220, 225);
    ctx.fillStyle = red; ctx.font = "400 25px ArchiveMono"; ctx.fillText("A PROVA PRINCIPAL", 130, boxY + 45);
    ctx.fillStyle = ink; ctx.font = "400 29px ArchiveSans";
    wrapText(ctx, factor, 130, boxY + 90, width - 280, 38, 4);
    const footerY = height - 320;
    ctx.strokeStyle = ink; ctx.beginPath(); ctx.moveTo(100, footerY - 55); ctx.lineTo(width - 120, footerY - 55); ctx.stroke();
    ctx.fillStyle = ink; ctx.font = "700 48px ArchiveDisplay";
    ctx.fillText("SEU RG NÃO CONTA TUDO.", 100, footerY + 5);
    ctx.font = "400 25px ArchiveMono"; ctx.fillText("DESCUBRA A SUA.", 100, footerY + 48);
    const url = APP_CONFIG.shortUrl || new URL("index.html", window.location.href).href;
    ctx.font = "400 20px ArchiveMono";
    wrapText(ctx, url, 100, footerY + 90, width - 455, 28, 3);
    ctx.fillStyle = "#fff"; ctx.fillRect(width - 340, footerY - 15, 220, 220);
    ctx.drawImage(buildQr(url), width - 320, footerY + 5, 180, 180);
    const image = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!image) throw new Error("Não foi possível gerar a imagem PNG.");
    if (version !== renderVersion) return;
    blob = image;
    const objectUrl = URL.createObjectURL(blob), preview = document.getElementById("share-preview");
    if (preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);
    preview.src = objectUrl; preview.dataset.url = objectUrl;
    status.textContent = APP_CONFIG.shortUrl ? "" : "O QR Code aponta para este endereço local. Configure a URL pública antes de publicar.";
  }

  async function showCard() {
    try { await renderCard(); }
    catch (error) { console.error(error); status.textContent = "Não foi possível gerar a ficha. Verifique a configuração e tente novamente."; }
  }

  async function open(gameResult, decisiveText) {
    result = gameResult; factor = decisiveText; format = "feed"; blob = null;
    dialog.showModal();
    document.querySelectorAll("[data-format]").forEach((button) => button.classList.toggle("active", button.dataset.format === format));
    await showCard();
  }

  function download() {
    if (!blob) { status.textContent = "A ficha ainda não está pronta para salvar."; return; }
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "idade-cultural-" + format + ".png"; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function copy() {
    try {
      if (!navigator.clipboard || !window.ClipboardItem || !blob) throw new Error("Clipboard indisponível");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); status.textContent = "Imagem copiada.";
    } catch (error) {
      console.warn("Não foi possível copiar a ficha:", error);
      if (blob) { download(); status.textContent = "Copiar não está disponível; a imagem foi salva."; }
      else status.textContent = "A ficha ainda não está pronta para copiar.";
    }
  }

  async function share() {
    if (!blob) { status.textContent = "A ficha ainda não está pronta para compartilhar."; return; }
    if (navigator.share) {
      const file = new File([blob], "idade-cultural.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ title: APP_CONFIG.siteName, text: "Minha idade cultural: " + result.age + " anos.", files: [file] }); return; }
        catch (error) { if (error.name === "AbortError") return; console.warn("Não foi possível compartilhar:", error); }
      }
    }
    download(); status.textContent = "Compartilhamento do sistema indisponível; a imagem foi salva.";
  }

  document.querySelectorAll("[data-format]").forEach((button) => button.addEventListener("click", async () => {
    format = button.dataset.format; document.querySelectorAll("[data-format]").forEach((item) => item.classList.toggle("active", item === button)); await showCard();
  }));
  document.getElementById("save-share").addEventListener("click", download);
  document.getElementById("copy-share").addEventListener("click", copy);
  document.getElementById("native-share").addEventListener("click", share);
  window.ShareCard = { open };
})();
