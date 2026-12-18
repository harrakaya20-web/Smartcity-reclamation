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
    required: ["citizenId", "titre", "description", "categorie", "location", "statut", "createdAt"],
    properties: {
      titre: { bsonType: "string", minLength: 5 },
      categorie: { enum: ["route", "eclairage", "proprete", "autre"] },
      statut: { enum: ["en_attente", "en_cours", "resolue"] },
      urgence: { bsonType: "object", properties: {
        score: { bsonType: "int", minimum: 1, maximum: 10 },
        niveau: { enum: ["basse", "moyenne", "haute"] } } },
      evaluation: { bsonType: ["object", "null"], properties: {
        note: { bsonType: "int", minimum: 1, maximum: 5 } } }
    } } }
});
demo.createCollection("notifications");
demo.createCollection("events");

// ---------- 2. Index (ceux de 02-indexes.js + deux index ajoutes pour la demonstration) ----------
demo.users.createIndex({ email: 1 }, { unique: true });
demo.incidents.createIndex({ location: "2dsphere" });
demo.incidents.createIndex({ statut: 1, priorite: -1 });
demo.complaints.createIndex({ location: "2dsphere" });
demo.complaints.createIndex({ titre: "text", description: "text" }, { default_language: "french" });
demo.complaints.createIndex({ statut: 1, "urgence.score": -1 });
demo.complaints.createIndex({ citizenId: 1, createdAt: -1 });
demo.complaints.createIndex({ incidentId: 1 }, { name: "idx_incident" });               // ajoute : jointure incident -> reclamations (Q15)
demo.notifications.createIndex({ userId: 1, incidentId: 1, type: 1 }, { unique: true }); // comme services/notifications.js
demo.notifications.createIndex({ userId: 1, createdAt: -1 });
demo.events.createIndex({ type: 1, at: -1 }, { name: "idx_type_date" });                // ajoute : journal d'activite (Q21)
// NB : l'index (statut, categorie, createdAt) est cree plus tard, dans requetes_metier.js (Q20).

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
  const statut = i % 2 === 0 ? "resolue" : (i % 4 === 1 ? "en_cours" : "en_attente");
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

