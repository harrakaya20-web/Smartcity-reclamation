// =====================================================================
// SmartCity - requetes_metier.js  (21 requetes MongoDB)
// A lancer APRES donnees_test.js :
//   mongosh "mongodb://localhost:27017/?directConnection=true" --file requetes_metier.js
// =====================================================================

const d = db.getSiblingDB("smartcity_demo");
const titre = (t) => print("\n==== " + t + " ====");
const show = (cur) => (Array.isArray(cur) ? cur : cur.toArray()).forEach(x => printjson(x));

const citoyen = d.users.findOne({ email: "youssef1@demo.ma" });
const admin = d.users.findOne({ email: "admin@demo.ma" });
const incOuvert = d.incidents.findOne({ statut: "en_cours" });

// ---------------------------------------------------------------------
// A. CRUD
// ---------------------------------------------------------------------
titre("Q1 [Citoyen - deposer une reclamation] insertOne");
const r1 = d.complaints.insertOne({
  citizenId: citoyen._id, incidentId: incOuvert._id, titre: "Lampadaire cassé devant l'école",
  description: "Le lampadaire est éteint depuis une semaine, la rue est dangereuse le soir.",
  categorie: "eclairage", statut: "en_attente",
  urgence: { score: NumberInt(58), niveau: "moyen", brut: 58, raisons: ["zone à forte fréquentation"] },
  classificationIA: { categorie: "eclairage", confiance: 0.91, desaccord: false, corrigee: false, categorieChoisie: "eclairage" },
  location: incOuvert.location, locationTexte: "Quartier " + incOuvert.quartier, localisationApproximative: false,
  quartier: incOuvert.quartier, nbSignalements: NumberInt(1),
  historique: [{ statut: "en_attente", date: new Date(), par: "systeme" }], photos: [], createdAt: new Date()
});
printjson(r1);

titre("Q2 [Systeme - notifier] insertMany");
printjson(d.notifications.insertMany([
  { userId: citoyen._id, incidentId: incOuvert._id, type: "changement_statut", message: "TEST - prise en charge", lu: false, createdAt: new Date() },
  { userId: citoyen._id, incidentId: incOuvert._id, type: "changement_statut", message: "TEST - technicien affecté", lu: false, createdAt: new Date() }
]).insertedIds);

titre("Q3 [Admin - prendre en charge] updateOne ($set + $push)");
printjson(d.complaints.updateOne({ _id: r1.insertedId },
  { $set: { statut: "en_cours" }, $push: { historique: { statut: "en_cours", date: new Date(), par: "admin" } } }));

titre("Q4 [Citoyen - lire ses notifications] updateMany ($set)");
printjson(d.notifications.updateMany({ userId: citoyen._id, lu: false }, { $set: { lu: true } }));

titre("Q5 [Systeme - doublon detecte] updateOne ($inc + $addToSet)");
printjson(d.incidents.updateOne({ _id: incOuvert._id },
  { $inc: { nbSignalements: 1 }, $addToSet: { citoyens: citoyen._id } }));

titre("Q6 [Systeme - nettoyage] deleteOne");
printjson(d.notifications.deleteOne({ lu: true, message: /^TEST - prise/ }));
printjson(d.complaints.deleteOne({ _id: r1.insertedId }));

// ---------------------------------------------------------------------
// B. RECHERCHE
// ---------------------------------------------------------------------
titre("Q7 [Admin - reclamations a traiter] $and/$or/$in/$gte + projection + tri + limite");
show(d.complaints.find(
  { $and: [ { categorie: { $in: ["route", "eclairage"] } }, { statut: { $ne: "resolue" } },
            { $or: [{ "urgence.score": { $gte: 60 } }, { nbSignalements: { $gte: 2 } }] } ] },
  { titre: 1, quartier: 1, categorie: 1, "urgence.score": 1, _id: 0 }
).sort({ "urgence.score": -1 }).limit(5));

titre("Q8 [Admin - rechercher par mot-cle] $regex");
show(d.complaints.find({ $or: [{ titre: /déchet|poubelle/i }, { description: /déchet|poubelle/i }] },
  { titre: 1, quartier: 1, statut: 1, _id: 0 }).limit(5));

