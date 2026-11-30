import { angleDiffDeg, bearingDeg, destinationPoint, distanceKm } from "./geo.js";

// L'ANFR publie des antennes, pas des liaisons : une liaison se reconstitue en
// cherchant, chez le même exploitant, l'antenne qui pointe en retour vers celle
// qu'on regarde. Ces seuils règlent cette reconstitution.
export const PAIRING = {
    // Portée maximale d'un bond FH recherché.
    maxKm: 120,
    // Écart d'azimut toléré à chaque extrémité. Les coordonnées ANFR sont
    // arrondies à la seconde (~30 m) : sur un bond court, cela suffit à fausser
    // l'azimut calculé de plusieurs degrés, d'où le terme qui dépend de la distance.
    minToleranceDeg: 2.5,
    positionErrorKm: 0.1,
    // Pas de la grille spatiale et du parcours le long de l'azimut.
    cellDeg: 0.02,
    stepKm: 1,
    // Longueur tracée pour une antenne dont on n'a pas trouvé le vis-à-vis.
    unresolvedKm: 3,
};

export const STAT = { RESOLVED: 1, UNRESOLVED: 2, ACTIVE: 4, INACTIVE: 8 };

const cellKey = (adm, lat, lon) => `${adm}:${Math.floor(lat / PAIRING.cellDeg)}:${Math.floor(lon / PAIRING.cellDeg)}`;

function buildGrid(antennas) {
    const grid = new Map();
    for (const a of antennas) {
        const key = cellKey(a.adm, a.lat, a.lon);
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(a);
    }
    return grid;
}

// Cellules traversées par le rayon partant de `a` dans son azimut, avec leurs voisines.
function cellsAlongRay(a) {
    const keys = new Set();
    const latCell = (lat) => Math.floor(lat / PAIRING.cellDeg);
    const lonCell = (lon) => Math.floor(lon / PAIRING.cellDeg);
    for (let d = 0; d <= PAIRING.maxKm; d += PAIRING.stepKm) {
        const [lat, lon] = d === 0 ? [a.lat, a.lon] : destinationPoint(a.lat, a.lon, a.az, d);
        const i = latCell(lat);
        const j = lonCell(lon);
        for (let di = -1; di <= 1; di++) {
            for (let dj = -1; dj <= 1; dj++) keys.add(`${a.adm}:${i + di}:${j + dj}`);
        }
    }
    return keys;
}

function toleranceDeg(distKm) {
    return Math.max(PAIRING.minToleranceDeg, (Math.atan(PAIRING.positionErrorKm / distKm) * 180) / Math.PI);
}

// Score d'un couple d'antennes (plus petit = meilleur), ou null s'il est exclu.
export function pairScore(a, b) {
    if (a.adm !== b.adm || a.syst !== b.syst || a.sup === b.sup) return null;
    if (a.az === null || b.az === null) return null;
    // Une liaison se fait dans une même bande ; une bande inconnue (bit 0) ne départage rien.
    if (a.bands > 1 && b.bands > 1 && (a.bands & b.bands & ~1) === 0) return null;
    const dist = distanceKm(a.lat, a.lon, b.lat, b.lon);
    if (dist < 0.02 || dist > PAIRING.maxKm) return null;
    const tol = toleranceDeg(dist);
    const errA = angleDiffDeg(bearingDeg(a.lat, a.lon, b.lat, b.lon), a.az);
    const errB = angleDiffDeg(bearingDeg(b.lat, b.lon, a.lat, a.lon), b.az);
    if (errA > tol || errB > tol) return null;
    return (errA + errB) / tol + dist / PAIRING.maxKm;
}

function linkStatus(resolved, active) {
    return (resolved ? STAT.RESOLVED : STAT.UNRESOLVED) | (active ? STAT.ACTIVE : STAT.INACTIVE);
}

/**
 * Reconstitue les liaisons à partir des antennes FH.
 * Chaque antenne : { id, sup, adm, syst, lat, lon, az, bands, active, tpo, nat }.
 * Une antenne n'appartient qu'à une liaison ; les couples sont retenus du
 * meilleur score au moins bon.
 */
export function pairAntennas(antennas) {
    const grid = buildGrid(antennas);
    const candidates = [];
    for (const a of antennas) {
        if (a.az === null) continue;
        for (const key of cellsAlongRay(a)) {
            const cell = grid.get(key);
            if (!cell) continue;
            for (const b of cell) {
                if (b.id <= a.id) continue;
                const score = pairScore(a, b);
                if (score !== null) candidates.push({ a, b, score });
            }
        }
    }
    candidates.sort((x, y) => x.score - y.score);

    const used = new Set();
    const links = [];
    for (const { a, b } of candidates) {
        if (used.has(a.id) || used.has(b.id)) continue;
        used.add(a.id);
        used.add(b.id);
        const common = a.bands & b.bands;
        links.push({
            coords: [
                [a.lat, a.lon],
                [b.lat, b.lon],
            ],
            ope: a.adm,
            syst: a.syst,
            band: common || a.bands | b.bands,
            stat: linkStatus(true, a.active && b.active),
            lenKm: distanceKm(a.lat, a.lon, b.lat, b.lon),
            nos_sup: [a.sup, b.sup],
            nos_ant: [a.id, b.id],
            props: [a.tpo, b.tpo],
            nats: [a.nat, b.nat],
        });
    }
    for (const a of antennas) {
        if (used.has(a.id) || a.az === null) continue;
        links.push({
            coords: [[a.lat, a.lon], destinationPoint(a.lat, a.lon, a.az, PAIRING.unresolvedKm)],
            ope: a.adm,
            syst: a.syst,
            band: a.bands,
            stat: linkStatus(false, a.active),
            lenKm: PAIRING.unresolvedKm,
            nos_sup: [a.sup],
            nos_ant: [a.id],
            props: [a.tpo],
            nats: [a.nat],
        });
    }
    return links;
}
