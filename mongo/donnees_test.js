// =====================================================================
// SmartCity - donnees_test.js
// Cree la base "smartcity_demo" : collections, validation JSON Schema,
// index, puis donnees de test (>= 20 documents par collection principale).
// Execution : mongosh "mongodb://localhost:27017/?directConnection=true" --file donnees_test.js
// La base de travail "smartcity" n'est jamais modifiee.
// =====================================================================

const demo = db.getSiblingDB("smartcity_demo");
demo.dropDatabase();

// ---------- 1. Collections et regles de validation ----------
demo.createCollection("users", {
  validator: { $jsonSchema: {
    bsonType: "object",
    required: ["nom", "email", "passwordHash", "role", "createdAt"],
    properties: {
      nom: { bsonType: "string", minLength: 2 },
      email: { bsonType: "string", pattern: "^.+@.+\\..+$" },
      passwordHash: { bsonType: "string", minLength: 20 },
      role: { enum: ["citoyen", "admin"] }
    } } }
});
demo.createCollection("incidents", {
  validator: { $jsonSchema: {
    bsonType: "object",
    required: ["categorie", "titre", "location", "quartier", "statut", "createdAt"],
    properties: {
      categorie: { enum: ["route", "eclairage", "proprete", "autre"] },
      statut: { enum: ["en_attente", "en_cours", "resolue"] },
      location: { bsonType: "object", required: ["type", "coordinates"],
        properties: { type: { enum: ["Point"] }, coordinates: { bsonType: "array", minItems: 2, maxItems: 2 } } },
      nbSignalements: { bsonType: "int", minimum: 0 }
    } } }
});
demo.createCollection("complaints", {
  validator: { $jsonSchema: {
    bsonType: "object",
    required: ["citizenId", "titre", "description", "categorie", "statut", "createdAt"],
    properties: {
      categorie: { enum: ["route", "eclairage", "proprete", "autre"] },
      statut: { enum: ["en_attente", "en_cours", "resolue"] },
      urgence: { bsonType: "object", properties: {
        score: { bsonType: "int", minimum: 0, maximum: 100 },
        niveau: { enum: ["faible", "moyen", "eleve", "critique"] } } },
      evaluation: { bsonType: "object", properties: {
        note: { bsonType: "int", minimum: 1, maximum: 5 } } }
    } } }
});
demo.createCollection("notifications");
demo.createCollection("events");

// ---------- 2. Index prevus en conception ----------
demo.users.createIndex({ email: 1 }, { unique: true, name: "uniq_email" });
demo.incidents.createIndex({ location: "2dsphere" }, { name: "geo_incident" });
demo.incidents.createIndex({ statut: 1, priorite: -1 }, { name: "idx_statut_priorite" });
demo.complaints.createIndex({ citizenId: 1, createdAt: -1 }, { name: "idx_citoyen_date" });
demo.complaints.createIndex({ incidentId: 1 }, { name: "idx_incident" });
demo.complaints.createIndex({ location: "2dsphere" }, { name: "geo_complaint" });
demo.notifications.createIndex({ userId: 1, lu: 1 }, { name: "idx_user_lu" });
demo.events.createIndex({ type: 1, at: -1 }, { name: "idx_type_date" });
// NB : l'index (statut, categorie, createdAt) est cree plus tard, dans requetes_metier.js,
// pour comparer explain() avant / apres.

// ---------- 3. Generateur pseudo-aleatoire reproductible ----------
let seed = 20262027;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const day = (n, h = 9) => new Date(Date.UTC(2026, 9, 1 + n, h, 0, 0)); // 1er octobre 2026 + n jours

// ---------- 4. Utilisateurs (2 admins + 20 citoyens) ----------
const HASH = "$2b$10$BQ9CmmVEahI6kYHrAvJce.iTH9u81Gj3K9WVPPsAWucXvozi9FVNW"; // bcrypt de "Test1234"
const prenoms = ["Youssef", "Salma", "Karim", "Imane", "Hamza", "Nadia", "Omar", "Khadija", "Reda", "Meryem",
  "Anas", "Sara", "Mehdi", "Zineb", "Ayoub", "Hajar", "Soufiane", "Lamia", "Bilal", "Ghita"];
