// SmartCity - données de test du graphe (Neo4j)
// Remet à zéro uniquement les nœuds SmartCity, puis recrée le graphe.

MATCH (n) WHERE n:Citoyen OR n:Reclamation OR n:Incident OR n:Quartier DETACH DELETE n;

CREATE CONSTRAINT citoyen_id IF NOT EXISTS FOR (c:Citoyen) REQUIRE c.id IS UNIQUE;
CREATE CONSTRAINT reclamation_id IF NOT EXISTS FOR (r:Reclamation) REQUIRE r.id IS UNIQUE;
CREATE CONSTRAINT incident_id IF NOT EXISTS FOR (i:Incident) REQUIRE i.id IS UNIQUE;
CREATE CONSTRAINT quartier_nom IF NOT EXISTS FOR (q:Quartier) REQUIRE q.nom IS UNIQUE;

// Quartiers et voisinage
UNWIND ["Guéliz","Médina","Hivernage","Palmeraie","Daoudiate","Mhamid"] AS nom
MERGE (:Quartier {nom: nom});

UNWIND [["Guéliz","Hivernage"],["Guéliz","Médina"],["Guéliz","Daoudiate"],["Médina","Hivernage"],
        ["Médina","Daoudiate"],["Hivernage","Mhamid"],["Daoudiate","Palmeraie"]] AS p
MATCH (a:Quartier {nom: p[0]}), (b:Quartier {nom: p[1]})
MERGE (a)-[:VOISIN_DE]->(b);

// Citoyens
UNWIND range(1,8) AS i
MERGE (:Citoyen {id: "c" + i, nom: "Citoyen " + i});

// Incidents (priorité = urgence maximale x 5 + nombre de signalements x 3)
UNWIND [
  {id:"i1", categorie:"eclairage", statut:"en_attente", priorite:44, quartier:"Guéliz"},
  {id:"i2", categorie:"route",     statut:"en_cours",   priorite:51, quartier:"Médina"},
  {id:"i3", categorie:"proprete",  statut:"en_attente", priorite:42, quartier:"Hivernage"},
  {id:"i4", categorie:"eclairage", statut:"resolue",    priorite:31, quartier:"Daoudiate"},
  {id:"i5", categorie:"autre",     statut:"en_attente", priorite:38, quartier:"Mhamid"},
  {id:"i6", categorie:"route",     statut:"en_attente", priorite:36, quartier:"Guéliz"},
  {id:"i7", categorie:"proprete",  statut:"en_cours",   priorite:28, quartier:"Palmeraie"},
  {id:"i8", categorie:"eclairage", statut:"en_attente", priorite:54, quartier:"Médina"}
] AS x
MATCH (q:Quartier {nom: x.quartier})
MERGE (i:Incident {id: x.id})
SET i.categorie = x.categorie, i.statut = x.statut, i.priorite = x.priorite
MERGE (i)-[:SITUE_DANS]->(q);

// Réclamations, liées à leur citoyen et à leur incident
UNWIND [
  {id:"r1",  citoyen:"c1", incident:"i1", titre:"Lampadaire cassé rue Mohammed V",       urgence:6, date:"2026-11-02"},
  {id:"r2",  citoyen:"c2", incident:"i1", titre:"Lampadaire éteint devant la pharmacie", urgence:6, date:"2026-11-03"},
  {id:"r3",  citoyen:"c3", incident:"i1", titre:"Rue dans le noir, lampadaire cassé",    urgence:7, date:"2026-11-04"},
  {id:"r4",  citoyen:"c2", incident:"i2", titre:"Nid de poule dangereux",                urgence:9, date:"2026-10-28"},
  {id:"r5",  citoyen:"c4", incident:"i2", titre:"Gros trou sur la chaussée",             urgence:8, date:"2026-10-30"},
  {id:"r6",  citoyen:"c1", incident:"i3", titre:"Poubelles débordantes",                 urgence:5, date:"2026-11-01"},
  {id:"r7",  citoyen:"c5", incident:"i3", titre:"Déchets abandonnés sur le trottoir",    urgence:5, date:"2026-11-02"},
  {id:"r8",  citoyen:"c6", incident:"i3", titre:"Odeurs près du marché",                 urgence:6, date:"2026-11-03"},
  {id:"r9",  citoyen:"c4", incident:"i3", titre:"Conteneur renversé",                    urgence:5, date:"2026-11-05"},
  {id:"r10", citoyen:"c3", incident:"i4", titre:"Réverbère clignotant",                  urgence:4, date:"2026-10-15"},
  {id:"r11", citoyen:"c7", incident:"i4", titre:"Éclairage en panne avenue",             urgence:5, date:"2026-10-16"},
  {id:"r12", citoyen:"c8", incident:"i5", titre:"Fuite d'eau dans la rue",               urgence:7, date:"2026-11-06"},
  {id:"r13", citoyen:"c1", incident:"i6", titre:"Trottoir cassé",                        urgence:6, date:"2026-11-07"},
  {id:"r14", citoyen:"c5", incident:"i6", titre:"Dalles arrachées",                      urgence:6, date:"2026-11-08"},
  {id:"r15", citoyen:"c6", incident:"i7", titre:"Dépôt sauvage de gravats",              urgence:5, date:"2026-11-09"},
  {id:"r16", citoyen:"c2", incident:"i8", titre:"Lampadaire tombé",                      urgence:8, date:"2026-11-10"},
  {id:"r17", citoyen:"c7", incident:"i8", titre:"Lampe cassée près de l'école",          urgence:9, date:"2026-11-11"},
  {id:"r18", citoyen:"c8", incident:"i8", titre:"Rue sans éclairage la nuit",            urgence:7, date:"2026-11-12"}
] AS x
MATCH (c:Citoyen {id: x.citoyen}), (i:Incident {id: x.incident})
MERGE (r:Reclamation {id: x.id})
SET r.titre = x.titre, r.urgence = x.urgence, r.categorie = i.categorie, r.statut = i.statut, r.date = date(x.date)
MERGE (c)-[:A_DEPOSE]->(r)
MERGE (r)-[:RATTACHEE_A]->(i);