// ---------- 6. Reclamations (40), coherentes avec services/urgence.js et services/incidents.js ----------
const NB_REC = 40;
const complaints = [];
const ADMIN_ID = admins[0]._id.toString();
const REGLES = [
  { type: "danger_grave", libelle: "Risque grave", detail: "electrique", points: 3 },
  { type: "lieu_sensible", libelle: "Lieu sensible", detail: "ecole", points: 2 },
  { type: "nuit", libelle: "Nuit ou obscurité", detail: "noir", points: 1 },
  { type: "anciennete", libelle: "Problème ancien", detail: "depuis plusieurs jours", points: 1 },
  { type: "personnes_vulnerables", libelle: "Personnes vulnérables", detail: "enfants", points: 1 }
];
for (let k = 0; k < NB_REC; k++) {
  const ii = k < NB_INC ? k : (k - NB_INC) % 8;          // les 8 premiers incidents sont les plus signales
  const inc = incidents[ii];
  const cit = citoyens[(k * 7 + 3) % citoyens.length];
  const raisons = [{ type: "base", libelle: "Niveau de départ", detail: "toute réclamation", points: 3 }];
  if (inc.categorie === "eclairage" || inc.categorie === "route") raisons.push({ type: "categorie", libelle: "Catégorie sensible", detail: inc.categorie, points: 1 });
  const nbRegles = Math.floor(rnd() * 4);
  for (let r = 0; r < nbRegles; r++) { const g = REGLES[(k + r * 2) % REGLES.length]; if (!raisons.some(x => x.type === g.type)) raisons.push(g); }
  const brut = raisons.reduce((t, r) => t + r.points, 0);
  const score = Math.min(10, brut);
  const niveau = score >= 8 ? "haute" : score >= 5 ? "moyenne" : "basse";
  const t0 = new Date(inc.createdAt.getTime() + (k < NB_INC ? 0 : (k - NB_INC + 1) * 3600000 * 5));
  const desaccord = rnd() < 0.16;
  const catIA = desaccord ? pick(cats.filter(c => c !== inc.categorie)) : inc.categorie;
  const hist = [{ statut: "en_attente", date: t0, par: "systeme" }];
  if (inc.statut !== "en_attente") hist.push({ statut: "en_cours", date: new Date(t0.getTime() + 86400000), par: ADMIN_ID });
  if (inc.statut === "resolue") hist.push({ statut: "resolue", date: inc.resolvedAt, par: ADMIN_ID });
  const c = {
    citizenId: cit._id, incidentId: incIds[ii], titre: inc.titre,
    description: "Signalement n°" + (k + 1) + " : " + inc.titre.toLowerCase() + " dans le quartier " + inc.quartier + ", à traiter rapidement.",
    categorie: inc.categorie, photos: [], locationTexte: "Quartier " + inc.quartier,
    location: inc.location, localisationApproximative: false, quartier: inc.quartier,
    urgence: { score: NumberInt(score), niveau, brut: NumberInt(brut), raisons },
    classificationIA: { categorie: catIA, confiance: Math.round((desaccord ? 0.7 + rnd() * 0.29 : 0.55 + rnd() * 0.44) * 100) / 100,
      desaccord, corrigee: false, categorieChoisie: inc.categorie },
    statut: inc.statut, nbSignalements: NumberInt(1), historique: hist, evaluation: null,
    createdAt: t0, resolvedAt: inc.statut === "resolue" ? inc.resolvedAt : null
  };
  if (inc.statut === "resolue" && k % 3 !== 2) {
    c.evaluation = { note: NumberInt(2 + Math.floor(rnd() * 4)), commentaire: pick(["Traité rapidement", "Résolu mais tardif", "Très satisfait", "Intervention correcte"]), date: new Date(inc.resolvedAt.getTime() + 86400000) };
  }
  complaints.push(c);
  // agregats portes par l'incident (meme formule que services/incidents.js)
  if (!inc.citoyens.some(x => x.equals(cit._id))) inc.citoyens.push(cit._id);
  inc.nbSignalements++;
  inc.urgenceMax = Math.max(inc.urgenceMax, score);
}
demo.complaints.insertMany(complaints);
incidents.forEach((inc, i) => {
  demo.incidents.updateOne({ _id: incIds[i] }, { $set: {
    citoyens: inc.citoyens, nbSignalements: NumberInt(inc.nbSignalements),
    urgenceMax: NumberInt(inc.urgenceMax), priorite: NumberInt(inc.urgenceMax * 5 + inc.nbSignalements * 3) } });
});

// ---------- 7. Notifications et evenements (types reels de l'application) ----------
const notifs = [], events = [];
const vus = new Set();
complaints.forEach(c => {
  const cle = c.incidentId.toString();
  events.push({ incidentId: c.incidentId, complaintId: null, citizenId: c.citizenId, type: vus.has(cle) ? "SIGNALEMENT_AJOUTE" : "INCIDENT_CREE", at: c.createdAt });
  vus.add(cle);
});
incidents.forEach((inc, i) => {
  if (inc.statut !== "en_attente") events.push({ incidentId: incIds[i], type: "INCIDENT_EN_COURS", par: ADMIN_ID, at: new Date(inc.createdAt.getTime() + 86400000) });
  if (inc.statut !== "resolue") return;
  events.push({ incidentId: incIds[i], type: "INCIDENT_RESOLUE", par: ADMIN_ID, at: inc.resolvedAt });
  inc.citoyens.forEach(uid => notifs.push({ userId: uid, incidentId: incIds[i], type: "INCIDENT_RESOLU",
    message: "Le problème que vous avez signalé (" + inc.titre + ") est résolu. Vous pouvez évaluer la réponse reçue.",
    lu: rnd() < 0.5, createdAt: inc.resolvedAt }));
});
demo.notifications.insertMany(notifs);
demo.events.insertMany(events);

// ---------- 8. Controle ----------
print("Base smartcity_demo creee :");
["users", "incidents", "complaints", "notifications", "events"].forEach(n => print("  " + n.padEnd(14) + demo.getCollection(n).countDocuments()));
