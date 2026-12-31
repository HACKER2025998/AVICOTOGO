# AVICOTOGO

L'application d'une ferme togolaise : élevage, cultures, stock, caisse, comptabilité, boutique en ligne et livraison. Elle marche sur téléphone, tablette et ordinateur, et s'installe comme une vraie application.

![Tableau de bord de la ferme](docs/ferme.jpg)

| Boutique | Suivi de commande | Drone | Caisse |
|---|---|---|---|
| ![Boutique](docs/boutique.jpg) | ![Suivi](docs/suivi.jpg) | ![Drone](docs/drone.jpg) | ![Reçu](docs/recu.jpg) |

## Sommaire

- [Lancer le projet](#lancer-le-projet)
- [Qui fait quoi](#qui-fait-quoi)
- [Installer l'application sur un téléphone (PWA)](#installer-lapplication-sur-un-téléphone-pwa)
- [Passer de la démo à la vraie ferme](#passer-de-la-démo-à-la-vraie-ferme)
- [Brancher de vrais appareils](#brancher-de-vrais-appareils)
- [Comment les morceaux se parlent](#comment-les-morceaux-se-parlent)
- [Les fichiers](#les-fichiers)
- [Sécurité](#sécurité)
- [Travailler sur le code](#travailler-sur-le-code)
- [Sauvegarder et restaurer](#sauvegarder-et-restaurer)
- [En cas de problème](#en-cas-de-problème)
- [Limites connues](#limites-connues)
- [Crédits](#crédits)

## Lancer le projet

Il faut seulement [Docker](https://docs.docker.com/get-docker/), démarré, et Git.

```bash
git clone https://github.com/HACKER2025998/AVICOTOGO.git
cd AVICOTOGO
./start.sh
```

Sous Windows : double-cliquez sur `start.bat`, ou lancez `.\start.ps1` dans PowerShell.

La première fois prend quelques minutes. Ensuite, le script affiche l'adresse du site (<http://localhost:3000>), celle à ouvrir depuis un téléphone du même Wi-Fi, et le mot de passe de démonstration de l'équipe.

| Commande | Effet |
|---|---|
| `./start.sh` | Démarre, ou met à jour après un `git pull` |
| `./start.sh comptes` | Réaffiche les comptes de démonstration |
| `./start.sh logs` | Montre ce que fait l'application |
| `./start.sh test` | Lance les tests sur une base jetable |
| `./start.sh stop` | Arrête tout, sans perdre les données |
| `./start.sh https` | Met en ligne avec un nom de domaine |

### Comptes de démonstration

L'équipe se connecte sur `/equipe`, avec le mot de passe affiché par `./start.sh`. Il est tiré au hasard sur chaque ordinateur : il n'y en a aucun dans ce dépôt.

| E-mail | Rôle |
|---|---|
| `admin@demo.avicotogo` | Administrateur |
| `dg@demo.avicotogo` | Directeur général |
| `agronome@demo.avicotogo` | Agronome |
| `stagiaire@demo.avicotogo` | Agronome, compte qui expire tout seul |
| `comptable@demo.avicotogo` | Comptable |
| `livreur@demo.avicotogo` | Livreur |
| `client@demo.avicotogo` | Client, sur `/connexion`, sans mot de passe |

En démonstration, le code de connexion s'affiche à l'écran.

### Essai en deux minutes

1. En client, ajoutez des œufs au panier et commandez avec « À la livraison ».
2. En comptable, ouvrez **Commandes** et touchez **Prête à livrer**.
3. En livreur, acceptez la course, puis **J'ai récupéré la commande**.
4. Le client voit le livreur sur la carte. Il lui donne son code à 4 chiffres et la course se termine.
5. En DG, tout apparaît dans **Finances** et dans **Activité**.

Utilisez une fenêtre privée par rôle, car un navigateur ne garde qu'une personne connectée.

## Qui fait quoi

| | Client | Livreur | Comptable | Agronome | DG | Admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Commander, suivre, historique | ✔ | | | | | |
| Prendre et livrer une course | | ✔ | | | | ✔ |
| Caisse, reçus | | | ✔ | | | ✔ |
| Commandes, journal, budgets | | | ✔ | | voit | ✔ |
| Stock | | | ✔ | ✔ | voit | ✔ |
| Animaux, chambres, aliments, cultures, planning | | | | ✔ | voit | ✔ |
| Caméras | | | | ✔ | voit | ✔ |
| Drone | | | | ✔ | voit | ✔ |
| Qui est connecté, qui a fait quoi | | | | | voit | ✔ |
| Comptes, réglages, toutes les données | | | | | | ✔ |

- **Client** : compte par e-mail et code, ou avec Google. Paiement par mobile money, virement ou à la livraison.
- **Comptable** : la caisse calcule la monnaie, imprime un reçu de 80 mm et écrit dans le journal comptable. Le journal s'exporte pour Excel.
- **Agronome** : déclare morts, malades, naissances et vaccins, ramasse les œufs, programme les repas, suit le sol et la santé des cultures.
- **DG** : voit tous les chiffres, mais l'API lui refuse toute modification.
- **Administrateur** : ajoute, modifie et supprime dans toutes les tables. Il crée les comptes en CDI, CDD, stage ou temporaire, avec une date de fin si besoin.

## Installer l'application sur un téléphone (PWA)

- **Android, Chrome ou Edge** : touchez **Installer l'application**, en bas de l'accueil ou dans le menu **Plus** de l'équipe.
- **iPhone, Safari** : touchez Partager, puis « Sur l'écran d'accueil ».
- **Ordinateur** : l'icône d'installation est dans la barre d'adresse.

L'application s'ouvre alors en plein écran, avec son icône et des raccourcis. Sans réseau, elle affiche une page claire et garde le panier. Aucune donnée de la ferme n'est enregistrée sur le téléphone.

> Les navigateurs exigent **HTTPS** pour installer l'application et pour lire la position GPS, sauf sur `localhost`. Depuis un téléphone en `http://192.168…`, le site marche, mais pas ces deux fonctions. Utilisez `./start.sh https`.

## Passer de la démo à la vraie ferme

Tous les réglages sont dans `.env`, créé au premier lancement et jamais envoyé sur GitHub.

| Variable | Rôle |
|---|---|
| `DEMO` | `true` : ferme d'exemple et appareils simulés. `false` : vraie ferme, vide |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Votre compte administrateur, 10 caractères au minimum |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Envoi des codes par e-mail |
| `GOOGLE_CLIENT_ID` | Affiche le bouton Google |
| `DOMAIN` | Nom de domaine pour `./start.sh https` |
| `WEB_PORT`, `RTMP_PORT` | Ports du site et de l'envoi vidéo |

1. Dans `.env` : `DEMO=false`, votre compte administrateur et le SMTP. Sans SMTP, personne ne reçoit son code.
2. Si vous avez déjà essayé la démo, repartez d'une base vide avec `docker compose down -v`. **Cette commande efface toutes les données.**
3. Lancez `./start.sh`, connectez-vous sur `/equipe`, puis ouvrez **Administration**.
4. Dans **Réglages** : nom, téléphone et position de la ferme, prix de livraison, numéros Mixx by Yas et Flooz, compte bancaire. Un moyen de paiement vide n'est pas proposé aux clients.
5. Créez les chambres, les articles, les produits avec leurs prix, puis les comptes de l'équipe.

**Gmail** : `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, et un [mot de passe d'application](https://support.google.com/accounts/answer/185833), pas celui de votre compte.

**Google** : dans [Google Cloud](https://console.cloud.google.com/apis/credentials), créez un identifiant OAuth de type « Application Web », ajoutez l'adresse du site dans les origines JavaScript autorisées, puis copiez l'identifiant client.

**En ligne** : faites pointer votre domaine vers le serveur, ouvrez les ports 80 et 443, remplissez `DOMAIN` et lancez `./start.sh https`. Le certificat est automatique.

## Brancher de vrais appareils

Dans **Administration → Appareils**, ajoutez l'appareil avec « Simulé : Non », puis touchez la clé pour obtenir son mot de passe. Il n'est montré qu'une fois. L'appareil l'envoie dans l'en-tête `X-Device-Key`. Remplacez `http://localhost:3000` par l'adresse de votre serveur.

### Capteur de chambre (ESP32, Raspberry Pi…)

Une mesure par minute suffit. `hum` (humidité) et `nh3` (ammoniac) sont facultatifs.

```bash
curl -X POST http://localhost:3000/api/iot/readings \
  -H "X-Device-Key: LA_CLE" -H "Content-Type: application/json" \
  -d '{"temp":27.4,"hum":61,"nh3":8}'
```

Hors des limites de la chambre, une alerte s'ouvre. Elle s'ouvre aussi si le capteur se tait pendant 10 minutes.

### Distributeur d'aliments

Il demande ses ordres toutes les quelques secondes, sert, puis confirme. Le repas ne passe à « Servi » qu'après cette confirmation.

```bash
curl http://localhost:3000/api/iot/commands -H "X-Device-Key: LA_CLE"
# [{"id":12,"command":"FEED","payload":"48:12.5", …}]   → 12,5 kg à servir

curl -X POST http://localhost:3000/api/iot/ack \
  -H "X-Device-Key: LA_CLE" -H "Content-Type: application/json" -d '{"id":12}'
```

### Caméra

Donnez-lui un « Nom du flux vidéo » (`cam-poulailler-a`) et son adresse RTSP (`rtsp://utilisateur:motdepasse@192.168.1.50:554/…`, dans la notice de la caméra). L'image arrive toute seule dans **Caméras**.

### Drone

- **Vidéo** : l'icône caméra de l'appareil donne une adresse `rtmp://…`, à saisir dans l'application du drone (DJI Fly : Transmission → Diffusion en direct → RTMP).
- **Position et batterie** : une petite passerelle (téléphone ou ordinateur relié au drone) les envoie.

```bash
curl -X POST http://localhost:3000/api/iot/telemetry \
  -H "X-Device-Key: LA_CLE" -H "Content-Type: application/json" \
  -d '{"battery":82,"lat":6.2561,"lng":1.1874,"alt":40,"speed":7.5}'
```

- **Décollage et retour** : la même passerelle lit `/api/iot/commands` et reçoit `START` ou `LAND`. Elle traduit ces ordres pour votre modèle (MAVSDK, SDK DJI…). Les drones grand public n'acceptent pas tous un décollage à distance.

## Comment les morceaux se parlent

```text
 téléphone / ordinateur          capteurs, distributeurs       caméras, drone
          │                               │                          │
          │ 3000 (ou HTTPS)               │ /api/iot                 │ RTMP 1935
          ▼                               ▼                          ▼
   ┌─────────────┐   /api   ┌──────────────────────┐  HLS   ┌────────────────┐
   │ web Next.js ├─────────►│ api Spring Boot      │◄──────►│ media MediaMTX │
   └─────────────┘          └──────────┬───────────┘        └────────────────┘
                                       │ réseau privé, sans Internet
                                       ▼
                              ┌────────────────┐
                              │ db PostgreSQL  │
                              └────────────────┘
```

**Une connexion.** Le mot de passe de l'équipe est vérifié, puis un code à 6 chiffres est envoyé. Le bon code ouvre une session : le navigateur garde un cookie, la base n'en garde que l'empreinte. Couper la session dans **Activité** déconnecte tout de suite.

**Une commande.** Le navigateur envoie seulement les produits, les quantités et l'adresse. L'API reprend les prix de la base, calcule la livraison, réserve le stock et crée le code de remise, le tout dans une seule transaction : si un produit manque, rien n'est enregistré.

```text
NOUVELLE ──► PRETE ──► PRISE ──► EN_ROUTE ──► LIVREE
    └───────────┴─────────┴──────────┴──────► ANNULEE (le stock revient)
```

**Une vidéo.** Le serveur vidéo n'est jamais joignable directement. Chaque morceau d'image passe par l'API, qui vérifie d'abord la session et le rôle.

**Une vente à la caisse.** Stock, reçu numéroté et journal comptable sont écrits ensemble. Tous les totaux de l'application viennent du journal, donc ils concordent toujours.

## Les fichiers

Chaque fichier commence par un commentaire qui dit à quoi il sert.

### `backend/` : l'API (Java 25, Spring Boot 4)

| Dossier | Contenu |
|---|---|
| `core/` | Socle : accès à la base (`Db`), droits (`SecurityConfig`), sessions, chiffrement, limites d'essais, journal, e-mails, erreurs |
| `auth/` | Inscription, connexion, code, Google, profil |
| `farm/` | Animaux, chambres, cultures, planning, stock, repas, alertes, appareils, vidéo, simulateur de démonstration |
| `shop/` | Boutique, commandes, livraison, caisse, comptabilité |
| `admin/` | Gestion de toutes les tables, premier démarrage |
| `resources/db/migration/` | Schéma de la base, une ligne d'explication par table |
| `resources/db/demo.sql` | La ferme d'exemple |

### `frontend/` : le site (Next.js 16, React 19, TypeScript)

| Dossier | Contenu |
|---|---|
| `app/` | Un dossier par écran : `boutique/`, `panier/`, `ferme/animaux/`, `finance/caisse/`… |
| `components/` | Pièces communes : `Shell` (menu de l'équipe), `Site` (site public), `charts` (graphiques), `Map`, `Live` (vidéo), `Install` (PWA), `ui` |
| `lib/` | Appels à l'API, traductions, libellés |
| `public/` | Icônes, photos, `manifest.webmanifest`, `sw.js` et `offline.html` pour la PWA |
| `client-ip.cjs` | Transmet à l'API la vraie adresse du visiteur |

### À la racine

| Fichier | Contenu |
|---|---|
| `compose.yaml` | Les quatre services et leurs protections |
| `compose.https.yaml` | Ajoute Caddy et le certificat HTTPS |
| `media/` | Réglages du serveur vidéo et vidéos de démonstration |
| `start.sh`, `start.ps1`, `start.bat` | Démarrage en une commande |
| `tests/` | Tests de l'API |

## Sécurité

- **Droits vérifiés dans l'API.** Cacher un bouton ne protège rien : `SecurityConfig.java` décide, et tout ce qui n'est pas autorisé est refusé.
- **Mots de passe** en BCrypt ; codes, jetons et clés d'appareil gardés seulement sous forme d'empreinte.
- **Essais limités** pour les mots de passe, les codes, les commandes et les codes de remise.
- **Un e-mail inconnu reçoit la même réponse** qu'un e-mail inscrit.
- **Cookie** illisible par JavaScript, et en-tête obligatoire contre les demandes venues d'autres sites.
- **Prix et stock** toujours calculés par le serveur.
- **Vie privée** : avant d'accepter une course, le livreur ne voit ni le nom ni le téléphone du client. La position du livreur n'est visible que pendant la course.
- **Journal des actions** que l'application ne permet pas de modifier, même à l'administrateur.
- **Conteneurs** sans droits administrateur, site et API en lecture seule, base sans port ouvert ni accès à Internet.

Avant d'ouvrir au public : `DEMO=false`, `./start.sh https`, un mot de passe administrateur solide et des sauvegardes. N'ouvrez le port 1935 sur Internet que si des caméras envoient leur image de l'extérieur.

## Travailler sur le code

```bash
# Tests de l'API, sur une base jetable
./start.sh test

# Le site avec rechargement immédiat, sur http://localhost:3001 (Node 24).
# Il lui faut une API joignable : ajoutez temporairement  ports: ["8080:8080"]  au service api.
cd frontend && npm ci && API_TARGET=http://localhost:8080 npx next dev -p 3001
```

- **Ajouter une langue** : copiez `frontend/lib/lang/en.json`, traduisez, puis ajoutez la langue dans `LANGS` et `load` de `frontend/lib/i18n.tsx`. Le français du code sert de clé. Une phrase absente s'affiche en anglais.
- **Modifier la base** : ne touchez pas à `V1__schema.sql`, ajoutez `V2__nom.sql` à côté. Une nouvelle colonne apparaît toute seule dans l'administration.
- **Ajouter un écran d'équipe** : un dossier dans `app/`, une ligne dans `NAV` (`components/Shell.tsx`) et une règle dans `SecurityConfig.java`.

## Sauvegarder et restaurer

```bash
# Sauvegarder
docker compose exec -T db pg_dump -U avicotogo --clean --if-exists avicotogo > avicotogo.sql

# Restaurer (remplace les données actuelles)
docker compose stop api
docker compose exec -T db psql -U avicotogo avicotogo < avicotogo.sql
docker compose start api
```

Gardez aussi une copie de `.env`, hors de GitHub.

## En cas de problème

| Problème | Solution |
|---|---|
| « Docker ne répond pas » | Démarrez Docker Desktop, ou `sudo systemctl start docker` |
| Port 3000 déjà pris | `WEB_PORT=3010` dans `.env`, puis `./start.sh` |
| Port 1935 déjà pris | `RTMP_PORT=1936` dans `.env` |
| Le code n'arrive pas | Vérifiez le SMTP et les indésirables, puis `./start.sh logs` |
| Le téléphone n'ouvre pas le site | Même Wi-Fi ? Le pare-feu de l'ordinateur laisse-t-il passer le port 3000 ? |
| Pas de bouton d'installation, pas de GPS | Il faut HTTPS (voir plus haut) |
| Carte grise | La carte vient d'Internet : vérifiez la connexion |

## Limites connues

- **Paiement** : il n'y a pas encore d'encaissement automatique. Le client paie sur vos numéros, donne la référence, et la comptabilité valide.
- **Appareils** : sans matériel branché, capteurs, distributeurs, drone et vidéos sont simulés et marqués « démo ».
- **Langues** : l'anglais couvre tout. Espagnol, portugais, allemand, arabe et chinois couvrent le client et le livreur ; les écrans de l'équipe s'y affichent en anglais. L'éwé et le kabyè attendent une personne qui les parle.
- **Distance de livraison** : calculée à vol d'oiseau. Le bouton **Itinéraire** ouvre le vrai trajet.
- **Position du livreur** : transmise tant que l'écran de livraison reste ouvert.
- **Prix, téléphones et chiffres de la démo** : ce sont des exemples.

## Crédits

Cartes : © les contributeurs d'[OpenStreetMap](https://www.openstreetmap.org/copyright). Images satellite : Esri, Maxar, Earthstar Geographics. Contour du Togo : Natural Earth.

Les auteurs et licences des photos et vidéos sont sur la page `/credits` et dans `frontend/lib/credits.ts`. Les images ont été recadrées ou compressées. Certaines licences (CC BY-SA) demandent de garder ces mentions.
