import { DEFAULT_COLOR, EXPLOITANT_NAMES, GROUPS, MAIN_COLORS, ZONES } from "./operatorData.js";

// Groupes d'exploitants de l'interface (liste_ope / tab_ope_ID de l'original) : un groupe
// réunit un ou plusieurs ADM_ID sous un nom et une couleur. Son identifiant est la liste
// triée de ses ADM_ID jointe par « _ » (« 21_23 » pour Orange), comme dans l'original,
// dont les listes de zones (ZONES[zone].main) reprennent ces identifiants.

const groupId = (adm) => [...adm].sort((a, b) => a - b).join("_");

/**
 * serverNames : { ADM_ID: nom } des exploitants de l'instantané, qui complètent la
 * table d'origine pour les exploitants apparus depuis.
 * Renvoie { byId: Map(id → groupe), get(id) → groupe, groupOf(adm) → id,
 * groupOfAdm(adm) → groupe, colorOf(adm) → couleur, name(adm) → nom d'exploitant }.
 * Un ADM_ID inconnu reçoit son propre groupe : groupOfAdm ne renvoie jamais undefined.
 */
export function buildOperators(serverNames = {}) {
    const names = { ...serverNames, ...EXPLOITANT_NAMES };
    const byId = new Map();
    const ofAdm = new Map();
    for (const g of GROUPS) {
        const id = groupId(g.adm);
        byId.set(id, { id, name: g.name, legend: g.legend, color: g.color || MAIN_COLORS[g.adm[0]] || DEFAULT_COLOR, adm: g.adm });
        for (const adm of g.adm) ofAdm.set(adm, id);
    }
    const ensure = (adm) => {
        adm = Number(adm);
        if (ofAdm.has(adm)) return ofAdm.get(adm);
        const id = String(adm);
        const name = names[adm] || id;
        byId.set(id, { id, name, legend: name, color: MAIN_COLORS[adm] || DEFAULT_COLOR, adm: [adm] });
        ofAdm.set(adm, id);
        return id;
    };
    for (const adm of Object.keys(names)) ensure(adm);
    return {
        byId,
        groupOf: ensure,
        name: (adm) => names[adm] || String(adm),
        get: (id) => byId.get(String(id)),
        groupOfAdm: (adm) => byId.get(ensure(adm)),
        colorOf: (adm) => byId.get(ensure(adm)).color,
    };
}

/**
 * Groupes affichés pour une zone : `main` (en tête, ordre de l'original) et `other`
 * (exploitants présents dans la zone d'après zoneOps, liste « Autres »).
 */
export function zoneOperators(operators, zone, zoneOps = {}) {
    const main = ZONES[zone]?.main ?? [];
    const other = [];
    for (const adm of zoneOps[zone] ?? []) {
        const id = operators.groupOf(adm);
        if (!main.includes(id) && !other.includes(id)) other.push(id);
    }
    return { main, other };
}

/** Groupes cochés au départ : tous, ou ceux des ADM_ID de `opInit` (« 6|137 »). */
export function initialSelection(operators, list, opInit) {
    const all = [...list.main, ...list.other];
    if (!opInit) return new Set(all);
    const wanted = new Set(opInit.split("|").map((adm) => operators.groupOf(adm)));
    return new Set(all.filter((id) => wanted.has(id)));
}

/**
 * ADM_ID des groupes cochés, « Autres » compris s'ils sont activés ; `all` dit si
 * tous les groupes de la zone le sont (pas de filtre à écrire dans l'adresse).
 */
export function selectedOperators(operators, list, checked, othersOn) {
    const adm = [];
    let all = true;
    for (const id of list.main) {
        if (checked.has(id)) adm.push(...operators.get(id).adm);
        else all = false;
    }
    for (const id of list.other) {
        if (othersOn && checked.has(id)) adm.push(...operators.get(id).adm);
        else all = false;
    }
    return { adm, all };
}
