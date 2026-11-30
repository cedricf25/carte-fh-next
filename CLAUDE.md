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
- **L'interface est celle d'origine, servie telle quelle** : `public/legacy/`
  (Leaflet 1.3, plugins, `ope_zones.js`, `le_script.js`) et le balisage de
  `components/map/legacyMarkup.js`. Ces scripts partagent des globales et des
  `onclick` en attribut : un identifiant HTML renommé casse le script sans erreur
  au build. Les modifications apportées au script d'origine sont toutes commentées
  à l'endroit modifié.
- Les API `app/api/{liens,supports,profil}` reprennent le contrat JSON des scripts
  PHP d'origine (`liens.php`, `supports.php`, `profil.php`) : le client n'a pas
  changé de logique.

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
