import { FH_BANDS } from "./fhBands.js";
import { departmentOf } from "./departments.js";

// Libellés français des nouveautés et de l'historique, partagés par les API et le flux.

const SYSTEMS = ["FH", "FH ABI", "BLR 3 GHz"];

export const monthText = (m) => `${m.slice(4, 6)}/${m.slice(0, 4)}`;

const num = (v) => (v === null || v === undefined ? "?" : String(v).replace(".", ","));

export function bandText(mask) {
    const labels = FH_BANDS.filter((b) => mask & (1 << b.bit)).map((b) => (b.bit === 0 ? "autre bande" : b.label));
    return labels.length ? labels.join(" + ") : "bande inconnue";
}

export function systemText(syst, bands) {
    if (syst === 2) return SYSTEMS[2];
    return `${SYSTEMS[syst] ?? "FH"} ${bandText(bands)}`;
}

function peerText(sup) {
    return sup === null || sup === undefined ? "aucun" : `support ${sup}`;
}

const PAIRING_TEXT = {
    "unresolved>resolved": "désormais appariée",
    "resolved>unresolved": "n'est plus appariée",
    "resolved>repaired": "nouveau vis-à-vis",
    "unresolved>unresolved": "autre antenne",
};

/** Texte d'un changement [champ, avant, après] (liaison ou antenne). */
export function changeText([field, from, to], names = {}) {
    const ope = (id) => names[id] ?? String(id);
    switch (field) {
        case "pairing":
            return PAIRING_TEXT[`${from}>${to}`] ?? "appariement modifié";
        case "ope":
        case "adm":
            return `exploitant : ${ope(from)} → ${ope(to)}`;
        case "band":
        case "bands":
            return `bande : ${bandText(from)} → ${bandText(to)}`;
        case "active":
            return to ? "activée" : "désactivée";
        case "syst":
            return `système : ${SYSTEMS[from] ?? from} → ${SYSTEMS[to] ?? to}`;
        case "sup":
            return `support : ${from} → ${to}`;
        case "h":
            return `hauteur : ${num(from)} → ${num(to)} m`;
        case "az":
            return `azimut : ${num(from)} → ${num(to)}°`;
        case "peer":
            return `vis-à-vis : ${peerText(from)} → ${peerText(to)}`;
        case "gone":
            return "disparaît de l'export ANFR";
        case "back":
            return "réapparaît dans l'export ANFR";
        default:
            return field;
    }
}

const KIND_TEXT = { added: "Ajoutée", removed: "Démontée", modified: "Modifiée" };

function placeText(insee, communes) {
    if (!insee) return "?";
    const dep = departmentOf(insee);
    return `${communes[insee] ?? insee}${dep ? ` (${dep})` : ""}`;
}

/** Description d'une liaison du diff : exploitant, système, communes, longueur. */
export function linkText(link, diff) {
    const places = link.insee.map((c) => placeText(c, diff.communes || {}));
    const where = link.nos_ant.length > 1 ? places.join(" ↔ ") : `${places[0]}, sans vis-à-vis`;
    return `${diff.exploitants?.[link.ope] ?? link.ope} · ${systemText(link.syst, link.band)} · ${where} · ${num(link.lenKm)} km`;
}

/** Titre de l'infobulle d'une liaison : nature du changement, puis détail. */
export function linkTooltip(link, diff) {
    const head = KIND_TEXT[link.kind] ?? link.kind;
    const changes = (link.changes || []).map((c) => changeText(c, diff.exploitants));
    return [`${head} : ${linkText(link, diff)}`, ...changes];
}
