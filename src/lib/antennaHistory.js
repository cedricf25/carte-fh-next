import { ANTENNA_FIELDS } from "./snapshotDiff.js";

// Historique des antennes, construit en repliant les diffs mensuels dans l'ordre.
//
// Par antenne (clé : son identifiant public) :
//   f : premier mois vu, l : dernier mois vu,
//   v : dernier état connu, dans l'ordre de ANTENNA_FIELDS,
//   c : changements datés [mois, champ, avant, après], plus [mois, "gone"] quand
//       l'antenne disparaît et [mois, "back"] quand elle revient.
// Une antenne est présente au dernier mois replié si et seulement si l === months.at(-1).

export const HISTORY_VERSION = 1;

const toArray = (state) => ANTENNA_FIELDS.map((f) => state[f]);

export function toState(v) {
    return Object.fromEntries(ANTENNA_FIELDS.map((f, i) => [f, v[i]]));
}

/** Historique initial : les antennes du premier instantané (Map id → état). */
export function initHistory(month, date, states, exploitants = {}) {
    const antennas = {};
    for (const [id, s] of states) antennas[id] = { f: month, l: month, v: toArray(s), c: [] };
    return { version: HISTORY_VERSION, months: [month], dates: { [month]: date }, exploitants: { ...exploitants }, antennas };
}

/** Replie un diff (produit par diffSnapshots) sur l'historique, en place. */
export function applyDiff(history, diff) {
    const last = history.months.at(-1);
    if (diff.prev !== last) throw new Error(`diff ${diff.month} : attend ${diff.prev}, l'historique s'arrête à ${last}`);
    const m = diff.month;
    const touched = new Set();

    for (const [id, ...v] of diff.antennas.added) {
        touched.add(id);
        const e = history.antennas[id];
        if (!e) {
            history.antennas[id] = { f: m, l: m, v, c: [] };
            continue;
        }
        // Retour après une absence : ce qui a changé entre-temps est daté du retour.
        e.c.push([m, "back"]);
        ANTENNA_FIELDS.forEach((f, i) => {
            if (e.v[i] !== v[i]) e.c.push([m, f, e.v[i], v[i]]);
        });
        e.v = v;
        e.l = m;
    }
    for (const [id, changes] of diff.antennas.modified) {
        const e = history.antennas[id];
        if (!e) continue;
        for (const [f, from, to] of changes) {
            e.c.push([m, f, from, to]);
            e.v[ANTENNA_FIELDS.indexOf(f)] = to;
        }
    }
    for (const [id] of diff.antennas.removed) {
        touched.add(id);
        const e = history.antennas[id];
        if (e) e.c.push([m, "gone"]);
    }
    for (const id in history.antennas) {
        const e = history.antennas[id];
        if (e.l === last && !touched.has(Number(id))) e.l = m;
    }
    Object.assign(history.exploitants, diff.exploitants);
    history.months.push(m);
    history.dates[m] = diff.date;
    return history;
}

/** Identifiants des antennes passées par un support (y compris démontées ou déplacées). */
export function antennasBySupport(history) {
    const index = new Map();
    const add = (sup, id) => {
        if (sup === null || sup === undefined) return;
        if (!index.has(sup)) index.set(sup, new Set());
        index.get(sup).add(id);
    };
    const supIdx = ANTENNA_FIELDS.indexOf("sup");
    for (const [key, e] of Object.entries(history.antennas)) {
        const id = Number(key);
        add(e.v[supIdx], id);
        for (const [, f, from, to] of e.c) {
            if (f === "sup") {
                add(from, id);
                add(to, id);
            }
        }
    }
    return index;
}
