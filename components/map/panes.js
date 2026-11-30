// Plans de la carte, au-dessus des tuiles (200) et sous les infobulles Leaflet (650) :
// liaisons, puis surimpressions (réseau connexe, nouveautés, vis-à-vis, mesure), puis supports.
export const PANES = { links: "fhLinks", overlay: "fhOverlay", supports: "fhSupports" };
const Z_INDEX = { fhLinks: 410, fhOverlay: 420, fhSupports: 430 };

/** Crée les plans s'ils manquent ; chaque couche l'appelle avant d'en utiliser un. */
export function ensurePanes(map) {
    for (const [name, z] of Object.entries(Z_INDEX)) {
        if (!map.getPane(name)) map.createPane(name).style.zIndex = String(z);
    }
}