titre("Q9 [Admin - 5 incidents prioritaires non resolus]");
show(d.incidents.find({ statut: { $in: ["en_attente", "en_cours"] } },
  { titre: 1, quartier: 1, statut: 1, priorite: 1, _id: 0 }).sort({ priorite: -1 }).limit(5));

titre("Q10 [Citoyen - incidents proches de moi] $near (2dsphere, rayon 2 km autour de Gueliz)");
show(d.incidents.find({ location: { $near: { $geometry: { type: "Point", coordinates: [-8.0127, 31.6340] }, $maxDistance: 2000 } } },
  { titre: 1, quartier: 1, statut: 1, _id: 0 }).limit(5));

// ---------------------------------------------------------------------
// C. DOCUMENTS IMBRIQUES ET TABLEAUX
// ---------------------------------------------------------------------
titre("Q11 [Admin - controle IA] sous-documents : classifications corrigees par le citoyen");
show(d.complaints.find({ "classificationIA.desaccord": true, "classificationIA.confiance": { $gte: 0.6 } },
  { titre: 1, "urgence.niveau": 1, "classificationIA.categorie": 1, "classificationIA.categorieChoisie": 1, _id: 0 }));

titre("Q12 [Admin - suivi] $elemMatch sur historique : prises en charge par un admin");
show(d.complaints.find({ historique: { $elemMatch: { statut: "en_cours", par: "admin" } } },
  { titre: 1, statut: 1, _id: 0 }).limit(5));

titre("Q13 [Admin - tracabilite] mise a jour dans un tableau (arrayFilters + $push)");
printjson(d.complaints.updateOne({ "historique.par": "systeme", statut: "en_cours" },
  { $set: { "historique.$[h].par": "agent_terrain" }, $push: { photos: "photo_intervention.jpg" } },
  { arrayFilters: [{ "h.statut": "en_cours", "h.par": "systeme" }] }));

// ---------------------------------------------------------------------
// D. RELATIONS ($lookup)
// ---------------------------------------------------------------------
titre("Q14 [Admin - qui a signale quoi] $lookup reclamations -> users");
show(d.complaints.aggregate([
  { $match: { "urgence.niveau": { $in: ["eleve", "critique"] }, statut: { $ne: "resolue" } } },
  { $lookup: { from: "users", localField: "citizenId", foreignField: "_id", as: "citoyen" } },
  { $unwind: "$citoyen" },
  { $project: { _id: 0, titre: 1, quartier: 1, "urgence.score": 1, citoyen: "$citoyen.nom" } },
  { $sort: { "urgence.score": -1 } }, { $limit: 5 }]));

titre("Q15 [Admin - detail d'un incident] $lookup incidents -> reclamations");
show(d.incidents.aggregate([
  { $sort: { nbSignalements: -1 } }, { $limit: 3 },
  { $lookup: { from: "complaints", localField: "_id", foreignField: "incidentId", as: "reclamations" } },
  { $project: { _id: 0, titre: 1, quartier: 1, statut: 1, nbReclamations: { $size: "$reclamations" },
                citoyens: { $size: "$citoyens" } } }]));

// ---------------------------------------------------------------------
// E. AGREGATION (tableau de bord)
// ---------------------------------------------------------------------
titre("Q16 [Admin - tableau de bord] reclamations et urgence moyenne par quartier");
show(d.complaints.aggregate([
  { $group: { _id: "$quartier", total: { $sum: 1 }, urgenceMoyenne: { $avg: "$urgence.score" },
              ouvertes: { $sum: { $cond: [{ $ne: ["$statut", "resolue"] }, 1, 0] } } } },
  { $project: { _id: 0, quartier: "$_id", total: 1, ouvertes: 1, urgenceMoyenne: { $round: ["$urgenceMoyenne", 1] } } },
  { $sort: { total: -1 } }]));