const users = [
  { nom: "Admin Mairie", email: "admin@demo.ma", phone: "0600000001", passwordHash: HASH, role: "admin", createdAt: day(-30) },
  { nom: "Admin Voirie", email: "admin2@demo.ma", phone: "0600000002", passwordHash: HASH, role: "admin", createdAt: day(-30) }
];
prenoms.forEach((p, i) => users.push({
  nom: p + " " + pick(["Alaoui", "Benani", "El Idrissi", "Berrada", "Tazi", "Lahlou", "Fassi", "Amrani"]),
  email: p.toLowerCase() + (i + 1) + "@demo.ma",
  phone: "06" + String(10000000 + i * 137).slice(0, 8),
  passwordHash: HASH, role: "citoyen", createdAt: day(-20 + i)
}));
demo.users.insertMany(users);
const citoyens = demo.users.find({ role: "citoyen" }).sort({ email: 1 }).toArray();
const admins = demo.users.find({ role: "admin" }).sort({ email: 1 }).toArray();

// ---------- 5. Incidents ----------
const quartiers = [
  { nom: "Guéliz", c: [-8.0127, 31.6340] }, { nom: "Médina", c: [-7.9811, 31.6295] },
  { nom: "Hivernage", c: [-8.0105, 31.6200] }, { nom: "Daoudiate", c: [-7.9990, 31.6480] },
  { nom: "Mhamid", c: [-8.0300, 31.6050] }, { nom: "Palmeraie", c: [-7.9600, 31.6700] }
];
const cats = ["route", "eclairage", "proprete", "autre"];
const titres = {
  route: ["Nid-de-poule dangereux", "Chaussée affaissée", "Trottoir endommagé", "Marquage au sol effacé"],
  eclairage: ["Lampadaire éteint", "Éclairage défaillant", "Poteau électrique penché", "Rue plongée dans le noir"],
  proprete: ["Dépôt sauvage de déchets", "Poubelles débordantes", "Fuite d'eaux usées", "Terrain vague insalubre"],
  autre: ["Arbre dangereux", "Panneau de signalisation tombé", "Bruit de chantier nocturne", "Chien errant signalé"]
};
const NB_INC = 22;
const incidents = [];
for (let i = 0; i < NB_INC; i++) {
  const q = quartiers[i % 6];
  const cat = cats[(i + Math.floor(i / 6)) % 4];
  const statut = i % 3 === 0 ? "resolue" : (i % 3 === 1 ? "en_cours" : "en_attente");
  const created = day(i * 1.5 | 0);
  incidents.push({
    categorie: cat, titre: titres[cat][i % 4], quartier: q.nom,
    location: { type: "Point", coordinates: [q.c[0] + (rnd() - 0.5) * 0.01, q.c[1] + (rnd() - 0.5) * 0.01] },
    citoyens: [], nbSignalements: 0, urgenceMax: 0, priorite: 0, statut,
    createdAt: created, updatedAt: created,
    ...(statut === "resolue" ? { resolvedAt: new Date(created.getTime() + (2 + (i % 5)) * 86400000) } : {})
  });
}
const incRes = demo.incidents.insertMany(incidents);
const incIds = Object.values(incRes.insertedIds);

