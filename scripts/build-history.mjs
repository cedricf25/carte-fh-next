// (Re)construit les nouveautés mensuelles et l'historique des antennes.
//
//   npm run history              incrémental : ne recalcule que ce qui manque
//   npm run history -- --force   recalcule tout
//
// Pour chaque mois importé sauf le premier, `<DATA_DIR>/anfr/diff/<AAAAMM>.json.gz`
// compare l'instantané au mois importé précédent, quel qu'il soit. Un diff est
// recalculé s'il manque ou si l'un des deux exports a changé (réimport, mois inséré).
// `<DATA_DIR>/anfr/history.json.gz` replie ces diffs dans l'ordre ; il n'est
// reconstruit depuis le premier mois que si son début ne correspond plus.
// Appelé aussi à la fin de scripts/import-anfr.mjs.

import { existsSync, mkdirSync } from "node:fs";
import { open, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { constants, gunzipSync, gzipSync } from "node:zlib";
import { antennaStates, DIFF_VERSION, diffSnapshots } from "../src/lib/snapshotDiff.js";
import { applyDiff, HISTORY_VERSION, initHistory } from "../src/lib/antennaHistory.js";

const readGzJson = async (file) => JSON.parse(gunzipSync(await readFile(file)).toString("utf8"));

// Écrit à côté puis renomme : le site ne lit jamais un fichier à moitié écrit.
async function writeGzJson(file, data) {
    await writeFile(`${file}.tmp`, gzipSync(JSON.stringify(data)));
    await rename(`${file}.tmp`, file);
}

// Premiers champs d'un fichier JSON gzippé (version, mois, dates), sans tout décompresser :
// les instantanés pèsent une cinquantaine de Mo une fois décompressés.
async function headOf(file) {
    const fd = await open(file);
    const { buffer, bytesRead } = await fd.read(Buffer.alloc(16384), 0, 16384, 0);
    await fd.close();
    const text = gunzipSync(buffer.subarray(0, bytesRead), { finishFlush: constants.Z_SYNC_FLUSH }).subarray(0, 400).toString("utf8");
    const field = (name) => new RegExp(`"${name}":"?([\\w-]+)`).exec(text)?.[1] ?? null;
    return { version: Number(field("version")), month: field("month"), date: field("date"), prev: field("prev"), prevDate: field("prevDate") };
}

export async function buildHistory({ dataDir = path.resolve(process.env.DATA_DIR || "data"), force = false, log = console.log } = {}) {
    const anfrDir = path.join(dataDir, "anfr");
    const diffDir = path.join(anfrDir, "diff");
    const historyFile = path.join(anfrDir, "history.json.gz");
    if (!existsSync(anfrDir)) return;
    const months = (await readdir(anfrDir))
        .map((f) => /^(\d{6})\.json\.gz$/.exec(f)?.[1])
        .filter(Boolean)
        .sort();
    if (months.length === 0) return;
    mkdirSync(diffDir, { recursive: true });

    const dates = {};
    for (const m of months) dates[m] = (await headOf(path.join(anfrDir, `${m}.json.gz`))).date;

    // Deux instantanés en mémoire au plus : le précédent sert au diff suivant.
    const loaded = new Map();
    const snapshot = async (m) => {
        if (!loaded.has(m)) {
            loaded.set(m, await readGzJson(path.join(anfrDir, `${m}.json.gz`)));
            while (loaded.size > 2) loaded.delete(loaded.keys().next().value);
        }
        return loaded.get(m);
    };

    // 1. Diffs mensuels.
    const recomputed = new Set();
    for (let i = 1; i < months.length; i++) {
        const [prev, m] = [months[i - 1], months[i]];
        const file = path.join(diffDir, `${m}.json.gz`);
        if (!force && existsSync(file)) {
            const h = await headOf(file);
            if (h.version === DIFF_VERSION && h.prev === prev && h.date === dates[m] && h.prevDate === dates[prev]) continue;
        }
        const diff = diffSnapshots(await snapshot(prev), await snapshot(m));
        await writeGzJson(file, diff);
        recomputed.add(m);
        const t = diff.totals;
        log(`Nouveautés ${m} (depuis ${prev}) : ${t.added} liaisons ajoutées, ${t.removed} démontées, ${t.modified} modifiées`);
    }
    for (const f of await readdir(diffDir)) {
        const m = /^(\d{6})\.json\.gz$/.exec(f)?.[1];
        if (m && (!months.includes(m) || m === months[0])) await rm(path.join(diffDir, f));
    }

    // 2. Historique : repris là où il s'arrête si tout ce qu'il a déjà replié est inchangé.
    let history = null;
    if (!force && existsSync(historyFile)) {
        const h = await readGzJson(historyFile);
        const consistent =
            h.version === HISTORY_VERSION &&
            h.months.length <= months.length &&
            h.months.every((m, i) => m === months[i] && h.dates[m] === dates[m] && !recomputed.has(m));
        if (consistent) history = h;
    }
    if (history && history.months.length === months.length) {
        log("Historique à jour.");
        return;
    }
    if (!history) {
        const first = await snapshot(months[0]);
        history = initHistory(months[0], first.date, antennaStates(first), first.refs.exploitants);
    }
    for (const m of months.slice(history.months.length)) {
        applyDiff(history, await readGzJson(path.join(diffDir, `${m}.json.gz`)));
    }
    await writeGzJson(historyFile, history);
    log(`Historique : ${Object.keys(history.antennas).length} antennes sur ${history.months.length} mois (${months[0]} à ${months.at(-1)})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const t0 = Date.now();
    const log = (msg) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} s] ${msg}`);
    buildHistory({ force: process.argv.includes("--force"), log }).catch((err) => {
        console.error(`Échec de la construction de l'historique : ${err.message}`);
        process.exit(1);
    });
}