titre("Q17 [Admin - indicateurs] taux de resolution, duree moyenne (h) et note moyenne par categorie");
show(d.complaints.aggregate([
  { $group: { _id: "$categorie", total: { $sum: 1 },
      resolues: { $sum: { $cond: [{ $eq: ["$statut", "resolue"] }, 1, 0] } },
      dureeH: { $avg: { $cond: [{ $eq: ["$statut", "resolue"] }, { $divide: [{ $subtract: ["$resolvedAt", "$createdAt"] }, 3600000] }, null] } },
      noteMoyenne: { $avg: "$evaluation.note" } } },
  { $project: { _id: 0, categorie: "$_id", total: 1, resolues: 1,
      tauxResolution: { $round: [{ $multiply: [{ $divide: ["$resolues", "$total"] }, 100] }, 1] },
      dureeMoyenneH: { $round: ["$dureeH", 1] }, noteMoyenne: { $round: ["$noteMoyenne", 2] } } },
  { $sort: { total: -1 } }]));

titre("Q18 [Admin - citoyens actifs] $unwind des citoyens d'incident + $lookup");
show(d.incidents.aggregate([
  { $unwind: "$citoyens" },
  { $group: { _id: "$citoyens", incidentsSignales: { $sum: 1 } } },
  { $sort: { incidentsSignales: -1 } }, { $limit: 5 },
  { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u" } },
  { $project: { _id: 0, citoyen: { $first: "$u.nom" }, incidentsSignales: 1 } }]));

titre("Q19 [Admin - qualite de l'IA] taux de desaccord de la classification automatique");
show(d.complaints.aggregate([
  { $group: { _id: null, total: { $sum: 1 },
      desaccords: { $sum: { $cond: ["$classificationIA.desaccord", 1, 0] } },
      confianceMoyenne: { $avg: "$classificationIA.confiance" } } },
  { $project: { _id: 0, total: 1, desaccords: 1,
      precisionPct: { $round: [{ $multiply: [{ $subtract: [1, { $divide: ["$desaccords", "$total"] }] }, 100] }, 1] },
      confianceMoyenne: { $round: ["$confianceMoyenne", 2] } } }]));

// ---------------------------------------------------------------------
// F. PERFORMANCE : index + explain() avant / apres
// ---------------------------------------------------------------------
titre("Q20 [Admin - liste filtree] explain() avant / apres index (collection complaints_perf, 20 000 docs)");
d.complaints_perf.drop();
const cs = ["route", "eclairage", "proprete", "autre"], ss = ["en_attente", "en_cours", "resolue"];
let lot = [];
for (let i = 0; i < 20000; i++) {
  lot.push({ categorie: cs[i % 4], statut: ss[(i * 7) % 3], quartier: "Q" + (i % 6), createdAt: new Date(1790000000000 + i * 60000) });
  if (lot.length === 5000) { d.complaints_perf.insertMany(lot); lot = []; }
}
const filtre = { statut: "en_attente", categorie: "route" };
const stats = (e) => ({ stage: e.queryPlanner.winningPlan.stage || e.queryPlanner.winningPlan.queryPlan?.stage,
  docsExamines: e.executionStats.totalDocsExamined, resultats: e.executionStats.nReturned, ms: e.executionStats.executionTimeMillis });
print("AVANT index :"); printjson(stats(d.complaints_perf.find(filtre).sort({ createdAt: -1 }).limit(20).explain("executionStats")));
d.complaints_perf.createIndex({ statut: 1, categorie: 1, createdAt: -1 }, { name: "idx_statut_categorie_date" });
print("APRES index :"); printjson(stats(d.complaints_perf.find(filtre).sort({ createdAt: -1 }).limit(20).explain("executionStats")));

// ---------------------------------------------------------------------
// G. SECURITE ET JOURNALISATION
// ---------------------------------------------------------------------
titre("Q21 [Admin - securite] comptes avec au moins 3 connexions echouees + roles");
show(d.events.aggregate([
  { $match: { type: "connexion_echouee" } },
  { $group: { _id: "$citizenId", echecs: { $sum: 1 }, derniere: { $max: "$at" } } },
  { $match: { echecs: { $gte: 3 } } },
  { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u" } },
  { $project: { _id: 0, compte: { $first: "$u.email" }, role: { $first: "$u.role" }, echecs: 1, derniere: 1 } },
  { $sort: { echecs: -1 } }]));

print("\nFin : 21 requetes executees.");
