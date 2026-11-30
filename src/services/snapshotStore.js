import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";

const gunzipAsync = promisify(gunzip);
const MAX_CACHED = 2;

function anfrDir() {
    return path.join(path.resolve(process.env.DATA_DIR || "data"), "anfr");
}

// Le cache vit sur globalThis : Next compile ce module dans plusieurs chunks qui
// partagent le même processus, chacun rechargerait sinon ses instantanés.
const store = (globalThis.__carteFhSnapshots ??= { cache: new Map() });

/** Mois disponibles (AAAAMM), du plus ancien au plus récent. */
export async function listMonths() {
    const dir = anfrDir();
    if (!existsSync(dir)) return [];
    return (await readdir(dir))
        .map((f) => /^(\d{6})\.json\.gz$/.exec(f)?.[1])
        .filter(Boolean)
        .sort();
}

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

async function load(file) {
    const raw = await readFile(file);
    return index(JSON.parse((await gunzipAsync(raw)).toString("utf8")));
}

/** Instantané d'un mois (le plus récent si `month` est absent ou inconnu), ou null. */
export async function getSnapshot(month) {
    const months = await listMonths();
    if (months.length === 0) return null;
    const m = months.includes(month) ? month : months.at(-1);
    const file = path.join(anfrDir(), `${m}.json.gz`);
    // La date de modification fait partie de la clé : un mois réimporté est relu
    // sans redémarrer le serveur.
    const key = `${m}:${(await stat(file)).mtimeMs}`;
    if (!store.cache.has(key)) {
        for (const k of store.cache.keys()) if (k.startsWith(`${m}:`)) store.cache.delete(k);
        const pending = load(file);
        store.cache.set(key, pending);
        pending.catch(() => store.cache.delete(key));
        while (store.cache.size > MAX_CACHED) store.cache.delete(store.cache.keys().next().value);
    }
    return store.cache.get(key);
}
