// Importe un export ANFR (data.gouv.fr, « export etalab ») en instantané de la carte.
//
//   npm run import:anfr -- <AAAAMMJJ-export-etalab-data.zip> <AAAAMMJJ-export-etalab-ref.zip>
//   npm run import:anfr -- --latest          dernier export publié, s'il n'est pas déjà importé
//   npm run import:anfr -- --month AAAAMM    export d'un mois donné (rattrapage de l'historique)
//
// Écrit `<DATA_DIR>/anfr/<AAAAMM>.json.gz` (DATA_DIR vaut ./data par défaut). Chaque
// mois importé reste disponible dans le sélecteur de date de la carte.
// Les fichiers sont lus en flux : SUP_BANDE pèse à lui seul 200 Mo.

import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createGzip, gunzipSync } from "node:zlib";
import unzipper from "unzipper";
import { dmsToDecimal, parseDate, parseNumber, splitLine, systemCode } from "../src/lib/anfrParse.js";
import { ALLOWED_PREFIX, DATASET_API, exportStamp, listExports } from "../src/lib/anfrExports.js";
import { bandMask } from "../src/lib/fhBands.js";
import { buildSnapshot } from "../src/lib/anfrSnapshot.js";

const dataDir = path.resolve(process.env.DATA_DIR || "data");
const outDir = path.join(dataDir, "anfr");

const t0 = Date.now();
const log = (msg) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} s] ${msg}`);

async function* lines(zipPath, name) {
    const dir = await unzipper.Open.file(zipPath);
    const entry = dir.files.find((f) => f.path === name);
    if (!entry) throw new Error(`${name} absent de ${zipPath}`);
    const stream = entry.stream();
    stream.setEncoding("latin1");
    let first = true;
    for await (const line of readline.createInterface({ input: stream, crlfDelay: Infinity })) {
        if (first) {
            first = false;
            continue;
        }
        if (line) yield splitLine(line);
    }
}

async function readRef(refZip, name) {
    const map = {};
    for await (const [id, label] of lines(refZip, name)) map[id] = label;
    return map;
}

// Noms des communes (et arrondissements municipaux) par code INSEE, depuis l'API
// Découpage administratif. Mis en cache : la liste ne change qu'une fois par an.
async function loadCommunes() {
    const cache = path.join(dataDir, "communes.json");
    if (existsSync(cache)) return JSON.parse(await readFile(cache, "utf8"));
    const out = {};
    for (const type of ["commune-actuelle", "arrondissement-municipal"]) {
        const res = await fetch(`https://geo.api.gouv.fr/communes?type=${type}&fields=code,nom&format=json`);
        if (!res.ok) throw new Error(`geo.api.gouv.fr : HTTP ${res.status}`);
        for (const c of await res.json()) out[c.code] = c.nom;
    }
    await writeFile(cache, JSON.stringify(out));
    return out;
}

async function importArchives(dataZip, refZip, stamp) {
    const { month, date } = exportStamp(stamp);
    log(`Import de l'export du ${date}`);
    mkdirSync(outDir, { recursive: true });

    // 1. Émetteurs FH : ils décident de tout ce qu'on garde ensuite.
    const emitters = new Map();
    for await (const [emrId, systeme, sta, aer, service] of lines(dataZip, "SUP_EMETTEUR.txt")) {
        const syst = systemCode(systeme);
        if (syst === null) continue;
        emitters.set(Number(emrId), { sta, aer, syst, service: parseDate(service), bands: 0 });
    }
    log(`SUP_EMETTEUR : ${emitters.size} émetteurs FH`);
    const stationSet = new Set([...emitters.values()].map((e) => e.sta));
    const antennaKeys = new Set([...emitters.values()].map((e) => `${e.sta}:${e.aer}`));

    // 2. Bandes de fréquences.
    let nbBands = 0;
    for await (const [, , emrId, deb, fin, unit] of lines(dataZip, "SUP_BANDE.txt")) {
        const e = emitters.get(Number(emrId));
        if (!e) continue;
        e.bands |= bandMask(parseNumber(deb), parseNumber(fin), unit);
        nbBands++;
    }
    log(`SUP_BANDE : ${nbBands} bandes`);

    // 3. Antennes : azimut, hauteur, dimension, type, et support qui les porte.
    const antennas = new Map();
    for await (const [sta, aer, tae, dim, , az, h, sup] of lines(dataZip, "SUP_ANTENNE.txt")) {
        const key = `${sta}:${aer}`;
        if (!antennaKeys.has(key)) continue;
        antennas.set(key, { az: parseNumber(az), h: parseNumber(h), dim: parseNumber(dim), tae: parseNumber(tae), sup: Number(sup) });
    }
    log(`SUP_ANTENNE : ${antennas.size} antennes`);

    // 4. Exploitant de chaque station.
    const stations = new Map();
    for await (const [sta, adm] of lines(dataZip, "SUP_STATION.txt")) {
        if (stationSet.has(sta)) stations.set(sta, Number(adm));
    }
    log(`SUP_STATION : ${stations.size} stations`);

    // 5. Supports. Le fichier a une ligne par couple (support, station) : on ne garde
    // qu'une fois chaque support porteur d'une antenne FH.
    const supportIds = new Set([...antennas.values()].map((a) => a.sup));
    const supports = new Map();
    for await (const c of lines(dataZip, "SUP_SUPPORT.txt")) {
        const supId = Number(c[0]);
        if (!supportIds.has(supId) || supports.has(supId)) continue;
        const lat = dmsToDecimal(c[3], c[4], c[5], c[6]);
        const lon = dmsToDecimal(c[7], c[8], c[9], c[10]);
        if (lat === null || lon === null) continue;
        supports.set(supId, {
            lat: Math.round(lat * 1e6) / 1e6,
            lon: Math.round(lon * 1e6) / 1e6,
            nat: parseNumber(c[2]) ?? 0,
            h: parseNumber(c[11]) ?? 0,
            tpo: parseNumber(c[12]) ?? 0,
            adr: [c[13], c[14], c[15], c[16]].map((s) => (s || "").trim()).filter(Boolean).join(", "),
            cp: (c[17] || "").trim(),
            insee: (c[18] || "").trim(),
        });
    }
    log(`SUP_SUPPORT : ${supports.size} supports`);

    const refs = {
        exploitants: await readRef(refZip, "SUP_EXPLOITANT.txt"),
        natures: await readRef(refZip, "SUP_NATURE.txt"),
        proprietaires: await readRef(refZip, "SUP_PROPRIETAIRE.txt"),
        typesAntenne: await readRef(refZip, "SUP_TYPE_ANTENNE.txt"),
    };
    const communes = await loadCommunes().catch((err) => {
        console.warn(`Noms de communes indisponibles (${err.message}) : le code INSEE sera affiché.`);
        return {};
    });

    const snapshot = buildSnapshot({ month, date, emitters, antennas, stations, supports, refs, communes });
    const resolved = snapshot.links.filter((l) => l.stat & 1).length;
    log(`${snapshot.antennas.length} antennes, ${resolved} liaisons appariées, ${snapshot.links.length - resolved} antennes sans vis-à-vis`);

    const outFile = path.join(outDir, `${month}.json.gz`);
    // Écrit à côté puis renommé : le site ne doit jamais lire un instantané à moitié écrit.
    await pipeline(Readable.from([JSON.stringify(snapshot)]), createGzip(), createWriteStream(`${outFile}.tmp`));
    await rename(`${outFile}.tmp`, outFile);
    log(`Écrit : ${outFile}`);
}

