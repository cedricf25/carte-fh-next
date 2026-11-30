import { FH_BANDS } from "./fhBands.js";
import { STAT } from "./fhPairing.js";

export const STATS_VERSION = 1;

// Une liaison appariée porte le masque commun à ses deux antennes, parfois
// plusieurs bandes : elle est comptée une seule fois, dans la plus haute, pour
// que les parts de bandes somment à 100 %. Le bit 0 (« Autres ») ne l'emporte
// que s'il est seul.
export function primaryBand(mask) {
    for (let bit = FH_BANDS.length - 1; bit > 0; bit--) if (mask & (1 << bit)) return bit;
    return 0;
}

export function median(values) {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const mean = (values) => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null);
const round = (v, digits) => (v === null ? null : Math.round(v * 10 ** digits) / 10 ** digits);

/**
 * Statistiques d'un instantané (voir anfrSnapshot.js). « Liaisons » désigne les
 * liaisons appariées ; une antenne sans vis-à-vis n'en est pas une. Le taux
 * d'appariement est la part des antennes engagées dans une liaison.
 */
export function computeStats(snapshot) {
    const paired = snapshot.links.filter((l) => l.stat & STAT.RESOLVED);
    const unpaired = snapshot.links.length - paired.length;
    const lengths = paired.map((l) => l.lenKm);
    const names = snapshot.refs?.exploitants ?? {};

    const ops = new Map();
    const op = (id) => {
        if (!ops.has(id)) ops.set(id, { id, name: names[id] ?? `Exploitant ${id}`, links: 0, km: 0, active: 0, unpaired: 0, lengths: [] });
        return ops.get(id);
    };
    const bands = new Map();
    for (const l of paired) {
        const o = op(l.ope);
        o.links++;
        o.km += l.lenKm;
        o.lengths.push(l.lenKm);
        if (l.stat & STAT.ACTIVE) o.active++;
        const bit = primaryBand(l.band);
        if (!bands.has(bit)) bands.set(bit, []);
        bands.get(bit).push(l.lenKm);
    }
    for (const l of snapshot.links) if (!(l.stat & STAT.RESOLVED)) op(l.ope).unpaired++;

    const active = paired.filter((l) => l.stat & STAT.ACTIVE).length;
    const antennas = snapshot.antennas.length;
    return {
        version: STATS_VERSION,
        month: snapshot.month,
        date: snapshot.date,
        antennas,
        links: paired.length,
        unpaired,
        pairingRate: antennas ? round((2 * paired.length) / antennas, 4) : null,
        activeShare: paired.length ? round(active / paired.length, 4) : null,
        totalKm: round(lengths.reduce((s, v) => s + v, 0), 1),
        meanKm: round(mean(lengths), 2),
        medianKm: round(median(lengths), 2),
        operators: [...ops.values()]
            .sort((a, b) => b.links - a.links || b.km - a.km || b.unpaired - a.unpaired || a.id - b.id)
            .map(({ lengths: opLengths, ...o }) => ({ ...o, km: round(o.km, 1), meanKm: round(mean(opLengths), 2) })),
        bands: FH_BANDS.filter((b) => bands.has(b.bit)).map((b) => {
            const values = bands.get(b.bit);
            return { bit: b.bit, label: b.label, links: values.length, meanKm: round(mean(values), 2), medianKm: round(median(values), 2) };
        }),
    };
}
