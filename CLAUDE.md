# CLAUDE.md

Fork Next.js de la Carte des Faisceaux Hertziens (carte-fh.lafibre.info), publié
sur carte-fh.fr. Voir README.md pour le fonctionnement et les commandes.

## Conventions (alignées sur rncmobile-next)

- **JavaScript uniquement**, pas de TypeScript. `.jsx` pour les composants et pages,
  `.js` pour le reste.
- **Aucun alias de chemin** : imports relatifs uniquement (`../../src/lib/…`).
- Variables et fichiers en anglais, commentaires en français, seulement pour un
  *pourquoi* que le code ne montre pas.
- Une règle métier vérifiable va dans `src/lib/` avec un test dans `__tests__/`
  (`npm test`) ; `src/services/` parle au monde extérieur (fichiers, cache).
- Ne pas builder pendant le développement.

## Architecture

- **Pas de base de données.** Les données sont des instantanés ANFR
  (`data/anfr/AAAAMM.json.gz`, `DATA_DIR` en production) produits par
  `scripts/import-anfr.mjs` et gardés en mémoire par `src/services/snapshotStore.js`.
  Chemins, lecture/écriture gzip atomique et cache relu au changement de fichier :
  `src/services/dataFiles.js`, partagé par le site et les scripts. Un index calculé
  sur un instantané passe par `perSnapshot()`.
- **Client React + shadcn/ui** (`components/map/`, Leaflet 1.9 via react-leaflet,
  chargé sans SSR). Composants shadcn dans `components/ui/`, en JS : après
  `npx shadcn add`, lancer `node scripts/shadcn-relative.mjs` (la CLI écrit des
  imports `@/…` alors que le projet n'a pas d'alias). État de la carte dans
  `components/map/store.jsx` (filtres, interface, survol : trois contextes pour que
  le survol ne redessine pas le panneau). Liaisons et supports gérés impérativement
  (`LinksLayer.jsx`, rendu canvas avec marge de clic) ; toute couche Leaflet prend
  son plan dans `panes.js`. Bulles = Popover Radix ancré au point de la carte
  (`MapPopover.jsx`). Chargements par `useJson` (`api.js`), nombres par `format.js`,
  boutons à icône par `IconButton.jsx`, couleur et groupe d'un exploitant par
  `operators.colorOf` / `groupOfAdm`.
- Les règles de l'interface reprises de l'original sont dans `src/lib/` avec tests :
  exploitants et zones (`operatorData.js`, `operators.js`), requêtes et adresse
  partageable (`mapQuery.js`, relue par `shareParams.js`), style des liaisons
  (`linkStyle.js`), mois (`months.js`).
- Audience : `proxy.js` journalise les pages vues (`src/services/visitLog.js`,
  NDJSON mensuel sous `DATA_DIR/visits`, sans cookie ni IP) et protège `/admin`
  par HTTP Basic (`ADMIN_USER`, `ADMIN_PASS`) ; page `/admin/stats`, agrégats dans
  `src/lib/visitStats.js`.
- Les API `app/api/{liens,supports,profil}` reprennent le contrat JSON des scripts
  PHP d'origine (`liens.php`, `supports.php`, `profil.php`).

## Domaine

- L'ANFR ne publie que des antennes. Une liaison est **reconstituée**
  (`src/lib/fhPairing.js`) : même exploitant, même système, bande commune,
  visées réciproques à quelques degrés près. Toucher aux seuils de `PAIRING`
  demande de remesurer le taux d'appariement sur un export réel (92 % en octobre 2026).
- Une antenne se reconnaît au couple (station, AER_ID) : **AER_ID n'est pas unique
  seul**. Son identifiant public est le plus petit EMR_ID de ses émetteurs.
- Les fichiers ANFR sont en latin1, mais quelques lignes y sont en UTF-8
  (`fixEncoding`).
- Codes de statut d'une liaison (hérités de l'original) : 1 résolue, 2 non résolue,
  4 activée, 8 non activée. Bandes : bit i de `bande_code` = `FH_BANDS[i]`.

## Règles de travail

- Ne pas committer sans que ce soit demandé.
- Les données importées (`data/`) ne vont jamais dans git ni dans l'image Docker.
