// Requêtes de l'interface vers les API (ex build_url_liens / build_url_support / maj_url
// du script d'origine). Les paramètres suivent le contrat des scripts PHP d'origine.

// Statut d'une liaison (src/lib/fhPairing.js) : 1 résolue, 2 non résolue, 4 activée, 8 non activée.
const ACTIVE = { yes: 4, no: 8, any: 12 };
const RESOLVED = { yes: 1, no: 2, any: 3 };

export function statusCode(active, resolved) {
    return (ACTIVE[active] ?? 12) + (RESOLVED[resolved] ?? 3);
}

/** Filtre d'une liste à cases : null quand tout est coché (pas de paramètre). */
function subset(checked, all) {
    return checked.size < all.length ? [...checked].join("|") : null;
}

/**
 * filters : { adm:[ADM_ID], bands (masque), active, resolved, props:Set, allProps:[],
 *             nats:Set, allNats:[], mobileOnly, limit, date }
 * view : { west, east, north, south, zoom }
 */
export function linksParams(filters, view) {
    const p = new URLSearchParams();
    p.set("limit", String(filters.limit));
    p.set("op_liste", filters.adm.join("|"));
    p.set("bande_code", String(filters.bands));
    const props = subset(filters.props, filters.allProps);
    if (props !== null) p.set("prop_liste", props);
    const nats = subset(filters.nats, filters.allNats);
    if (nats !== null) p.set("nat_liste", nats);
    p.set("status", String(statusCode(filters.active, filters.resolved)));
    // Filtre photo de l'original, masqué : toujours « tout ».
    p.set("avec_photo", "1");
    p.set("sans_photo", "1");
    p.set("zoom", String(view.zoom));
    for (const k of ["west", "east", "north", "south"]) p.set(k, String(view[k]));
    p.set("date", filters.date);
    if (filters.mobileOnly) p.set("site_mobile", "1");
    return p.toString().replaceAll("%7C", "|");
}

/** Fiche d'un support : antennes des exploitants, bandes et statuts filtrés. */
export function supportParams(filters, noSup, withAntennas = true) {
    const p = new URLSearchParams({
        no_sup: String(noSup),
        liste_ant: withAntennas ? "1" : "0",
        op_liste: filters.adm.join("|"),
        bande_code: String(filters.bands),
        status: String(statusCode(filters.active, filters.resolved)),
        date: filters.date,
    });
    return p.toString().replaceAll("%7C", "|");
}

/**
 * Adresse partageable (relue par src/lib/shareParams.js).
 * state : { zone, center:[lat,lon], zoom, date, latestMonth, opInit (ADM_ID ou null), noSup, changes }
 */
export function shareQuery(state) {
    const p = [`zone=${state.zone}`];
    p.push(`vue=${state.center[0].toFixed(5)},${state.center[1].toFixed(5)},${state.zoom}`);
    if (state.date && state.date !== state.latestMonth) p.push(`date=${state.date}`);
    if (state.opInit?.length) p.push(`op_init=${state.opInit.join("|")}`);
    if (state.noSup) p.push(`no_sup_init=${state.noSup}`);
    if (state.changes) p.push("nouveautes=1");
    return p.join("&");
}

// Départements des zones d'outre-mer, pour le flux (?dep=).
const FEED_DEPARTMENTS = {
    fr_971: "971",
    fr_972: "972",
    fr_973: "973",
    fr_974: "974",
    fr_975: "975",
    fr_976: "976",
    fr_9778: "977|978",
    fr_986: "986",
    fr_987: "987",
    fr_988: "988",
};

/** Lien du flux Atom des nouveautés : exploitants cochés (null = tous) et zone. */
export function feedUrl(adm, zone) {
    const p = [];
    if (adm?.length) p.push(`op=${adm.join("|")}`);
    if (FEED_DEPARTMENTS[zone]) p.push(`dep=${FEED_DEPARTMENTS[zone]}`);
    return "/flux" + (p.length ? `?${p.join("&")}` : "");
}
