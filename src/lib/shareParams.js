import { ZONE_BOUNDS } from "./zones.js";

// Paramètres d'adresse d'un lien partagé. zone, op_init et no_sup_init sont ceux de
// la carte d'origine (les anciens liens doivent continuer de marcher) ; date, vue et
// nouveautes sont écrits par shareQuery() (src/lib/mapQuery.js). L'original recopiait ces
// valeurs sans contrôle dans la page : on ne laisse passer que des valeurs connues.

const VIEW_RE = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?),(\d{1,2})$/;

function readView(raw) {
    const m = VIEW_RE.exec(raw || "");
    if (!m) return null;
    const [lat, lon, zoom] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (Math.abs(lat) > 85 || Math.abs(lon) > 180 || zoom < 5 || zoom > 19) return null;
    return [lat, lon, zoom];
}

/**
 * params : paramètres d'adresse ; months : mois importés (AAAAMM).
 * Renvoie { zone, opInit, noSupInit, date, view, changes } avec null pour tout ce qui est absent ou invalide.
 */
export function readShareParams(params, months = []) {
    const zone = Object.hasOwn(ZONE_BOUNDS, params.zone) ? params.zone : "fr_metro";
    const opInit = /^\d+(\|\d+)*$/.test(params.op_init || "") ? params.op_init : null;
    const noSupInit = /^\d{1,9}$/.test(params.no_sup_init || "") ? Number(params.no_sup_init) : null;
    const date = months.includes(params.date) ? params.date : null;
    return { zone, opInit, noSupInit, date, view: readView(params.vue), changes: params.nouveautes === "1" };
}
