const { estimerUrgenceDetaillee } = require("../services/urgence");
const exemples = [
  ["route", "Nid de poule dangereux devant l'école, les enfants risquent un accident la nuit, c'est urgent"],
  ["eclairage", "Lampadaire cassé depuis trois jours, la rue est dans le noir"],
  ["proprete", "Poubelles débordantes depuis une semaine près de l'hôpital"],
  ["autre", "Banc public un peu abîmé dans le jardin"]
];
exemples.forEach(function (e) {
  const u = estimerUrgenceDetaillee(e[1], e[0]);
  console.log("\n" + e[1]);
  console.log("=> score " + u.score + "/10 (somme " + u.brut + "), niveau " + u.niveau);
  u.raisons.forEach(function (r) { console.log("   +" + r.points + "  " + r.libelle + " : " + r.detail); });
});