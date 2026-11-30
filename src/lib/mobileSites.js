// Sites mobiles portés par les supports FH : un FH qui part d'un pylône équipé
// en 4G/5G collecte probablement ce site.

// Bit i d'un masque de technologies = MOBILE_TECHS[i].
export const MOBILE_TECHS = ["2G", "3G", "4G", "5G"];

const FAMILY_BIT = { GSM: 1, UMTS: 2, LTE: 4, "5G NR": 8 };

// Seuls les réseaux publics : « GSM R » (ferroviaire), « LTE 700 P » et
// « LTE 2600 P » (réseaux privés), « BLR LTE 3500 » (boucle locale) et les
// expérimentations (« 5G NR 3400-3800 Expe ») n'ont pas la forme famille + bande.
const PUBLIC_SYSTEM = /^(GSM|UMTS|LTE|5G NR) \d+$/;

/**
 * Masque des technologies mobiles d'un libellé EMR_LB_SYSTEME, 0 s'il n'en est pas.
 * Jusqu'en 2019, un émetteur pouvait cumuler plusieurs systèmes (« GSM 900/UMTS 2100 »).
 */
export function mobileTechMask(label) {
    let mask = 0;
    for (const part of String(label || "").toUpperCase().split("/")) {
        const m = PUBLIC_SYSTEM.exec(part.trim().replace(/\s+/g, " "));
        if (m) mask |= FAMILY_BIT[m[1]];
    }
    return mask;
}

export function techNames(mask) {
    return MOBILE_TECHS.filter((_, i) => mask & (1 << i));
}

/** bySupport : Map SUP_ID → Map ADM_ID → masque, complétée ligne à ligne. */
export function addMobileSite(bySupport, supId, adm, mask) {
    if (!Number.isFinite(supId) || !Number.isFinite(adm) || !mask) return;
    let ops = bySupport.get(supId);
    if (!ops) bySupport.set(supId, (ops = new Map()));
    ops.set(adm, (ops.get(adm) || 0) | mask);
}

/** Forme stockée dans l'instantané : [[ADM_ID, masque], …], par ADM_ID croissant. */
export function compactMobileSites(ops) {
    return [...ops.entries()].sort((a, b) => a[0] - b[0]);
}

/** Liaison dont une extrémité au moins porte un site mobile (filtre de la carte). */
export function linkOnMobileSite(link, supports) {
    return link.nos_sup.some((sup) => supports[sup]?.mob?.length > 0);
}

/** Forme renvoyée par l'API : [{ adm, nom, techs: ["4G", "5G"] }, …]. */
export function mobileSitesDetail(mob, exploitants = {}) {
    return (mob || []).map(([adm, mask]) => ({ adm, nom: exploitants[adm] || String(adm), techs: techNames(mask) }));
}
