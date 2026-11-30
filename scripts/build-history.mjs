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
import { rm } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { antennaStates, DIFF_VERSION, diffSnapshots } from "../src/lib/snapshotDiff.js";
import { applyDiff, HISTORY_VERSION, initHistory } from "../src/lib/antennaHistory.js";
import { anfrDir, diffFile, historyFile, monthsIn, readGzHead, readGzJson, snapshotFile, writeGzJson } from "../src/services/dataFiles.js";

export async function buildHistory({ force = false, log = console.log } = {}) {
    const diffDir = path.join(anfrDir(), "diff");
    const months = await monthsIn(anfrDir());
    if (months.length === 0) return;
    mkdirSync(diffDir, { recursive: true });

    const dates = {};
    for (const m of months) dates[m] = (await readGzHead(snapshotFile(m))).date;

    // Deux instantanés en mémoire au plus : le précédent sert au diff suivant.
    const loaded = new Map();
    const snapshot = async (m) => {
        if (!loaded.has(m)) {
            loaded.set(m, await readGzJson(snapshotFile(m)));
            while (loaded.size > 2) loaded.delete(loaded.keys().next().value);
        }
        return loaded.get(m);
    };

    // 1. Diffs mensuels.
    const recomputed = new Set();
    for (let i = 1; i < months.length; i++) {
        const [prev, m] = [months[i - 1], months[i]];
        const file = diffFile(m);
        if (!force && existsSync(file)) {
            const h = await readGzHead(file);
            if (h.version === DIFF_VERSION && h.prev === prev && h.date === dates[m] && h.prevDate === dates[prev]) continue;
        }
        const diff = diffSnapshots(await snapshot(prev), await snapshot(m));
        await writeGzJson(file, diff);
        recomputed.add(m);
        const t = diff.totals;
        log(`Nouveautés ${m} (depuis ${prev}) : ${t.added} liaisons ajoutées, ${t.removed} démontées, ${t.modified} modifiées`);
    }
    for (const m of await monthsIn(diffDir)) {
        if (!months.includes(m) || m === months[0]) await rm(diffFile(m));
    }

    // 2. Historique : repris là où il s'arrête si tout ce qu'il a déjà replié est inchangé.
    let history = null;
    if (!force && existsSync(historyFile())) {
        const h = await readGzJson(historyFile());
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
        applyDiff(history, await readGzJson(diffFile(m)));
    }
    await writeGzJson(historyFile(), history);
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
