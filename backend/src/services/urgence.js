// Normalise : minuscules, sans accents, ponctuation remplacée par des espaces
function normaliser(texte) {
  return String(texte).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

const REGLES = [
  { type: "danger_grave", points: 3, libelle: "Risque grave",
    motif: /\b(electr\w*|gaz|incendie|effondr\w*|accident\w*|bless\w*|explosion|inond\w*|feu|noyade)\b/g },
  { type: "danger", points: 2, libelle: "Danger signalé",
    motif: /\b(danger\w*|risque\w*|menace\w*)\b/g },
  { type: "urgence_exprimee", points: 2, libelle: "Urgence exprimée par le citoyen",
    motif: /\b(urgent\w*|urgence|immediat\w*)\b/g },
  { type: "lieu_sensible", points: 2, libelle: "Lieu sensible",
    motif: /\b(ecole\w*|college|lycee|creche|maternelle|garderie|hopital|clinique|dispensaire|universite)\b/g },
  { type: "personnes_vulnerables", points: 1, libelle: "Personnes vulnérables",
    motif: /\b(enfant\w*|bebe\w*|poussette\w*|handicap\w*|aveugle\w*|agee\w*|vieux|vieille\w*)\b/g },
  { type: "nuit", points: 1, libelle: "Nuit ou obscurité",
    motif: /\b(nuit|noir|obscur\w*)\b/g },
  { type: "anciennete", points: 1, libelle: "Problème ancien",
    motif: /\bdepuis\s+(plusieurs|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|\d+|un|une|des|longtemps)\b/g }
];

// Retourne { score (1 à 10), niveau, brut, raisons: [{ type, libelle, detail, points }] }
function estimerUrgenceDetaillee(texte, categorie) {
  const t = normaliser(texte);
  const raisons = [{ type: "base", libelle: "Niveau de départ", detail: "toute réclamation", points: 3 }];
  if (categorie === "eclairage" || categorie === "route") {
    raisons.push({ type: "categorie", libelle: "Catégorie sensible", detail: categorie, points: 1 });
  }
  REGLES.forEach(function (r) {
    const trouves = t.match(r.motif);
    if (trouves) {
      const uniques = Array.from(new Set(trouves.map(function (m) { return m.trim(); })));
      raisons.push({ type: r.type, libelle: r.libelle, detail: uniques.join(", "), points: r.points });
    }
  });
  const brut = raisons.reduce(function (s, r) { return s + r.points; }, 0);
  const score = Math.min(10, brut);
  return { score: score, niveau: score >= 8 ? "haute" : score >= 5 ? "moyenne" : "basse", brut: brut, raisons: raisons };
}

module.exports = { estimerUrgenceDetaillee };