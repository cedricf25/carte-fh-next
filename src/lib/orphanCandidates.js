import { PAIRING, STAT } from "./fhPairing.js";
import { bandLabels } from "./fhBands.js";
import { angleDiffDeg, bearingDeg, distanceKm } from "./geo.js";
import { createGrid } from "./spatialGrid.js";

// Recherche d'un vis-à-vis pour une antenne que l'appariement (fhPairing.js) a
// laissée seule. Les critères y sont relâchés : ce ne sont que des hypothèses,
// classées par un score dont chaque pénalité est détaillée.
export const ORPHAN_SEARCH = {
    maxKm: PAIRING.maxKm,
    // Écart de visée toléré à chaque extrémité (2,5° pour l'appariement).
    maxAzErrDeg: 12,
    limit: 5,
    cellDeg: 0.05,
    // Pénalités, sur un score de 100.
    penalty: {
        perAzDeg: 2,
        atMaxKm: 10,
        unknownBand: 5,
        otherOperator: 30,
        otherSystem: 10,
        alreadyPaired: 20,
    },
};

/**
 * Index des antennes placées (avec leur position et leur statut d'appariement),
 * à construire une fois par instantané.
 */
export function buildOrphanIndex(snapshot) {
    const paired = new Set();
    for (const l of snapshot.links) if (l.stat & STAT.RESOLVED) for (const id of l.nos_ant) paired.add(id);
    const placed = [];
    const byId = new Map();
    for (const a of snapshot.antennas) {
        const s = snapshot.supports[a.sup];
        if (!s) continue;
        const p = { ...a, lat: s.lat, lon: s.lon, paired: paired.has(a.id) };
        placed.push(p);
        byId.set(a.id, p);
    }
    const grid = createGrid(
        placed.filter((a) => a.az !== null),
        (a) => [a.lat, a.lon],
        ORPHAN_SEARCH.cellDeg,
    );
    return { grid, byId };
}

const round1 = (v) => Math.round(v * 10) / 10;
const fr1 = (v) => String(round1(v)).replace(".", ",");

/**
 * Score (0-100, plus haut = plus probable) du bond hypothétique a → b, avec le
 * détail des pénalités, ou null si b est exclu.
 */
export function candidateScore(a, b, opts = ORPHAN_SEARCH) {
    if (b.id === a.id || b.sup === a.sup || a.az === null || b.az === null) return null;
    const known = (a.bands & ~1) !== 0 && (b.bands & ~1) !== 0;
    if (known && (a.bands & b.bands & ~1) === 0) return null;
    const dist = distanceKm(a.lat, a.lon, b.lat, b.lon);
    if (dist < 0.02 || dist > opts.maxKm) return null;
    // Même marge que l'appariement pour l'arrondi des coordonnées sur les bonds courts.
    const tol = Math.max(opts.maxAzErrDeg, (Math.atan(PAIRING.positionErrorKm / dist) * 180) / Math.PI);
    const errA = angleDiffDeg(bearingDeg(a.lat, a.lon, b.lat, b.lon), a.az);
    const errB = angleDiffDeg(bearingDeg(b.lat, b.lon, a.lat, a.lon), b.az);
    if (errA > tol || errB > tol) return null;

    const p = opts.penalty;
    const sameOpe = a.adm === b.adm;
    const common = a.bands & b.bands & ~1;
    const details = [
        { critere: "Visée de l'antenne", valeur: `${fr1(errA)}° d'écart`, penalite: p.perAzDeg * errA },
        { critere: "Visée du vis-à-vis", valeur: `${fr1(errB)}° d'écart`, penalite: p.perAzDeg * errB },
        { critere: "Distance", valeur: `${fr1(dist)} km`, penalite: (p.atMaxKm * dist) / opts.maxKm },
        {
            critere: "Bande",
            valeur: known ? bandLabels(common).join(" + ") : "inconnue d'un côté",
            penalite: known ? 0 : p.unknownBand,
        },
        { critere: "Exploitant", valeur: sameOpe ? "le même" : "différent", penalite: sameOpe ? 0 : p.otherOperator },
        { critere: "Système", valeur: a.syst === b.syst ? "le même" : "différent", penalite: a.syst === b.syst ? 0 : p.otherSystem },
        { critere: "Vis-à-vis", valeur: b.paired ? "déjà apparié" : "sans vis-à-vis", penalite: b.paired ? p.alreadyPaired : 0 },
    ].map((d) => ({ ...d, penalite: round1(d.penalite) }));
    const total = details.reduce((s, d) => s + d.penalite, 0);
    return { score: Math.max(0, Math.round(100 - total)), dist, errA, errB, details };
}

/**
 * Vis-à-vis probables de l'antenne `antennaId`, du plus au moins probable.
 * Renvoie null si l'antenne est inconnue.
 */
export function findOrphanCandidates(index, antennaId, opts = ORPHAN_SEARCH) {
    const a = index.byId.get(antennaId);
    if (!a) return null;
    if (a.az === null) return { antenna: a, candidates: [] };
    const scored = [];
    for (const b of index.grid.alongRay(a.lat, a.lon, a.az, opts.maxKm, opts.maxAzErrDeg)) {
        const s = candidateScore(a, b, opts);
        if (s) scored.push({ antenna: b, ...s });
    }
    scored.sort((x, y) => y.score - x.score || x.dist - y.dist);
    return { antenna: a, candidates: scored.slice(0, opts.limit) };
}
