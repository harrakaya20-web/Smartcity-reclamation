# SmartCity - Réclamations citoyennes

Projet NoSQL 4IIR, sujet n°20. Un citoyen signale un problème de service public (voirie, éclairage, propreté) et suit son traitement. L'application classe les réclamations, estime leur urgence, regroupe celles qui concernent le même problème en un **incident**, puis prévient les citoyens à la résolution.

**Équipe** : Aya (backend et bases de données) et Nouhaila (frontend).

## Bases de données

| Base | Rôle |
|---|---|
| **MongoDB 7** (replica set) | base principale : réclamations, incidents, utilisateurs, notifications, événements ; transactions, index géospatiaux, Change Streams |
| **Neo4j** | graphe des relations : citoyens, réclamations, incidents, quartiers voisins |
| Redis 7 | outil complémentaire : cache, limite de dépôts, verrou, file de priorité |

## Structure

```
backend/      API Node.js + Express (routes, services, scripts de test)
frontend/     pages HTML, CSS, JavaScript
mongo/        livrable 3 MongoDB : donnees_test.js et requetes_metier.js
graphe/       livrable 3 Neo4j : donnees_test.cypher et requetes_metier.cypher
docs/         résultats des mesures et des tests
docker-compose.yml   MongoDB et Redis
```

## Lancer l'application

Prérequis : Docker Desktop, Node.js, mongosh.

```powershell
docker compose up -d
mongosh --eval "rs.initiate({_id:'rs0', members:[{_id:0, host:'localhost:27017'}]})"   # une seule fois

cd backend
npm install
copy .env.example .env        # puis renseigner JWT_SECRET (une longue phrase)
npm run dev                   # API sur http://localhost:5000

cd ..\frontend
npx serve -l 3000             # site sur http://localhost:3000/login.html
```

Données de test pour l'application (comptes `admin@seed.ma` et `citoyen1@seed.ma` à `citoyen50@seed.ma`, mot de passe `Test1234`) :

```powershell
mongosh "mongodb://localhost:27017/?directConnection=true" --file backend/src/scripts/01-collections.js
mongosh "mongodb://localhost:27017/?directConnection=true" --file backend/src/scripts/02-indexes.js
node backend/src/scripts/03-seed.js 1000
```

## Livrable 3 : scripts de requêtes et de données

### MongoDB

La base de démonstration `smartcity_demo` est créée à part : la base de travail `smartcity` n'est jamais modifiée.

```powershell
mongosh "mongodb://localhost:27017/?directConnection=true" --file mongo/donnees_test.js
mongosh "mongodb://localhost:27017/?directConnection=true" --file mongo/requetes_metier.js
```

Résultat attendu pour `donnees_test.js` : 22 comptes, 22 incidents, 40 réclamations, 20 notifications et 68 événements. `requetes_metier.js` exécute 22 requêtes métier (insertion, mise à jour, recherche, agrégations, `$geoNear`, `$lookup`, `explain`).

### Neo4j

Conteneur `neo4j` sur les ports 7474 et 7687. Si Neo4j demande un mot de passe, ajouter `-u neo4j -p MOT_DE_PASSE` après `cypher-shell`.

```powershell
docker cp graphe/donnees_test.cypher neo4j:/tmp/donnees_test.cypher
docker exec neo4j cypher-shell -f /tmp/donnees_test.cypher
docker cp graphe/requetes_metier.cypher neo4j:/tmp/requetes_metier.cypher
docker exec neo4j cypher-shell --format plain -f /tmp/requetes_metier.cypher
```

Résultat attendu : 8 citoyens, 8 incidents, 6 quartiers et 18 réclamations ; 8 requêtes (quartiers les plus touchés, incidents prioritaires, citoyens à prévenir, citoyens liés, quartiers voisins, distances).

## Tests automatiques

Le serveur doit tourner. Chaque script affiche `[OK]` ou `[ECHEC]` pour chaque contrôle.

```powershell
powershell -ExecutionPolicy Bypass -File backend\src\scripts\08-test-api.ps1
powershell -ExecutionPolicy Bypass -File backend\src\scripts\10-test-incidents.ps1
powershell -ExecutionPolicy Bypass -File backend\src\scripts\11-test-evaluation.ps1
powershell -ExecutionPolicy Bypass -File backend\src\scripts\13-test-classifieur.ps1
powershell -ExecutionPolicy Bypass -File backend\src\scripts\15-test-urgence.ps1
```

Résultats attendus : 13/13, 14/14, 9/9, 5/5 et 9/9, soit 50 tests. Si un test échoue avec le code 429, vider les compteurs de la limite de dépôts :

```powershell
docker exec smartcity-redis sh -c "redis-cli --scan --pattern 'ratelimit:*' | xargs -r redis-cli del"
```

## Points marquants

- **Moteur d'incidents** : verrou Redis, recherche `$geoNear` à moins de 60 m, puis transaction MongoDB (réclamation, incident, événement).
- **Notifications** automatiques par Change Stream à la résolution d'un incident.
- **Classifieur Naive Bayes** (précision de 84,3 % par validation croisée) et **urgence expliquée** (score et raisons).
- **Index** : recherche par zone de 178 ms à 3 ms sur 100 000 réclamations ; cache du tableau de bord de 1 419 ms à 3 ms.
- **Sécurité** : mots de passe hachés (bcrypt), jetons JWT, contrôle des rôles, validation des entrées contre l'injection NoSQL.

## Dépôt

Branches : `membre3-nouhaila` (frontend), `backend-aya` (backend, bases de données) et `main` (version finale).
