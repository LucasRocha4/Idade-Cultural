"use strict";

const fs = require("node:fs");
const path = require("node:path");
const config = require("../js/config.js");

function publicUrl(value, field) {
  let url;
  try { url = new URL(value); }
  catch { throw new Error(field + " deve conter uma URL pública completa."); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error(field + " deve usar HTTP ou HTTPS.");
  return url.href;
}

function escapeAttribute(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

try {
  const siteUrl = publicUrl(config.shortUrl, "shortUrl");
  const imageUrl = publicUrl(config.ogImageUrl, "ogImageUrl");
  const file = path.join(__dirname, "..", "index.html");
  const html = fs.readFileSync(file, "utf8");
  const marker = /(<!-- publication-meta:start -->)[\s\S]*?(<!-- publication-meta:end -->)/;
  const jsonLd = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;
  const match = html.match(jsonLd);
  if (!marker.test(html) || !match) throw new Error("Marcadores de metadados ou JSON-LD não encontrados em index.html.");
  const data = JSON.parse(match[2]);
  data.url = siteUrl; data.image = imageUrl;
  const meta = [
    `<meta property="og:url" content="${escapeAttribute(siteUrl)}">`,
    `<meta property="og:image" content="${escapeAttribute(imageUrl)}">`,
    `<meta name="twitter:image" content="${escapeAttribute(imageUrl)}">`
  ].join("\n  ");
  const updated = html.replace(marker, (_, start, end) => start + "\n  " + meta + "\n  " + end)
    .replace(jsonLd, (_, start, _json, end) => start + JSON.stringify(data).replace(/</g, "\\u003c") + end);
  fs.writeFileSync(file, updated);
  console.log("Metadados de publicação atualizados em index.html.");
} catch (error) {
  console.error("Metadados não atualizados:", error.message);
  process.exitCode = 1;
}
