// Exports ANFR publiés sur data.gouv.fr : une paire d'archives par mois,
// `AAAAMMJJ-export-etalab-data.zip` et `AAAAMMJJ-export-etalab-ref.zip`, toutes
// conservées dans le même jeu de données.

export const DATASET_API =
    "https://www.data.gouv.fr/api/1/datasets/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/";

// Seules les archives de ce jeu de données sont téléchargées : le script ne suit
// pas une URL quelconque que renverrait l'API.
export const ALLOWED_PREFIX =
    "https://static.data.gouv.fr/resources/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/";

const FILE_RE = /\/(\d{8})-export-etalab-(data|ref)\.zip$/;

/** Mois (AAAAMM) et date (AAAA-MM-JJ) d'un export d'après son horodatage AAAAMMJJ. */
export function exportStamp(stamp) {
    return { month: stamp.slice(0, 6), date: `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}` };
}

/**
 * Paires complètes (data + ref) trouvées dans les ressources du jeu de données,
 * de la plus récente à la plus ancienne. Si un mois a été republié, la dernière
 * publication l'emporte.
 */
export function listExports(resources) {
    const byStamp = new Map();
    for (const r of resources || []) {
        const url = String(r.url || "");
        const m = FILE_RE.exec(url);
        if (!m || !url.startsWith(ALLOWED_PREFIX)) continue;
        const [, stamp, kind] = m;
        const entry = byStamp.get(stamp) || { stamp, ...exportStamp(stamp) };
        const published = Date.parse(r.last_modified) || 0;
        if (!entry[kind] || published > entry[`${kind}Published`]) {
            entry[kind] = url;
            entry[`${kind}Published`] = published;
        }
        byStamp.set(stamp, entry);
    }
    return [...byStamp.values()]
        .filter((e) => e.data && e.ref)
        .sort((a, b) => b.stamp.localeCompare(a.stamp))
        .map(({ stamp, month, date, data, ref }) => ({ stamp, month, date, dataUrl: data, refUrl: ref }));
}
