/* Configuração pública; pode ser editada sem alterar o motor. */
(function (root) {
  const CONFIG = {
    siteName: "Adivinho Sua Idade",
    tagline: "Pelas suas lembranças, eu descubro sua idade",
    shortUrl: "https://seu-site.example/adivinho",
    pixUrl: "https://seu-link-pix.example",
    contactEmail: "contato@seu-site.example",
    engine: {
      minAge: 10,
      maxAge: 75,
      minQuestions: 8,
      maxQuestions: 20,
      insideProbability: 0.88,
      defaultFutureFloor: 0.08,
      defaultPastFloor: 0.08,
      confidentMass: 0.75,
      maxStandardDeviation: 2.2,
      uncertainLikelihood: 0.15,
      uncertainWeakLikelihoodWeight: 0.7,
      repeatCategoryPenalty: 0.35,
      repeatWindowPenalty: 0.5,
      topCandidates: 5
    },
    share: {
      feedWidth: 1080,
      feedHeight: 1350,
      storiesWidth: 1080,
      storiesHeight: 1920
    }
  };

  root.APP_CONFIG = CONFIG;
  if (typeof module !== "undefined" && module.exports) module.exports = CONFIG;
})(typeof globalThis !== "undefined" ? globalThis : window);
