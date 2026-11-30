import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { antennasBySupport } from "../lib/antennaHistory.js";

// Nouveautés mensuelles et historique des antennes, produits par scripts/build-history.mjs.

const gunzipAsync = promisify(gunzip);
// Le flux lit une douzaine de mois d'affilée.
const MAX_DIFFS = 14;

function anfrDir() {
    return path.join(path.resolve(process.env.DATA_DIR || "data"), "anfr");
}

// Sur globalThis pour la même raison que snapshotStore.js : un cache par processus.
const store = (globalThis.__carteFhHistory ??= { diffs: new Map(), history: new Map() });

async function readGzJson(file) {
    return JSON.parse((await gunzipAsync(await readFile(file))).toString("utf8"));
}

// Relu quand le fichier change (nouvel import), sans redémarrer le serveur.
async function cached(cache, key, file, transform = (x) => x) {
    const full = `${key}:${(await stat(file)).mtimeMs}`;
    if (!cache.has(full)) {
        for (const k of cache.keys()) if (k.startsWith(`${key}:`)) cache.delete(k);
        const pending = readGzJson(file).then(transform);
        cache.set(full, pending);
        pending.catch(() => cache.delete(full));
    }
    return cache.get(full);
}

/** Mois (AAAAMM) qui ont un diff, du plus ancien au plus récent. */
export async function listDiffMonths() {
    const dir = path.join(anfrDir(), "diff");
    if (!existsSync(dir)) return [];
    return (await readdir(dir))
        .map((f) => /^(\d{6})\.json\.gz$/.exec(f)?.[1])
        .filter(Boolean)
        .sort();
}

/** Nouveautés d'un mois par rapport au mois importé précédent, ou null. */
export async function getDiff(month) {
    if (!/^\d{6}$/.test(month || "")) return null;
    const file = path.join(anfrDir(), "diff", `${month}.json.gz`);
    if (!existsSync(file)) return null;
    const diff = await cached(store.diffs, month, file);
    while (store.diffs.size > MAX_DIFFS) store.diffs.delete(store.diffs.keys().next().value);
    return diff;
}

/** Historique des antennes, avec l'index par support (`bySupport`), ou null. */
export async function getHistory() {
    const file = path.join(anfrDir(), "history.json.gz");
    if (!existsSync(file)) return null;
    return cached(store.history, "history", file, (h) => ({ ...h, bySupport: antennasBySupport(h) }));
}
