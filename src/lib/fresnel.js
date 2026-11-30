import { FH_BANDS, bandCenterGhz } from "./fhBands.js";

const EARTH_RADIUS_M = 6371000;
const SPEED_OF_LIGHT = 299792458;

// Atmosphère standard : les ondes se courbent vers le sol, comme si la Terre
// avait un rayon 4/3 fois plus grand.
export const DEFAULT_K = 4 / 3;

// Règle usuelle d'ingénierie FH : 60 % du premier ellipsoïde libre suffit pour
// que l'obstacle n'ajoute quasiment pas d'affaiblissement.
export const CLEAR_RATIO = 0.6;

export const VERDICT = {
    CLEAR: "clear", // ≥ 60 % de F1 libre partout
    PARTIAL: "partial", // ligne de visée libre, mais F1 entamée
    OBSTRUCTED: "obstructed", // ligne de visée coupée
    VISIBLE: "visible", // ligne de visée libre, F1 non évaluée faute de fréquence
};

/** Rayon (m) de la n-ième zone de Fresnel à d1 et d2 mètres des extrémités. */
export function fresnelRadius(n, freqGhz, d1, d2) {
    if (!(freqGhz > 0) || !(d1 > 0) || !(d2 > 0)) return 0;
    const lambda = SPEED_OF_LIGHT / (freqGhz * 1e9);
    return Math.sqrt((n * lambda * d1 * d2) / (d1 + d2));
}

/** Renflement (m) de la Terre à d1 et d2 mètres des extrémités, pour un facteur k. */
export function earthBulge(d1, d2, k = DEFAULT_K) {
    if (!(d1 > 0) || !(d2 > 0)) return 0;
    return (d1 * d2) / (2 * k * EARTH_RADIUS_M);
}

/** Fréquence (GHz) d'une liaison : centre de la bande la plus basse de son masque, ou null. */
export function linkFrequencyGhz(bandeCode) {
    const band = FH_BANDS.find((b) => b.min !== null && bandeCode & (1 << b.bit));
    return band ? bandCenterGhz(band) : null;
}

const round1 = (v) => Math.round(v * 10) / 10;

/**
 * Analyse radio d'un bond.
 * points : [[distance depuis l'extrémité 1 (m), altitude du sol (m)], …], dans l'ordre ;
 * alt1, alt2 : altitudes des antennes (sol + hauteur) ; freqGhz : null si inconnue.
 *
 * Le point critique est celui où le dégagement rapporté au rayon de F1 est le plus
 * faible (ou, sans fréquence, où la ligne de visée passe au plus près du sol).
 * Les séries sont en mètres, sol corrigé de la courbure : la visée y est une droite.
 */
export function analyzeProfile({ points, alt1, alt2, freqGhz = null, k = DEFAULT_K }) {
    if (!Array.isArray(points) || points.length < 2) return null;
    const d0 = points[0][0];
    const total = points.at(-1)[0] - d0;
    if (!(total > 0)) return null;
    const freq = freqGhz > 0 ? freqGhz : null;

    const series = { dist: [], ground: [], los: [], f1Lower: [], f1Upper: [] };
    let critical = null;
    for (const [d, z] of points) {
        const x = d - d0;
        const los = alt1 + ((alt2 - alt1) * x) / total;
        const ground = z + earthBulge(x, total - x, k);
        const r1 = fresnelRadius(1, freq, x, total - x);
        series.dist.push(Math.round(x));
        series.ground.push(round1(ground));
        series.los.push(round1(los));
        if (freq) {
            series.f1Lower.push(round1(los - r1));
            series.f1Upper.push(round1(los + r1));
        }
        // Aux extrémités, l'antenne est sur son support : pas d'obstacle à évaluer.
        if (x <= 0 || x >= total) continue;
        const clearance = los - ground;
        const score = freq ? clearance / r1 : clearance;
        if (!critical || score < critical.score) critical = { score, clearance, r1, x };
    }
    if (!freq) {
        delete series.f1Lower;
        delete series.f1Upper;
    }
    if (!critical) return null;

    let verdict;
    if (critical.clearance < 0) verdict = VERDICT.OBSTRUCTED;
    else if (!freq) verdict = VERDICT.VISIBLE;
    else verdict = critical.score >= CLEAR_RATIO ? VERDICT.CLEAR : VERDICT.PARTIAL;

    return {
        distanceM: Math.round(total),
        freqGhz: freq,
        k,
        clearanceM: round1(critical.clearance),
        clearancePct: freq ? Math.round(critical.score * 100) : null,
        f1RadiusM: freq ? round1(critical.r1) : null,
        obstacleM: Math.round(critical.x),
        verdict,
        series,
    };
}
