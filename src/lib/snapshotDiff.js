import { STAT } from "./fhPairing.js";

// Comparaison de deux instantanés successifs (« nouveautés du mois »).
//
// Une antenne garde son identifiant (plus petit EMR_ID) d'un import à l'autre ; une
// liaison n'en a pas à l'ANFR. Elle prend celui de ses antennes : leurs identifiants
// triés, comme le `code_lien` du client (`12_34`, ou `12_` sans vis-à-vis). Une
// liaison dont une extrémité change n'a donc plus la même clé : si l'une de ses
// antennes existait déjà, c'est une modification d'appariement, pas une liaison neuve.

export const DIFF_VERSION = 1;

// Champs suivis pour une antenne, dans l'ordre du tableau `v` de l'historique.
// peer : support de l'antenne d'en face (null sans vis-à-vis).
export const ANTENNA_FIELDS = ["sup", "adm", "syst", "az", "h", "bands", "active", "peer"];

export const linkKey = (nosAnt) => (nosAnt.length > 1 ? [...nosAnt].sort((a, b) => a - b).join("_") : `${nosAnt[0]}_`);

const resolved = (link) => (link.stat & STAT.RESOLVED) !== 0;
const isActive = (link) => (link.stat & STAT.ACTIVE) !== 0;

/** Map id → état suivi de chaque antenne d'un instantané. */
export function antennaStates(snapshot) {
    const peers = new Map();
    for (const l of snapshot.links) {
        if (l.nos_ant.length < 2) continue;
        peers.set(l.nos_ant[0], l.nos_sup[1]);
        peers.set(l.nos_ant[1], l.nos_sup[0]);
    }
    const states = new Map();
    for (const a of snapshot.antennas) {
        states.set(a.id, {
            sup: a.sup,
            adm: a.adm,
            syst: a.syst,
            az: a.az,
            h: a.h,
            bands: a.bands,
            active: a.active,
            peer: peers.get(a.id) ?? null,
        });
    }
    return states;
}

/** Changements [champ, avant, après] entre deux états d'antenne. */
export function stateChanges(before, after) {
    const out = [];
    for (const f of ANTENNA_FIELDS) if (before[f] !== after[f]) out.push([f, before[f], after[f]]);
    return out;
}

function linkRecord(kind, link, snapshot, extra = {}) {
    return {
        kind,
        key: linkKey(link.nos_ant),
        ope: link.ope,
        syst: link.syst,
        band: link.band,
        stat: link.stat,
        lenKm: link.lenKm,
        coords: link.coords,
        nos_sup: link.nos_sup,
        nos_ant: link.nos_ant,
        insee: link.nos_sup.map((s) => snapshot.supports[s]?.insee || ""),
        ...extra,
    };
}

// Changements d'une liaison par rapport à celle qu'elle remplace.
function linkChanges(before, after, beforeStates, afterStates) {
    const out = [];
    if (resolved(before) !== resolved(after) || linkKey(before.nos_ant) !== linkKey(after.nos_ant)) {
        const from = resolved(before) ? "resolved" : "unresolved";
        const to = resolved(after) ? "resolved" : "unresolved";
        out.push(["pairing", from, from === "resolved" && to === "resolved" ? "repaired" : to]);
    }
    if (before.ope !== after.ope) out.push(["ope", before.ope, after.ope]);
    if (before.band !== after.band) out.push(["band", before.band, after.band]);
    if (isActive(before) !== isActive(after)) out.push(["active", isActive(before), isActive(after)]);
    // Hauteur, azimut et support : extrémité par extrémité, pour les antennes déjà là.
    for (const id of after.nos_ant) {
        const a = beforeStates.get(id);
        const b = afterStates.get(id);
        if (!a || !b) continue;
        for (const f of ["sup", "h", "az"]) if (a[f] !== b[f]) out.push([f, a[f], b[f]]);
    }
    return out;
}

/**
 * Nouveautés de `next` par rapport à `prev` (deux instantanés, `prev` le plus ancien).
 * Les liaisons démontées gardent les coordonnées et l'exploitant de `prev`.
 */
export function diffSnapshots(prev, next) {
    const prevStates = antennaStates(prev);
    const nextStates = antennaStates(next);

    const prevByKey = new Map(prev.links.map((l) => [linkKey(l.nos_ant), l]));
    const prevByAnt = new Map();
    for (const l of prev.links) for (const id of l.nos_ant) prevByAnt.set(id, l);

    const links = [];
    const reported = new Set();
    for (const l of next.links) {
        const key = linkKey(l.nos_ant);
        const old = prevByKey.get(key);
        if (old) {
            const changes = linkChanges(old, l, prevStates, nextStates);
            if (changes.length) links.push(linkRecord("modified", l, next, { changes }));
            continue;
        }
        const olds = [...new Set(l.nos_ant.map((id) => prevByAnt.get(id)).filter(Boolean))];
        if (olds.length === 0) {
            links.push(linkRecord("added", l, next));
            continue;
        }
        for (const o of olds) reported.add(linkKey(o.nos_ant));
        links.push(
            linkRecord("modified", l, next, {
                changes: linkChanges(olds[0], l, prevStates, nextStates),
                prevKeys: olds.map((o) => linkKey(o.nos_ant)),
            }),
        );
    }
    const nextKeys = new Set(next.links.map((l) => linkKey(l.nos_ant)));
    for (const [key, l] of prevByKey) {
        if (nextKeys.has(key) || reported.has(key)) continue;
        links.push(linkRecord("removed", l, prev));
    }

    const antennas = { added: [], removed: [], modified: [] };
    for (const [id, s] of nextStates) {
        const before = prevStates.get(id);
        if (!before) antennas.added.push([id, ...ANTENNA_FIELDS.map((f) => s[f])]);
        else {
            const changes = stateChanges(before, s);
            if (changes.length) antennas.modified.push([id, changes]);
        }
    }
    for (const [id, s] of prevStates) {
        if (!nextStates.has(id)) antennas.removed.push([id, ...ANTENNA_FIELDS.map((f) => s[f])]);
    }

    // Noms nécessaires à l'affichage (flux, infobulles) sans recharger les instantanés.
    const exploitants = {};
    const communes = {};
    for (const l of links) {
        exploitants[l.ope] = next.refs.exploitants[l.ope] ?? prev.refs.exploitants[l.ope] ?? String(l.ope);
        for (const c of l.insee) if (c) communes[c] = next.communes[c] ?? prev.communes[c] ?? c;
    }

    return {
        version: DIFF_VERSION,
        month: next.month,
        date: next.date,
        prev: prev.month,
        prevDate: prev.date,
        totals: countKinds(links),
        exploitants,
        communes,
        links,
        antennas,
    };
}

export function countKinds(links) {
    const totals = { added: 0, removed: 0, modified: 0 };
    for (const l of links) totals[l.kind]++;
    return totals;
}
