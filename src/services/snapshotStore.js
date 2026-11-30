import { anfrDir, fileCache, monthsIn, processSingleton, readGzJson, snapshotFile } from "./dataFiles.js";

// Deux instantanés en mémoire : le mois affiché et le plus récent.
const MAX_CACHED = 2;

function index(snapshot) {
    const antennasBySupport = new Map();
    const antennasById = new Map();
    for (const a of snapshot.antennas) {
        antennasById.set(a.id, a);
        if (!antennasBySupport.has(a.sup)) antennasBySupport.set(a.sup, []);
        antennasBySupport.get(a.sup).push(a);
    }
    return { ...snapshot, antennasBySupport, antennasById };
}

const load = processSingleton("snapshots", () => fileCache(async (file) => index(await readGzJson(file)), { max: MAX_CACHED }));

/** Mois disponibles (AAAAMM), du plus ancien au plus récent. */
export const listMonths = () => monthsIn(anfrDir());

/** Instantané d'un mois (le plus récent si `month` est absent ou inconnu), ou null. */
export async function getSnapshot(month) {
    const months = await listMonths();
    if (months.length === 0) return null;
    return load(snapshotFile(months.includes(month) ? month : months.at(-1)));
}

/**
 * Index dérivé d'un instantané, calculé une fois par instantané chargé (et oublié
 * avec lui) : build(snapshot) → index.
 */
export function perSnapshot(build) {
    const cache = new WeakMap();
    return (snapshot) => {
        if (!cache.has(snapshot)) cache.set(snapshot, build(snapshot));
        return cache.get(snapshot);
    };
}
