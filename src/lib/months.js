// Navigation entre mois importés (AAAAMM, triés).

export const monthLabel = (m) => (m ? `${m.slice(4, 6)}/${m.slice(0, 4)}` : "");

/**
 * Mois voisin : step ±1 pour le mois importé précédent ou suivant, ±12 pour le mois
 * importé le plus proche d'un an plus tôt ou plus tard (les imports ont des trous).
 */
export function stepMonth(months, current, step) {
    if (months.length === 0) return current;
    let i = months.indexOf(current);
    if (i === -1) i = months.length - 1;
    if (Math.abs(step) === 1) return months[Math.min(months.length - 1, Math.max(0, i + step))];
    const target = Number(months[i]) + (step > 0 ? 100 : -100);
    let best = i;
    months.forEach((m, k) => {
        if (Math.abs(Number(m) - target) < Math.abs(Number(months[best]) - target)) best = k;
    });
    return months[best];
}
