import { toState } from "./antennaHistory.js";
import { changeText, monthText, systemText } from "./changeText.js";

/**
 * Historique des antennes d'un support (réponse de /api/historique), ou null si
 * aucune antenne connue n'y est passée. `history` vient de historyStore.getHistory().
 */
export function supportHistory(history, supId) {
    const ids = history.bySupport.get(supId);
    if (!ids) return null;
    const first = history.months[0];
    const last = history.months.at(-1);
    const names = history.exploitants;
    const antennes = [...ids].map((id) => {
        const e = history.antennas[id];
        const s = toState(e.v);
        return {
            id,
            adm: s.adm,
            exploitant: names[s.adm] ?? String(s.adm),
            systeme: systemText(s.syst, s.bands),
            az: s.az,
            h: s.h,
            active: s.active,
            // Une antenne déplacée garde son historique sous ses deux supports.
            sur_ce_support: s.sup === supId,
            premier_mois: e.f,
            dernier_mois: e.l,
            presente: e.l === last,
            changements: e.c.map(([m, ...change]) => ({ mois: m, texte: changeText(change, names) })),
        };
    });
    antennes.sort((a, b) => b.presente - a.presente || a.premier_mois.localeCompare(b.premier_mois) || a.id - b.id);
    const depuis = antennes.reduce((min, a) => (a.premier_mois < min ? a.premier_mois : min), last);
    return {
        no_sup: supId,
        premier_import: first,
        dernier_import: last,
        depuis,
        texte_depuis:
            depuis === first ? `Vu dès le premier export importé (${monthText(first)})` : `Vu depuis ${monthText(depuis)}`,
        antennes,
    };
}
