// Calcule les statistiques mensuelles de la page /stats à partir des instantanés.
//
//   npm run stats                  mois sans statistiques, ou dont l'instantané est plus récent
//   npm run stats -- --force       tous les mois
//   npm run stats -- 202609 202610 ces mois-là seulement
//
// Écrit `<DATA_DIR>/anfr/stats/<AAAAMM>.json`. import-anfr.mjs appelle
// writeMonthStats() pour chaque mois qu'il importe : ce script sert au rattrapage.

import { existsSync, mkdirSync } from "node:fs";
import { readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { STATS_VERSION, computeStats } from "../src/lib/snapshotStats.js";

const anfrDir = path.join(path.resolve(process.env.DATA_DIR || "data"), "anfr");
const statsDir = path.join(anfrDir, "stats");

/** Écrit les statistiques d'un instantané et renvoie le chemin du fichier. */
export async function writeMonthStats(snapshot) {
    mkdirSync(statsDir, { recursive: true });
    const file = path.join(statsDir, `${snapshot.month}.json`);
    // Écrit à côté puis renommé, comme l'instantané : le site ne lit jamais un fichier à moitié écrit.
    await writeFile(`${file}.tmp`, JSON.stringify(computeStats(snapshot)));
    await rename(`${file}.tmp`, file);
    return file;
}

async function isStale(month) {
    const statsFile = path.join(statsDir, `${month}.json`);
    if (!existsSync(statsFile)) return true;
    const [snap, stats] = await Promise.all([stat(path.join(anfrDir, `${month}.json.gz`)), stat(statsFile)]);
    if (snap.mtimeMs > stats.mtimeMs) return true;
    // Un format de statistiques plus récent que le fichier impose de le recalculer.
    return JSON.parse(await readFile(statsFile, "utf8")).version !== STATS_VERSION;
}

async function main(args) {
    const force = args.includes("--force");
    const only = args.filter((a) => /^\d{6}$/.test(a));
    const available = existsSync(anfrDir)
        ? (await readdir(anfrDir))
              .map((f) => /^(\d{6})\.json\.gz$/.exec(f)?.[1])
              .filter(Boolean)
              .sort()
        : [];
    const months = only.length ? available.filter((m) => only.includes(m)) : available;
    for (const m of only) if (!available.includes(m)) console.warn(`${m} : aucun instantané.`);

    let done = 0;
    for (const month of months) {
        if (!force && !(await isStale(month))) continue;
        const t0 = Date.now();
        const snapshot = JSON.parse(gunzipSync(await readFile(path.join(anfrDir, `${month}.json.gz`))).toString("utf8"));
        const file = await writeMonthStats(snapshot);
        console.log(`${month} : ${file} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
        done++;
    }
    console.log(done ? `${done} mois calculé(s) sur ${available.length}.` : `Rien à faire : ${available.length} mois déjà à jour.`);
}

// Importé par import-anfr.mjs pour writeMonthStats() : la ligne de commande ne
// s'exécute que lorsque le script est lancé directement.
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    main(process.argv.slice(2)).catch((err) => {
        console.error(`Échec du calcul des statistiques : ${err.message}`);
        process.exit(1);
    });
}
