import { bandLabels } from "./fhBands.js";
import { STAT } from "./fhPairing.js";
import { distanceKm } from "./geo.js";

const SYSTEMS = ["FH", "FH ABI", "BLR 3 GHz"];

/**
 * Liaisons renvoyées par queryLinks (objet code → liaison) en FeatureCollection
 * GeoJSON (RFC 7946 : coordonnées [lon, lat]).
 */
export function linksToGeoJson(liens, { refs, month }) {
    const features = Object.entries(liens).map(([code, l]) => {
        const resolved = (l.stat & STAT.RESOLVED) !== 0;
        const active = (l.stat & STAT.ACTIVE) !== 0;
        const [a, b] = [l.coords[0], l.coords.at(-1)];
        return {
            type: "Feature",
            id: code,
            geometry: { type: "LineString", coordinates: l.coords.map(([lat, lon]) => [lon, lat]) },
            properties: {
                exploitant_id: l.ope,
                exploitant: refs.exploitants[l.ope] ?? String(l.ope),
                systeme: SYSTEMS[l.syst] ?? String(l.syst),
                bandes: bandLabels(l.band),
                bande_code: l.band,
                statut: l.stat,
                resolue: resolved,
                activee: active,
                // Une antenne sans vis-à-vis est tracée sur une longueur conventionnelle.
                longueur_km: resolved ? Math.round(distanceKm(a[0], a[1], b[0], b[1]) * 100) / 100 : null,
                antennes: l.nos_ant,
                supports: l.nos_sup,
            },
        };
    });
    return { type: "FeatureCollection", name: `carte-fh-${month}`, features };
}