// ---------- 6. Reclamations (40) ----------
const NB_REC = 40;
const complaints = [];
const raisonsPool = ["mots-clés de danger", "zone à forte fréquentation", "plusieurs signalements", "catégorie sensible", "ancienneté du signalement"];
for (let k = 0; k < NB_REC; k++) {
  const ii = k < NB_INC ? k : (k - NB_INC) % 8;          // les 8 premiers incidents sont les plus signales
  const inc = incidents[ii];
  const cit = citoyens[(k * 7 + 3) % citoyens.length];
  const score = 15 + Math.floor(rnd() * 80);
  const niveau = score >= 80 ? "critique" : score >= 60 ? "eleve" : score >= 35 ? "moyen" : "faible";
  const t0 = new Date(inc.createdAt.getTime() + (k < NB_INC ? 0 : (k - NB_INC + 1) * 3600000 * 5));
  const desaccord = rnd() < 0.16;
  const catIA = desaccord ? pick(cats.filter(c => c !== inc.categorie)) : inc.categorie;
  const hist = [{ statut: "en_attente", date: t0, par: "systeme" }];
  if (inc.statut !== "en_attente") hist.push({ statut: "en_cours", date: new Date(t0.getTime() + 86400000), par: k % 2 ? "admin" : "systeme" });
  if (inc.statut === "resolue") hist.push({ statut: "resolue", date: inc.resolvedAt, par: "admin" });
  const c = {
    citizenId: cit._id, incidentId: incIds[ii], titre: inc.titre,
    description: "Signalement n°" + (k + 1) + " : " + inc.titre.toLowerCase() + " dans le quartier " + inc.quartier + ", à traiter rapidement.",
    categorie: inc.categorie, statut: inc.statut,
    urgence: { score: NumberInt(score), niveau, brut: score + (k % 7), raisons: [pick(raisonsPool), pick(raisonsPool)] },
    classificationIA: { categorie: catIA, confiance: Math.round((0.55 + rnd() * 0.44) * 100) / 100,
      desaccord, corrigee: desaccord, categorieChoisie: inc.categorie },
    location: inc.location, locationTexte: "Quartier " + inc.quartier, localisationApproximative: rnd() < 0.2,
    quartier: inc.quartier, nbSignalements: NumberInt(1), historique: hist, photos: [],
    createdAt: t0, ...(inc.statut === "resolue" ? { resolvedAt: inc.resolvedAt } : {})
  };
  if (inc.statut === "resolue" && k % 3 !== 2) {
    c.evaluation = { note: NumberInt(2 + Math.floor(rnd() * 4)), commentaire: pick(["Traité rapidement", "Résolu mais tardif", "Très satisfait", "Intervention correcte"]), date: new Date(inc.resolvedAt.getTime() + 86400000) };
  }
  complaints.push(c);
  // agregats portes par l'incident
  if (!inc.citoyens.some(x => x.equals(cit._id))) inc.citoyens.push(cit._id);
  inc.nbSignalements++;
  inc.urgenceMax = Math.max(inc.urgenceMax, score);
}
demo.complaints.insertMany(complaints);
incidents.forEach((inc, i) => {
  demo.incidents.updateOne({ _id: incIds[i] }, { $set: {
    citoyens: inc.citoyens, nbSignalements: NumberInt(inc.nbSignalements),
    urgenceMax: NumberInt(inc.urgenceMax), priorite: NumberInt(inc.urgenceMax + 2 * inc.nbSignalements) } });
});

// ---------- 7. Notifications et evenements ----------
const notifs = [], events = [];
incidents.forEach((inc, i) => {
  if (inc.statut === "en_cours") {
    inc.citoyens.forEach(uid => notifs.push({ userId: uid, incidentId: incIds[i], type: "changement_statut",
      message: "L'incident « " + inc.titre + " » est pris en charge.", lu: rnd() < 0.6, createdAt: new Date(inc.createdAt.getTime() + 86400000) }));
  }
  if (inc.statut !== "resolue") return;
  inc.citoyens.forEach(uid => {
    notifs.push({ userId: uid, incidentId: incIds[i], type: "incident_resolu",
      message: "L'incident « " + inc.titre + " » est résolu.", lu: rnd() < 0.5, createdAt: inc.resolvedAt });
    events.push({ incidentId: incIds[i], citizenId: uid, type: "notification_envoyee", at: inc.resolvedAt });
  });
});
complaints.forEach((c, k) => events.push({ incidentId: c.incidentId, complaintId: null, citizenId: c.citizenId, type: "reclamation_creee", at: c.createdAt }));
// journal des connexions (volet securite)
for (let k = 0; k < 36; k++) {
  const u = k % 9 === 0 ? admins[k % 2] : citoyens[(k * 5) % citoyens.length];
  const echec = (k % 4 === 0) || (k >= 30 && k < 35);
  events.push({ incidentId: null, complaintId: null, citizenId: k >= 30 && k < 35 ? citoyens[4]._id : u._id,
    type: echec ? "connexion_echouee" : "connexion", at: day(40 + (k / 3 | 0), 8 + (k % 10)) });
}
demo.notifications.insertMany(notifs);
demo.events.insertMany(events);

// ---------- 8. Controle ----------
print("Base smartcity_demo creee :");
["users", "incidents", "complaints", "notifications", "events"].forEach(n => print("  " + n.padEnd(14) + demo.getCollection(n).countDocuments()));
