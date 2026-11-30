import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { STATS_VERSION } from "../lib/snapshotStats.js";

function statsDir() {
    return path.join(path.resolve(process.env.DATA_DIR || "data"), "anfr", "stats");
}

// Sur globalThis pour la même raison que snapshotStore.js : un seul cache par processus.
const store = (globalThis.__carteFhStats ??= { key: null, series: null });

/**
 * Statistiques de tous les mois calculés (scripts/build-stats.mjs), du plus
 * ancien au plus récent. Relues dès qu'un fichier est ajouté ou réécrit.
 */
export async function getStatsSeries() {
    const dir = statsDir();
    if (!existsSync(dir)) return [];
    const files = (await readdir(dir)).filter((f) => /^\d{6}\.json$/.test(f)).sort();
    const mtimes = await Promise.all(files.map(async (f) => (await stat(path.join(dir, f))).mtimeMs));
    const key = files.map((f, i) => `${f}:${mtimes[i]}`).join("|");
    if (store.key !== key) {
        const series = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8"))));
        store.series = series.filter((s) => s.version === STATS_VERSION);
        store.key = key;
    }
    return store.series;
}
