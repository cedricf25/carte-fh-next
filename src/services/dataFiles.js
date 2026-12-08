import { existsSync } from "node:fs";
import { open, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { constants, gunzip, gzip } from "node:zlib";

// Fichiers de données sous DATA_DIR (./data par défaut), partagés par le site et les
// scripts d'import : instantanés mensuels, nouveautés, historique, statistiques.

const gunzipAsync = promisify(gunzip);
const gzipAsync = promisify(gzip);

export const dataDir = () => path.resolve(process.env.DATA_DIR || "data");
export const anfrDir = () => path.join(dataDir(), "anfr");
export const snapshotFile = (month) => path.join(anfrDir(), `${month}.json.gz`);
export const diffFile = (month) => path.join(anfrDir(), "diff", `${month}.json.gz`);
export const historyFile = () => path.join(anfrDir(), "history.json.gz");
export const statsFile = (month) => path.join(anfrDir(), "stats", `${month}.json`);
export const visitsDir = () => process.env.ANALYTICS_DIR || path.join(dataDir(), "visits");

/** Mois (AAAAMM) des fichiers `<AAAAMM><ext>` d'un dossier, du plus ancien au plus récent. */
export async function monthsIn(dir, ext = ".json.gz") {
    if (!existsSync(dir)) return [];
    const re = new RegExp(`^(\\d{6})${ext.replaceAll(".", "\\.")}$`);
    return (await readdir(dir))
        .map((f) => re.exec(f)?.[1])
        .filter(Boolean)
        .sort();
}

export async function readGzJson(file) {
    return JSON.parse((await gunzipAsync(await readFile(file))).toString("utf8"));
}

// Écrit à côté puis renomme : le site ne lit jamais un fichier à moitié écrit.
export async function writeAtomic(file, content) {
    await writeFile(`${file}.tmp`, content);
    await rename(`${file}.tmp`, file);
}

export async function writeGzJson(file, data) {
    await writeAtomic(file, await gzipAsync(JSON.stringify(data)));
}

/**
 * Premiers champs d'un fichier JSON gzippé (version, mois, dates), sans tout
 * décompresser : les instantanés pèsent une cinquantaine de Mo une fois décompressés.
 */
export async function readGzHead(file) {
    const fd = await open(file);
    try {
        const { buffer, bytesRead } = await fd.read(Buffer.alloc(16384), 0, 16384, 0);
        const text = (await gunzipAsync(buffer.subarray(0, bytesRead), { finishFlush: constants.Z_SYNC_FLUSH })).subarray(0, 400).toString("utf8");
        const field = (name) => new RegExp(`"${name}":"?([\\w-]+)`).exec(text)?.[1] ?? null;
        return { version: Number(field("version")), month: field("month"), date: field("date"), prev: field("prev"), prevDate: field("prevDate") };
    } finally {
        await fd.close();
    }
}

/**
 * Cache par processus d'un fichier lu et transformé, relu dès que sa date de
 * modification change (réimport) sans redémarrer le serveur. `max` borne le nombre
 * de fichiers gardés, les plus anciens lus partant les premiers.
 */
export function fileCache(load, { max = Infinity } = {}) {
    const entries = new Map(); // fichier → { mtime, value: Promise }
    return async function get(file) {
        const mtime = (await stat(file)).mtimeMs;
        const hit = entries.get(file);
        if (hit?.mtime === mtime) return hit.value;
        const value = load(file);
        entries.delete(file);
        entries.set(file, { mtime, value });
        value.catch(() => entries.get(file)?.value === value && entries.delete(file));
        while (entries.size > max) entries.delete(entries.keys().next().value);
        return value;
    };
}

// Next compile un même module dans plusieurs chunks qui partagent le processus : les
// caches vivent sur globalThis pour qu'aucun ne recharge ses fichiers de son côté.
export function processSingleton(key, create) {
    return (globalThis[`__carteFh_${key}`] ??= create());
}
