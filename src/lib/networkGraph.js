import { STAT } from "./fhPairing.js";

export const NETWORK = {
    // Au-delà, la composante est tronquée : le parcours en largeur garde alors les
    // bonds les plus proches du support de départ. En octobre 2026, la plus grande
    // composante (TDF) compte 911 bonds ; la limite protège la couche Leaflet (SVG)
    // d'un import où l'appariement relierait des réseaux entiers.
    maxLinks: 3000,
};

/** Liaisons appariées (résolues) indexées par support. */
export function buildSupportIndex(links) {
    const bySupport = new Map();
    for (const l of links) {
        if (!(l.stat & STAT.RESOLVED)) continue;
        for (const sup of l.nos_sup) {
            if (!bySupport.has(sup)) bySupport.set(sup, []);
            bySupport.get(sup).push(l);
        }
    }
    return bySupport;
}

/** Exploitant le plus présent parmi les liaisons appariées d'un support, ou null. */
export function mainOperator(bySupport, sup) {
    const counts = new Map();
    for (const l of bySupport.get(sup) || []) counts.set(l.ope, (counts.get(l.ope) || 0) + 1);
    let best = null;
    for (const [ope, n] of counts) if (best === null || n > counts.get(best)) best = ope;
    return best;
}

/**
 * Composante connexe, pour les exploitants `ops`, des liaisons appariées qui
 * partent du support `startSup`, parcourue de support en support.
 * Renvoie { links, supports:Set, km, truncated }.
 */
export function connectedNetwork(bySupport, startSup, ops, { maxLinks = NETWORK.maxLinks } = {}) {
    const links = [];
    const seenLinks = new Set();
    const visited = new Set([startSup]);
    const queue = [startSup];
    let truncated = false;
    let km = 0;
    for (let head = 0; head < queue.length && !truncated; head++) {
        for (const l of bySupport.get(queue[head]) || []) {
            if (!ops.has(l.ope) || seenLinks.has(l)) continue;
            if (links.length >= maxLinks) {
                truncated = true;
                break;
            }
            seenLinks.add(l);
            links.push(l);
            km += l.lenKm;
            for (const sup of l.nos_sup) {
                if (visited.has(sup)) continue;
                visited.add(sup);
                queue.push(sup);
            }
        }
    }
    const supports = new Set(links.flatMap((l) => l.nos_sup));
    return { links, supports, km, truncated };
}
