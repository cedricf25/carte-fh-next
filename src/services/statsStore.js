import { stat, readFile } from "node:fs/promises";
import path from "node:path";
import { STATS_VERSION } from "../lib/snapshotStats.js";
import { anfrDir, monthsIn, processSingleton, statsFile } from "./dataFiles.js";

const store = processSingleton("stats", () => ({ key: null, series: null }));

/**
 * Statistiques de tous les mois calculés (scripts/build-stats.mjs), du plus
 * ancien au plus récent. Relues dès qu'un fichier est ajouté ou réécrit.
 */
export async function getStatsSeries() {
    const files = (await monthsIn(path.join(anfrDir(), "stats"), ".json")).map(statsFile);
    const mtimes = await Promise.all(files.map(async (f) => (await stat(f)).mtimeMs));
    const key = files.map((f, i) => `${f}:${mtimes[i]}`).join("|");
    if (store.key !== key) {
        const series = await Promise.all(files.map(async (f) => JSON.parse(await readFile(f, "utf8"))));
        store.series = series.filter((s) => s.version === STATS_VERSION);
        store.key = key;
    }
    return store.series;
}
