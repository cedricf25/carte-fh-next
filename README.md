# carte-fh.fr — Carte des Faisceaux Hertziens

Fork de la [Carte des Faisceaux Hertziens](https://carte-fh.lafibre.info/) de
[@buchanan_](https://twitter.com/buchanan_) (code d'origine :
[buchanan-fh/carte-fh](https://github.com/buchanan-fh/carte-fh), PHP, 2015-2018),
porté sur Next.js, interface réécrite en React avec shadcn/ui et Leaflet 1.9.
Licence CC BY-SA 4.0, comme l'original.

La carte affiche les liaisons FH déclarées à l'ANFR, par exploitant, bande et
statut, avec la fiche de chaque support et le profil altimétrique des bonds.

## Démarrer

```bash
npm install
npm run import:anfr -- ~/Téléchargements/20261031-export-etalab-data.zip ~/Téléchargements/20261031-export-etalab-ref.zip
npm run dev
```

Puis http://carte-fh.localhost:3300.

| Commande | Usage |
|---|---|
| `npm run dev` | Serveur de développement (port 3300) |
| `npm run import:anfr -- <data.zip> <ref.zip>` | Importe un export ANFR en instantané mensuel |
| `npm run import:anfr -- --latest` | Télécharge et importe le dernier export publié, s'il manque |
| `npm run import:anfr -- --month AAAAMM` | Télécharge et importe l'export d'un mois donné |
| `npm run import:anfr -- --all` | Télécharge et importe tous les mois publiés depuis 2015 qui manquent |
| `npm run stats` | Calcule les statistiques des mois qui n'en ont pas (`-- --force` : tous) |
| `npm run history` | (Re)construit les nouveautés mensuelles et l'historique des antennes (`--force` : tout recalculer) |
| `npm test` | Tests unitaires (`node:test`) |
| `npm run lint` | ESLint |

## Données

Source : [installations radioélectriques de plus de 5 watts](https://www.data.gouv.fr/fr/datasets/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/)
(ANFR, data.gouv.fr), le même jeu que celui qu'importe rncmobile-next, mais complet :
tous les exploitants (Orange, TDF, SNCF, RTE…), pas seulement les opérateurs mobiles.

L'ANFR publie des **antennes**, pas des liaisons. L'import retient les émetteurs FH,
FH ABI et BLR 3 GHz, puis reconstitue chaque liaison en appariant les antennes d'un
même exploitant, dans la même bande, qui pointent l'une vers l'autre
(`src/lib/fhPairing.js`). Sur l'export d'octobre 2026 : 86 736 antennes, 40 057
liaisons appariées (92 % des antennes), 6 596 antennes sans vis-à-vis, tracées en
pointillés dans leur azimut.

Chaque import produit `data/anfr/AAAAMM.json.gz` ; le sélecteur de date de la carte
navigue entre les mois importés.

## Statistiques

La page `/stats` (lien depuis l'en-tête du panneau de la carte) suit l'évolution
des liaisons d'un mois importé à l'autre : nombre de liaisons, principaux
exploitants, part de chaque bande, longueur des bonds, taux d'appariement, et le
détail par exploitant du dernier mois.

Chaque import écrit, à côté de l'instantané, `data/anfr/stats/AAAAMM.json` : un
résumé de quelques Ko calculé par `src/lib/snapshotStats.js` (antennes, liaisons
appariées, antennes sans vis-à-vis, taux d'appariement, part de liaisons en
service, km cumulés, longueur moyenne et médiane, puis par exploitant et par
bande). La page ne lit que ces résumés, jamais les instantanés. `npm run stats`
calcule ceux qui manquent (mois importés avant cette page, ou réimportés).

Profils altimétriques et recherche de lieu : Géoplateforme IGN (sans clé) ; hors de la
couverture du RGE ALTI (Nouvelle-Calédonie, Polynésie, Wallis-et-Futuna), relief
Copernicus 90 m par l'API Open-Meteo.

### Sites mobiles

L'export contient aussi les émetteurs des réseaux mobiles. L'import en retient, par
station, les technologies présentes (`src/lib/mobileSites.js` : GSM → 2G, UMTS → 3G,
LTE → 4G, 5G NR → 5G ; réseaux privés « P », GSM-R, BLR et expérimentations écartés),
puis les rattache par SUP_SUPPORT aux supports FH : champ optionnel
`mob: [[ADM_ID, masque], …]` des supports de l'instantané (bit 0 = 2G … bit 3 = 5G).
`/api/supports` le renvoie dans `sites_mobiles`, la fiche support l'affiche (« Site
mobile : Orange 4G/5G, SFR 4G »), la bulle d'une liaison signale la collecte probable
d'un site mobile de l'exploitant du FH, et le filtre « Extrémité sur un site mobile »
(`site_mobile=1` sur `/api/liens`) ne garde que ces liaisons. Les instantanés importés
avant cet ajout n'ont pas le champ : ni ligne ni mention, et le filtre n'y montre rien
(réimporter le mois avec `--force`). En octobre 2026, 33 961 des 39 801 supports FH
(85 %) portent un site mobile.

## Réseau connexe, vis-à-vis probables, export GeoJSON

Côté client : `components/map/Network.jsx` (réseau connexe) et `Popups.jsx`
(vis-à-vis probables) ; l'export GeoJSON est un lien du panneau (`ControlPanel.jsx`).

- **Réseau connexe** (bouton dans la bulle d'une liaison et dans la fiche support,
  par exploitant) : surligne les liaisons appariées de l'exploitant reliées de
  proche en proche au support, avec le nombre de supports, de bonds et les km
  cumulés. `GET /api/reseau?no_sup=…&op=6|137&date=AAAAMM` (`op` absent :
  l'exploitant le plus présent sur le support) ; au-delà de 3 000 bonds
  (`NETWORK.maxLinks`, `&max=` pour moins), le parcours s'arrête et la réponse
  porte `tronque: true`. Logique : `src/lib/networkGraph.js`.
- **Vis-à-vis probables** (bulle d'une antenne sans vis-à-vis, en pointillés) :
  les 5 antennes les plus plausibles en face, avec des critères plus larges que
  l'appariement (12° d'écart de visée, autre exploitant ou antenne déjà appariée
  pénalisés) et un score sur 100 dont chaque pénalité est détaillée. Un clic trace
  le bond hypothétique. `GET /api/orphelines?id=<id antenne>&date=AAAAMM`.
  Logique : `src/lib/orphanCandidates.js`, index en grille `src/lib/spatialGrid.js`.
- **Export GeoJSON** (lien sous le sélecteur de date) : les liaisons affichées,
  avec les mêmes filtres, emprise et limitation que la carte :
  `/api/liens?…&format=geojson` (paramètres de la carte). Propriétés : exploitant,
  système, bandes, statut, longueur (null pour une antenne sans vis-à-vis), ids
  d'antennes et de supports.

## Analyse radio du profil

`/api/profil` joint au profil d'un bond une analyse (`src/lib/fresnel.js`) que le
graphique superpose au relief : ligne de visée, première zone de Fresnel (F1) et
relief corrigé de la courbure terrestre (k = 4/3), avec le dégagement minimal en
mètres et en % du rayon de F1, la position de l'obstacle le plus critique et un
verdict : **dégagé** (au moins 60 % de F1 libre partout), **partiellement obstrué**
(visée libre, F1 entamée) ou **à vue obstruée**.

- Liaison : antennes à leur hauteur déclarée (à défaut, en haut du support) ;
  fréquence = centre de la bande la plus basse de la liaison.
- Profil libre (outil de mesure, deux points) : hauteurs d'antenne et fréquence
  (champ libre ou liste des bandes FH) se règlent sur le graphique, l'analyse se
  recalcule à chaque changement. Paramètres `h1`, `h2` (m, `h1` à l'extrémité
  ouest), `freq` (GHz) ; `k` est accepté dans les deux cas.

Champs ajoutés à la feature `elevation` : `freq_ghz` et `analysis` =
`{ distanceM, freqGhz, k, clearanceM, clearancePct, f1RadiusM, obstacleM, verdict, series }`,
où `verdict` vaut `clear`, `partial`, `obstructed` ou `visible` (sans fréquence) et
`series` donne, point par point, `dist`, `ground` (corrigé de la courbure), `los`,
`f1Lower` et `f1Upper`. Le relief est celui du RGE ALTI : ni bâtiments ni végétation.

### Nouveautés et historique

Après chaque import, `scripts/build-history.mjs` (aussi `npm run history`) compare
chaque mois au mois importé précédent, quel qu'il soit (`src/lib/snapshotDiff.js`) :

- `data/anfr/diff/AAAAMM.json.gz` : liaisons ajoutées, démontées et modifiées (bande,
  hauteur, azimut, activation, appariement, exploitant), avec coordonnées, exploitant
  et code INSEE de chaque extrémité (celles d'une liaison démontée viennent du mois
  précédent), plus les antennes ajoutées, retirées et modifiées. Une liaison est
  identifiée par ses antennes (`12_34`, `12_` sans vis-à-vis) ; si l'une d'elles
  existait déjà sous une autre liaison, c'est un changement d'appariement.
- `data/anfr/history.json.gz` : par antenne, premier et dernier mois vus, dernier état
  connu et changements datés (dont disparitions et retours).

Le calcul est incrémental : seuls les mois nouveaux ou réimportés sont recalculés,
et l'historique n'est reconstruit depuis le début que si un mois déjà replié a changé.

Sur la carte, l'interrupteur « Nouveautés du mois » trace en surimpression, pour le
mois affiché, les liaisons ajoutées (vert), démontées (rouge, pointillés) et modifiées
(orange), avec les filtres d'exploitants et de bandes. La fiche support affiche
l'historique de ses antennes (`/api/historique?no_sup=`).

Flux Atom : `/flux`, une entrée par mois avec les liaisons ajoutées et démontées.
Filtres facultatifs `?dep=70` (département du support, `2A`/`2B`, `20` pour les deux,
`971`…) et `?op=<ADM_ID>` (plusieurs : `op=6|137`). L'icône du panneau ouvre le flux
avec les exploitants et la zone choisis.

## Déploiement

Conteneur sur le serveur de rncmobile : voir [docs/deploiement.md](docs/deploiement.md).
