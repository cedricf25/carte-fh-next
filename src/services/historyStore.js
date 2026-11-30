import { existsSync } from "node:fs";
import path from "node:path";
import { antennasBySupport } from "../lib/antennaHistory.js";
import { anfrDir, diffFile, fileCache, historyFile, monthsIn, processSingleton, readGzJson } from "./dataFiles.js";

// Nouveautés mensuelles et historique des antennes, produits par scripts/build-history.mjs.

// Le flux lit une douzaine de mois d'affilée.
const MAX_DIFFS = 14;

const loadDiff = processSingleton("diffs", () => fileCache(readGzJson, { max: MAX_DIFFS }));
async function readHistory(file) {
    const h = await readGzJson(file);
    return { ...h, bySupport: antennasBySupport(h) };
}
const loadHistory = processSingleton("history", () => fileCache(readHistory, { max: 1 }));

/** Mois (AAAAMM) qui ont un diff, du plus ancien au plus récent. */
export const listDiffMonths = () => monthsIn(path.join(anfrDir(), "diff"));

/** Nouveautés d'un mois par rapport au mois importé précédent, ou null. */
export async function getDiff(month) {
    if (!/^\d{6}$/.test(month || "")) return null;
    const file = diffFile(month);
    return existsSync(file) ? loadDiff(file) : null;
}

/** Historique des antennes, avec l'index par support (`bySupport`), ou null. */
export async function getHistory() {
    const file = historyFile();
    return existsSync(file) ? loadHistory(file) : null;
}
