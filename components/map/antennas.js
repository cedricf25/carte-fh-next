import { bandLabels } from "../../src/lib/fhBands.js";
import { NATURE_NAMES } from "../../src/lib/operatorData.js";

// Antenne renvoyée par /api/supports (tableau positionnel du contrat de supports.php).
export const ANT = { id: 0, sup: 1, az: 2, syst: 3, adm: 4, h: 5, bands: 6, stat: 7, type: 8, dim: 9 };

const SYSTEMS = ["FH", "FH ABI", "BLR 3 GHz"];

/** « FH 18 GHz », « BLR 3 GHz », suivi de « , non activé » le cas échéant. */
export function antennaSystem(a) {
    const syst = a[ANT.syst];
    let text = syst === 2 ? SYSTEMS[2] : `${SYSTEMS[syst] ?? "FH"} ${bandLabels(a[ANT.bands]).join(" + ")}`;
    if (a[ANT.stat] & 8) text += ", non activé";
    return text;
}

/** Titre d'une liaison : système, bande(s) possibles et statut. */
export function linkSystem(link) {
    let text = link.syst === 2 ? SYSTEMS[2] : `${SYSTEMS[link.syst] ?? "FH"} ${bandLabels(link.band).join(" ou ")}`;
    if (link.stat & 8) text += ", non activé";
    if (link.stat & 2) text += ", non résolu";
    return text;
}

/** Antennes regroupées par groupe d'exploitants, dans l'ordre de la liste de la zone. */
export function groupAntennas(antennas, operators, list) {
    const order = [...list.main, ...list.other];
    const groups = new Map();
    for (const a of antennas) {
        const id = operators.groupOf(a[ANT.adm]);
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(a);
    }
    const rank = (id) => (order.includes(id) ? order.indexOf(id) : order.length);
    return [...groups.entries()].sort((x, y) => rank(x[0]) - rank(y[0])).map(([id, ants]) => ({ group: operators.get(id), ants }));
}

export function natureName(type, natures) {
    return NATURE_NAMES[type] ?? natures.find(([id]) => id === type)?.[1] ?? "Support";
}
