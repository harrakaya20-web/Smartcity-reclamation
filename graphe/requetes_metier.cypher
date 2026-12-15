// SmartCity - requêtes métier Neo4j (graphe)

// Q1. Quartiers les plus touchés : incidents et réclamations par quartier
MATCH (r:Reclamation)-[:RATTACHEE_A]->(i:Incident)-[:SITUE_DANS]->(q:Quartier)
RETURN q.nom AS quartier, count(DISTINCT i) AS incidents, count(r) AS reclamations
ORDER BY reclamations DESC, quartier;

// Q2. Les 5 incidents prioritaires non résolus
MATCH (i:Incident)-[:SITUE_DANS]->(q:Quartier)
WHERE i.statut <> "resolue"
RETURN i.id AS incident, i.categorie AS categorie, q.nom AS quartier, i.statut AS statut, i.priorite AS priorite
ORDER BY priorite DESC LIMIT 5;

// Q3. Citoyens à prévenir quand l'incident i8 est résolu
MATCH (c:Citoyen)-[:A_DEPOSE]->(:Reclamation)-[:RATTACHEE_A]->(:Incident {id: "i8"})
RETURN DISTINCT c.nom AS citoyen_a_prevenir ORDER BY citoyen_a_prevenir;

// Q4. Incidents signalés par au moins 3 citoyens différents
MATCH (c:Citoyen)-[:A_DEPOSE]->(:Reclamation)-[:RATTACHEE_A]->(i:Incident)
WITH i, count(DISTINCT c) AS citoyens
WHERE citoyens >= 3
RETURN i.id AS incident, i.categorie AS categorie, citoyens
ORDER BY citoyens DESC, incident;

// Q5. Paires de citoyens qui ont signalé les mêmes incidents
MATCH (a:Citoyen)-[:A_DEPOSE]->(:Reclamation)-[:RATTACHEE_A]->(i:Incident)<-[:RATTACHEE_A]-(:Reclamation)<-[:A_DEPOSE]-(b:Citoyen)
WHERE a.id < b.id
RETURN a.nom AS citoyen_1, b.nom AS citoyen_2, count(DISTINCT i) AS incidents_communs
ORDER BY incidents_communs DESC, citoyen_1, citoyen_2 LIMIT 10;

// Q6. Quartiers voisins de Guéliz et leurs incidents encore ouverts
MATCH (:Quartier {nom: "Guéliz"})-[:VOISIN_DE]-(v:Quartier)
OPTIONAL MATCH (v)<-[:SITUE_DANS]-(i:Incident) WHERE i.statut <> "resolue"
RETURN v.nom AS quartier_voisin, count(i) AS incidents_ouverts
ORDER BY incidents_ouverts DESC, quartier_voisin;

// Q7. Distance (en nombre de quartiers) entre Médina et les autres quartiers
MATCH (q:Quartier {nom: "Médina"}), (v:Quartier) WHERE v <> q
MATCH p = shortestPath((q)-[:VOISIN_DE*]-(v))
RETURN v.nom AS quartier, length(p) AS distance
ORDER BY distance, quartier;

// Q8. Citoyens les plus actifs
MATCH (c:Citoyen)-[:A_DEPOSE]->(r:Reclamation)
RETURN c.nom AS citoyen, count(r) AS reclamations
ORDER BY reclamations DESC, citoyen LIMIT 5;