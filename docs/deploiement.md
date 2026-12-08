# Déploiement sur le serveur de rncmobile

carte-fh.fr tourne sur le même serveur que rncmobile-next, dans un conteneur de
plus de son `docker-compose.yml`, derrière le même nginx-proxy-manager. Le
schéma de déploiement est le même : GitHub Actions se connecte au serveur en SSH,
met à jour un clone du dépôt et y construit l'image.

Différence notable avec rncmobile : **aucune base de données**. Les données sont
des instantanés ANFR (`/data/anfr/AAAAMM.json.gz`) lus à l'exécution, dans un
volume. Le build n'a donc besoin d'aucun secret ni du réseau de l'hôte.

## 1. Service à ajouter au docker-compose.yml du serveur

```yaml
    carte_fh_app:
        image: carte-fh-next:local
        container_name: carte-fh-next
        restart: always
        security_opt:
            - no-new-privileges:true
        # Construite ici, jamais tirée d'un registre.
        pull_policy: never
        build:
            # Clone du dépôt maintenu par le workflow GitHub Actions
            # (secret SERVER_SRC_DIR, par défaut $APP_DIR/carte-fh-source).
            context: ./carte-fh-source
            dockerfile: docker/Dockerfile
            # Cible explicite : sans elle, docker build prend la dernière étape du Dockerfile.
            target: runner
            args:
                NEXT_PUBLIC_BASE_URL: https://carte-fh.fr
        environment:
            NEXT_PUBLIC_BASE_URL: https://carte-fh.fr
            # Page d'audience /admin/stats (fermée tant que ces deux variables manquent)
            ADMIN_USER: ${CARTE_FH_ADMIN_USER}
            ADMIN_PASS: ${CARTE_FH_ADMIN_PASS}
            # Sel de l'empreinte quotidienne des visiteurs : une chaîne aléatoire fixe
            ANALYTICS_SALT: ${CARTE_FH_ANALYTICS_SALT}
            # ANALYTICS_RETENTION_DAYS: 90
        volumes:
            # Instantanés ANFR et cache des noms de communes.
            - ./docker/carte-fh:/data
        networks:
            - backend_network
```

Le conteneur tourne sous l'utilisateur `nextjs` (uid 1001) : le dossier du volume
doit lui appartenir.

```bash
mkdir -p docker/carte-fh/anfr docker/carte-fh/imports
docker run --rm -v "$PWD/docker/carte-fh:/d" alpine:3 sh -c "chown -R 1001:1001 /d && chmod 777 /d/imports"
```

Les variables `CARTE_FH_*` vont dans le `.env` à côté du docker-compose.yml
(`openssl rand -hex 16` pour le sel). Les pages vues sont journalisées dans
`visits/` du volume, un fichier NDJSON par mois, purgé au-delà de 90 jours.

`imports/` reste ouvert en écriture pour pouvoir y déposer les archives depuis le
compte du serveur.

## 2. Proxy

L'interface d'administration de nginx-proxy-manager (port 81) n'est pas publiée :
y accéder par un tunnel SSH vers l'IP du conteneur sur `backend_network`.

```bash
ssh -L 8181:$(ssh rncmobile docker inspect nginx_proxy --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'):81 rncmobile
```

Puis http://npm.localhost:8181. Y créer un « Proxy Host » `carte-fh.fr` (et `www.carte-fh.fr`)
vers `http://carte-fh-next:3000`, avec un certificat Let's Encrypt. Le conteneur
est sur `backend_network`, comme le proxy.

## 3. Secrets GitHub du dépôt carte-fh-next

Les mêmes que ceux de rncmobile-next pour l'accès SSH :

| Secret | Valeur |
|---|---|
| `SERVER_IP`, `SERVER_USER`, `SSH_PRIVATE_KEY` | accès SSH au serveur |
| `SERVER_APP_DIR` | dossier du `docker-compose.yml` |
| `SERVER_SRC_DIR` | facultatif, défaut `$SERVER_APP_DIR/carte-fh-source` |
| `SERVER_COMPOSE_SERVICE` | facultatif, défaut `carte_fh_app` |

Le workflow (`.github/workflows/deploy.yml`) se déclenche à chaque push sur `master`.

## 4. Données ANFR

### Mise à jour automatique

Un cron du compte `rncmobile` lance chaque jour :

```bash
docker compose exec -T carte_fh_app node /opt/import/scripts/import-anfr.mjs --latest
```

Le script interroge l'API de data.gouv.fr, prend la paire d'archives la plus
récente (`AAAAMMJJ-export-etalab-data.zip` et `-ref.zip`) et ne fait rien si cet
export est déjà importé. Sinon il télécharge les deux archives dans un dossier
temporaire de `/data`, écrit `/data/anfr/AAAAMM.json.gz`, puis supprime les
archives. Le site prend le nouveau mois en compte sans redémarrage. L'ANFR publie
un export par mois, en général dans la première semaine.

Ligne de crontab (`crontab -e`), journal dans `~/carte-fh-import.log` :

```cron
30 6 * * * cd /home/rncmobile && docker compose exec -T carte_fh_app node /opt/import/scripts/import-anfr.mjs --latest >> /home/rncmobile/carte-fh-import.log 2>&1
```

### À la main

- Tout l'historique publié (avril 2015 → aujourd'hui, environ 140 mois) :
  `… import-anfr.mjs --all`. Les mois déjà importés sont sautés, un mois en échec
  n'arrête pas les suivants. Compter une heure et demie, et environ 7 Go de téléchargement
  (les archives sont supprimées au fur et à mesure) pour ~700 Mo d'instantanés.
- Un mois publié précis : `… import-anfr.mjs --month 201809`.
- `--force` réimporte un mois déjà présent.
- Statistiques de la page `/stats` : chaque import les écrit pour son mois
  (`/data/anfr/stats/AAAAMM.json`). Pour les mois importés avant leur arrivée :
  `docker compose exec -T carte_fh_app node /opt/import/scripts/build-stats.mjs`
  (moins d'une seconde par mois ; `--force` recalcule tout).

Les exports d'avant 2019 n'ont ni `SUP_ID` dans `SUP_ANTENNE` ni date de mise en
service des émetteurs : le support est alors déduit de la station, et la date de
mise en service est celle de la station. Le taux d'appariement y est plus bas
(75 % en mai 2015, contre 92 % en 2026) : les deux bouts d'une partie des liaisons
y sont déclarés dans des bandes différentes, et ne sont volontairement pas reliés.
- Des archives téléchargées soi-même, déposées dans `docker/carte-fh/imports/` :

```bash
docker compose exec -T carte_fh_app node /opt/import/scripts/import-anfr.mjs \
    /data/imports/20261031-export-etalab-data.zip /data/imports/20261031-export-etalab-ref.zip
```
