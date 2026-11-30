import { destinationPoint } from "./geo.js";

const KM_PER_DEG_LAT = 111.2;

/**
 * Index spatial en grille régulière (pas en degrés). Les requêtes renvoient les
 * éléments des cellules touchées, sans filtrage exact : c'est à l'appelant de
 * vérifier la distance ou l'angle qui l'intéressent.
 *
 * - items : éléments à indexer
 * - position : élément → [lat, lon], ou null pour l'ignorer
 */
export function createGrid(items, position, cellDeg = 0.05) {
    const cells = new Map();
    const cellOf = (deg) => Math.floor(deg / cellDeg);
    for (const item of items) {
        const p = position(item);
        if (!p) continue;
        const key = `${cellOf(p[0])}:${cellOf(p[1])}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(item);
    }

    // Clés des cellules couvrant le carré de demi-côté `km` autour du point.
    function addCellsAround(keys, lat, lon, km) {
        const dLat = km / KM_PER_DEG_LAT;
        const dLon = km / (KM_PER_DEG_LAT * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
        for (let i = cellOf(lat - dLat); i <= cellOf(lat + dLat); i++) {
            for (let j = cellOf(lon - dLon); j <= cellOf(lon + dLon); j++) keys.add(`${i}:${j}`);
        }
    }

    function collect(keys) {
        const out = [];
        for (const key of keys) {
            const cell = cells.get(key);
            if (cell) for (const item of cell) out.push(item);
        }
        return out;
    }

    return {
        size: items.length,
        /** Éléments à moins de `km` (environ) du point. */
        near(lat, lon, km) {
            const keys = new Set();
            addCellsAround(keys, lat, lon, km);
            return collect(keys);
        },
        /**
         * Éléments du cône partant du point dans l'azimut `az`, d'ouverture
         * ±halfAngleDeg, jusqu'à maxKm. Chaque élément n'est renvoyé qu'une fois.
         */
        alongRay(lat, lon, az, maxKm, halfAngleDeg, minWidthKm = 1) {
            const keys = new Set();
            const stepKm = Math.max(0.5, (cellDeg * KM_PER_DEG_LAT) / 2);
            const tan = Math.tan((halfAngleDeg * Math.PI) / 180);
            for (let d = 0; d <= maxKm + stepKm; d += stepKm) {
                const [pLat, pLon] = d === 0 ? [lat, lon] : destinationPoint(lat, lon, az, Math.min(d, maxKm));
                addCellsAround(keys, pLat, pLon, Math.max(minWidthKm, Math.min(d, maxKm) * tan) + stepKm / 2);
            }
            return collect(keys);
        },
    };
}