// Instantané déjà présent pour ce mois, et de quel export il vient.
async function importedDate(month) {
    const file = path.join(outDir, `${month}.json.gz`);
    if (!existsSync(file)) return null;
    const head = gunzipSync(await readFile(file)).subarray(0, 200).toString("utf8");
    return /"date":"([\d-]+)"/.exec(head)?.[1] ?? null;
}

async function download(url, file) {
    if (!url.startsWith(ALLOWED_PREFIX)) throw new Error(`URL refusée : ${url}`);
    const res = await fetch(url, { signal: AbortSignal.timeout(10 * 60 * 1000) });
    if (!res.ok) throw new Error(`${url} : HTTP ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
}

// Télécharge et importe un export publié sur data.gouv.fr. Les archives passent
// par un dossier temporaire de DATA_DIR, supprimé dans tous les cas.
async function importPublished(exp, { force }) {
    const already = await importedDate(exp.month);
    if (already === exp.date && !force) {
        log(`${exp.month} déjà importé (export du ${exp.date}) : rien à faire.`);
        return;
    }
    mkdirSync(dataDir, { recursive: true });
    const tmp = await mkdtemp(path.join(dataDir, "download-"));
    try {
        const dataZip = path.join(tmp, `${exp.stamp}-export-etalab-data.zip`);
        const refZip = path.join(tmp, `${exp.stamp}-export-etalab-ref.zip`);
        log(`Téléchargement de l'export du ${exp.date}…`);
        await download(exp.dataUrl, dataZip);
        await download(exp.refUrl, refZip);
        await importArchives(dataZip, refZip, exp.stamp);
    } finally {
        await rm(tmp, { recursive: true, force: true });
    }
}

async function publishedExports() {
    const res = await fetch(DATASET_API, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`API data.gouv.fr : HTTP ${res.status}`);
    return listExports((await res.json()).resources);
}

async function main(args) {
    console.log(`[${new Date().toISOString()}] import-anfr ${args.join(" ")}`);
    const force = args.includes("--force");
    const positional = args.filter((a) => !a.startsWith("--"));
    if (args.includes("--latest")) {
        const [latest] = await publishedExports();
        if (!latest) throw new Error("Aucun export trouvé sur data.gouv.fr.");
        return importPublished(latest, { force });
    }
    const monthIdx = args.indexOf("--month");
    if (monthIdx !== -1) {
        const month = args[monthIdx + 1];
        if (!/^\d{6}$/.test(month || "")) throw new Error("--month attend un mois AAAAMM.");
        const exp = (await publishedExports()).find((e) => e.month === month);
        if (!exp) throw new Error(`Aucun export publié pour ${month}.`);
        return importPublished(exp, { force });
    }
    const [dataZip, refZip] = positional;
    if (!dataZip || !refZip) {
        throw new Error(
            "Usage : import-anfr.mjs <…-export-etalab-data.zip> <…-export-etalab-ref.zip> | --latest | --month AAAAMM [--force]",
        );
    }
    const stamp = /(\d{8})-export-etalab/.exec(path.basename(dataZip))?.[1];
    if (!stamp) throw new Error("Le nom du fichier de données doit commencer par AAAAMMJJ-export-etalab.");
    return importArchives(dataZip, refZip, stamp);
}

main(process.argv.slice(2)).catch((err) => {
    console.error(`[${new Date().toISOString()}] Échec de l'import : ${err.message}`);
    process.exit(1);
});
