# carte-fh.fr — Carte des Faisceaux Hertziens

Fork de la [Carte des Faisceaux Hertziens](https://carte-fh.lafibre.info/) de
[@buchanan_](https://twitter.com/buchanan_) (code d'origine :
[buchanan-fh/carte-fh](https://github.com/buchanan-fh/carte-fh), PHP, 2015-2018),
porté sur Next.js. Licence CC BY-SA 4.0, comme l'original.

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

Fond de carte par défaut (Plan IGN, sauf 986, 987, 988 sur OSM), profils altimétriques
et recherche de lieu : Géoplateforme IGN (sans clé).

## Déploiement

Conteneur sur le serveur de rncmobile : voir [docs/deploiement.md](docs/deploiement.md).
