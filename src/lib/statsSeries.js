// Mise en forme de la série des statistiques mensuelles (snapshotStats.js) pour
// les graphiques de la page /stats.

export const OTHERS = "autres";

/** Rang d'un mois AAAAMM, pour mesurer l'écart entre deux mois. */
export const monthIndex = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(4, 6)) - 1;

/** Position d'un mois sur l'axe du temps : le 15 du mois, en ms UTC. */
export const monthTime = (month) => Date.UTC(Number(month.slice(0, 4)), Number(month.slice(4, 6)) - 1, 15);

/**
 * Les `count` principaux exploitants, classés par leur plus grand nombre de
 * liaisons sur toute la série : un exploitant disparu, ou arrivé tard, reste
 * visible à son pic au lieu d'être noyé dans « Autres ».
 */
export function topOperators(series, count) {
    const peak = new Map();
    const names = new Map();
    for (const s of series) {
        for (const o of s.operators) {
            if (o.links > (peak.get(o.id) ?? 0)) peak.set(o.id, o.links);
            names.set(o.id, o.name);
        }
    }
    return [...peak.entries()]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .slice(0, count)
        .map(([id]) => ({ id, name: names.get(id) }));
}

/** Liaisons de chaque principal exploitant par mois, le reste cumulé sous OTHERS. */
export function operatorSeries(series, count) {
    const top = topOperators(series, count);
    const ids = new Set(top.map((o) => o.id));
    const rows = series.map((s) => {
        const values = Object.fromEntries(top.map((o) => [o.id, 0]));
        values[OTHERS] = 0;
        for (const o of s.operators) values[ids.has(o.id) ? o.id : OTHERS] += o.links;
        return { month: s.month, values };
    });
    return { operators: top, rows };
}

/** Part de chaque bande (rapportée aux liaisons du mois), pour les bandes présentes au moins un mois. */
export function bandShareSeries(series) {
    const labels = new Map();
    for (const s of series) for (const b of s.bands) labels.set(b.bit, b.label);
    const bits = [...labels.keys()].sort((a, b) => a - b);
    const rows = series.map((s) => {
        const byBit = new Map(s.bands.map((b) => [b.bit, b.links]));
        return { month: s.month, values: Object.fromEntries(bits.map((bit) => [bit, s.links ? (byBit.get(bit) ?? 0) / s.links : 0])) };
    });
    return { bands: bits.map((bit) => ({ bit, label: labels.get(bit) })), rows };
}

/**
 * Découpe une suite de points datés en tronçons : deux mois séparés de plus de
 * `maxGap` mois ne sont pas des voisins, le trait qui les relie enjambe des mois
 * absents et se dessine à part.
 */
export function splitOnGaps(months, maxGap = 1) {
    const solid = [];
    const gaps = [];
    let current = [];
    months.forEach((m, i) => {
        if (i > 0 && monthIndex(m) - monthIndex(months[i - 1]) > maxGap) {
            solid.push(current);
            gaps.push([i - 1, i]);
            current = [];
        }
        current.push(i);
    });
    if (current.length) solid.push(current);
    return { solid, gaps };
}

/** Graduations « rondes » de 0 à au moins `max` (1, 2, 2,5 ou 5 × 10^n). */
export function niceTicks(max, target = 4) {
    if (!(max > 0)) return [0, 1];
    const raw = max / target;
    const pow = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((f) => f * pow).find((s) => s >= raw);
    const ticks = [];
    for (let v = 0; v < max + step / 2; v += step) ticks.push(Math.round(v * 1e9) / 1e9);
    if (ticks.at(-1) < max) ticks.push(Math.round((ticks.at(-1) + step) * 1e9) / 1e9);
    return ticks;
}

/** Années à graduer entre deux dates (ms UTC), au plus `maxTicks`, alignées sur un pas rond. */
export function yearTicks(minTime, maxTime, maxTicks = 6) {
    const minYear = new Date(minTime).getUTCFullYear();
    const first = minTime > Date.UTC(minYear, 0, 1) ? minYear + 1 : minYear;
    const last = new Date(maxTime).getUTCFullYear();
    if (last < first) return [];
    const step = [1, 2, 5, 10, 20].find((s) => Math.floor(last / s) - Math.ceil(first / s) + 1 <= maxTicks) ?? 50;
    const years = [];
    for (let y = Math.ceil(first / step) * step; y <= last; y += step) years.push(y);
    return years;
}
