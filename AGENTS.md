# carte-fh-next

Fork Next.js de la Carte des Faisceaux Hertziens (carte-fh.lafibre.info), publié sur carte-fh.fr. Commandes et fonctionnement : `README.md`.

## Conventions

- JavaScript uniquement (`.jsx` pour composants et pages, `.js` sinon), aucun alias de chemin : imports relatifs.
- Noms en anglais, commentaires en français.
- Règle métier vérifiable dans `src/lib/` avec un test dans `__tests__/` (`npm test`) ; `src/services/` parle au monde extérieur.
- Après `npx shadcn add`, lancer `node scripts/shadcn-relative.mjs` : la CLI écrit des imports `@/…`.
- Ne pas builder pendant le développement, ne pas committer sans demande.

## Invariants

- Pas de base de données : instantanés ANFR gardés en mémoire ; tout index calculé sur un instantané passe par `perSnapshot()`.
- `data/` ne va ni dans git ni dans l'image Docker.
- Les API `app/api/{liens,supports,profil}` gardent le contrat JSON des scripts PHP d'origine.
- Audience (`src/services/visitLog.js`) : ni cookie ni IP.
- Toute couche Leaflet prend son plan dans `panes.js`.

## Domaine ANFR

- L'ANFR ne publie que des antennes : les liaisons sont reconstituées (`src/lib/fhPairing.js`). Toucher aux seuils de `PAIRING` demande de remesurer le taux d'appariement sur un export réel (référence : 92 %).
- Une antenne se reconnaît au couple (station, AER_ID) : AER_ID n'est pas unique seul. Son identifiant public est le plus petit EMR_ID de ses émetteurs.
- Fichiers en latin1 avec quelques lignes en UTF-8 (`fixEncoding`).
- Statuts d'une liaison : 1 résolue, 2 non résolue, 4 activée, 8 non activée. Bit i de `bande_code` = `FH_BANDS[i]`.
