// Style des liaisons et des supports sur la carte, repris du script d'origine (redraw,
// refresh_opacity, dash_stat).

// Tirets par statut : activée + résolue en trait plein, non résolue en pointillés,
// non activée en tirets.
const DASH = { 5: null, 6: "1,3", 9: "6,5", 10: "1,3" };

export const linkDash = (stat) => DASH[stat] ?? null;

export const HIGHLIGHT_WEIGHT = 3.5;

/** Épaisseur selon le zoom, plus forte sur le fond satellite. */
export function linkWeight(zoom, satellite = false) {
    const k = zoom <= 9 ? 1.2 : zoom <= 11 ? 1.4 : 1.6;
    return 1.1 * k * (satellite ? 1.5 : 1);
}

const FADED = 0.22;
const SAME_OPERATOR = 0.6;

/**
 * Opacité d'une liaison quand une bulle est ouverte. focus : { supports:[no_sup], group }
 * — group est le groupe d'exploitants de la liaison cliquée (null pour un support).
 * Sans focus, tout est opaque ; sinon seules les liaisons des supports ouverts le sont,
 * celles du même exploitant restant à demi visibles.
 */
export function linkOpacity(link, linkGroup, focus) {
    if (!focus || focus.supports.length === 0) return 1;
    const touches = link.nos_sup.some((s) => focus.supports.includes(s));
    if (focus.group) {
        if (linkGroup !== focus.group) return FADED;
        return touches ? 1 : SAME_OPERATOR;
    }
    return touches ? 1 : FADED;
}

/**
 * Rayon (px) d'un support selon son nombre de liaisons, rapporté aux extrêmes de
 * l'affichage courant : de 3 px au moins chargé à 5 px et plus au plus chargé.
 */
export function supportRadius(nbAnt, nbMin, nbMax) {
    const PIX_MAX = 7;
    const PIX_MIN = 3;
    const NB_MAX = 90;
    const slope = (PIX_MAX - PIX_MIN) / NB_MAX;
    if (nbMax === nbMin) return slope * nbAnt + PIX_MIN;
    const a = (slope * nbMax + 5 - PIX_MIN) / (nbMax - nbMin);
    return a * nbAnt + PIX_MIN - a * nbMin;
}
