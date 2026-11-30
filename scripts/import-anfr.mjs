// Importe un export ANFR (data.gouv.fr, « export etalab ») en instantané de la carte.
//
//   npm run import:anfr -- <AAAAMMJJ-export-etalab-data.zip> <AAAAMMJJ-export-etalab-ref.zip>
//   npm run import:anfr -- --latest          dernier export publié, s'il n'est pas déjà importé
//   npm run import:anfr -- --month AAAAMM    export d'un mois donné
//   npm run import:anfr -- --all             tous les mois publiés depuis 2015 qui manquent
//
// Écrit `<DATA_DIR>/anfr/<AAAAMM>.json.gz` (DATA_DIR vaut ./data par défaut) et ses
// statistiques `<DATA_DIR>/anfr/stats/<AAAAMM>.json` (build-stats.mjs). Chaque
// mois importé reste disponible dans le sélecteur de date de la carte. Met ensuite à
// jour les nouveautés et l'historique (scripts/build-history.mjs).
// Les fichiers sont lus en flux : SUP_BANDE pèse à lui seul 200 Mo.

import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { mkdtemp, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createGzip, gunzipSync } from "node:zlib";
import unzipper from "unzipper";
import { dmsToDecimal, parseDate, parseNumber, splitLine, systemCode } from "../src/lib/anfrParse.js";
import { ALLOWED_PREFIX, DATASET_API, exportMonth, listExports } from "../src/lib/anfrExports.js";
import { bandMask } from "../src/lib/fhBands.js";
import { buildSnapshot } from "../src/lib/anfrSnapshot.js";
import { addMobileSite, compactMobileSites, mobileTechMask } from "../src/lib/mobileSites.js";
import { writeMonthStats } from "./build-stats.mjs";
import { buildHistory } from "./build-history.mjs";

const dataDir = path.resolve(process.env.DATA_DIR || "data");
const outDir = path.join(dataDir, "anfr");

const t0 = Date.now();
const log = (msg) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} s] ${msg}`);

// Lignes d'une table, lues par nom de colonne : l'ordre et la présence des colonnes
// ont varié depuis 2015 (pas de SUP_ID dans SUP_ANTENNE ni de date de mise en
// service dans SUP_EMETTEUR avant 2019, `Dte_En_Service` en casse mixte…).
async function* rows(zipPath, name) {
    const dir = await unzipper.Open.file(zipPath);
    const entry = dir.files.find((f) => path.basename(f.path).toUpperCase() === name.toUpperCase());
    if (!entry) throw new Error(`${name} absent de ${path.basename(zipPath)}`);
    const stream = entry.stream();
    stream.setEncoding("latin1");
    let index = null;
    for await (const line of readline.createInterface({ input: stream, crlfDelay: Infinity })) {
        if (!line) continue;
        const cells = splitLine(line);
        if (!index) {
            index = Object.fromEntries(cells.map((h, i) => [h.trim().toUpperCase(), i]));
            continue;
        }
        yield (column) => {
            const i = index[column];
            return i === undefined ? undefined : (cells[i] ?? "").trim();
        };
    }
}

async function hasColumn(zipPath, name, column) {
    const dir = await unzipper.Open.file(zipPath);
    const entry = dir.files.find((f) => path.basename(f.path).toUpperCase() === name.toUpperCase());
    if (!entry) return false;
    const stream = entry.stream();
    stream.setEncoding("latin1");
    for await (const line of readline.createInterface({ input: stream, crlfDelay: Infinity })) {
        stream.destroy();
        return splitLine(line).some((h) => h.trim().toUpperCase() === column);
    }
    return false;
}

// Identifiant numérique normalisé : les exports de 2015 écrivent `2,00` pour 2.
function idOf(value) {
    const n = parseNumber(value);
    return n === null ? null : String(Math.trunc(n));
}

// Tables de référence : identifiant en première colonne, libellé en seconde.
async function readRef(refZip, name, idColumn, labelColumn) {
    const map = {};
    for await (const get of rows(refZip, name)) {
        const id = idOf(get(idColumn));
        if (id !== null) map[id] = get(labelColumn);
    }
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

async function importArchives(dataZip, refZip, { month, date }) {
    log(`Import de l'export du ${date}`);
    mkdirSync(outDir, { recursive: true });

    // 1. Émetteurs FH : ils décident de tout ce qu'on garde ensuite. Des émetteurs
    //    mobiles, on ne retient que les technologies présentes sur leur station.
    const emitters = new Map();
    const mobileStations = new Map();
    for await (const get of rows(dataZip, "SUP_EMETTEUR.txt")) {
        const syst = systemCode(get("EMR_LB_SYSTEME"));
        const mobileMask = syst === null ? mobileTechMask(get("EMR_LB_SYSTEME")) : 0;
        if (mobileMask) mobileStations.set(get("STA_NM_ANFR"), (mobileStations.get(get("STA_NM_ANFR")) || 0) | mobileMask);
        const emrId = idOf(get("EMR_ID"));
        if (syst === null || emrId === null) continue;
        emitters.set(Number(emrId), {
            sta: get("STA_NM_ANFR"),
            aer: idOf(get("AER_ID")),
            syst,
            service: parseDate(get("EMR_DT_SERVICE")),
            bands: 0,
        });
    }
    log(`SUP_EMETTEUR : ${emitters.size} émetteurs FH`);
    const stationSet = new Set([...emitters.values()].map((e) => e.sta));
    const antennaKeys = new Set([...emitters.values()].map((e) => `${e.sta}:${e.aer}`));

    // 2. Bandes de fréquences.
    let nbBands = 0;
    for await (const get of rows(dataZip, "SUP_BANDE.txt")) {
        const e = emitters.get(Number(idOf(get("EMR_ID"))));
        if (!e) continue;
        e.bands |= bandMask(parseNumber(get("BAN_NB_F_DEB")), parseNumber(get("BAN_NB_F_FIN")), get("BAN_FG_UNITE"));
        nbBands++;
    }
    log(`SUP_BANDE : ${nbBands} bandes`);

    // 3. Exploitant de chaque station, et sa date de mise en service : avant 2019,
    //    SUP_EMETTEUR n'avait pas de date propre, celle de la station en tient lieu.
    const stations = new Map();
    const stationService = new Map();
    const mobileOps = new Map();
    for await (const get of rows(dataZip, "SUP_STATION.txt")) {
        const sta = get("STA_NM_ANFR");
        if (mobileStations.has(sta)) mobileOps.set(sta, Number(idOf(get("ADM_ID"))));
        if (!stationSet.has(sta)) continue;
        stations.set(sta, Number(idOf(get("ADM_ID"))));
        stationService.set(sta, parseDate(get("DTE_EN_SERVICE")));
    }
    if (!(await hasColumn(dataZip, "SUP_EMETTEUR.txt", "EMR_DT_SERVICE"))) {
        for (const e of emitters.values()) e.service = stationService.get(e.sta) ?? null;
    }
    log(`SUP_STATION : ${stations.size} stations`);

    // 4. Supports des stations FH. Le fichier a une ligne par couple (support,
    //    station) ; avant 2019, une antenne n'y renvoie que par sa station.
    const supports = new Map();
    const stationSupport = new Map();
    const mobileBySupport = new Map();
    for await (const get of rows(dataZip, "SUP_SUPPORT.txt")) {
        const sta = get("STA_NM_ANFR");
        if (mobileStations.has(sta)) {
            addMobileSite(mobileBySupport, Number(idOf(get("SUP_ID"))), mobileOps.get(sta), mobileStations.get(sta));
        }
        if (!stationSet.has(sta)) continue;
        const supId = Number(idOf(get("SUP_ID")));
        if (!stationSupport.has(sta)) stationSupport.set(sta, supId);
        if (supports.has(supId)) continue;
        const lat = dmsToDecimal(get("COR_NB_DG_LAT"), get("COR_NB_MN_LAT"), get("COR_NB_SC_LAT"), get("COR_CD_NS_LAT"));
        const lon = dmsToDecimal(get("COR_NB_DG_LON"), get("COR_NB_MN_LON"), get("COR_NB_SC_LON"), get("COR_CD_EW_LON"));
        if (lat === null || lon === null) continue;
        supports.set(supId, {
            lat: Math.round(lat * 1e6) / 1e6,
            lon: Math.round(lon * 1e6) / 1e6,
            nat: Number(idOf(get("NAT_ID")) ?? 0),
            h: parseNumber(get("SUP_NM_HAUT")) ?? 0,
            tpo: Number(idOf(get("TPO_ID")) ?? 0),
            adr: ["ADR_LB_LIEU", "ADR_LB_ADD1", "ADR_LB_ADD2", "ADR_LB_ADD3"].map(get).filter(Boolean).join(", "),
            cp: get("ADR_NM_CP") || "",
            insee: get("COM_CD_INSEE") || "",
        });
    }
    log(`SUP_SUPPORT : ${supports.size} supports`);
    // Sites mobiles des supports FH (champ optionnel `mob`). Le rattachement se fait
    // par station : une station mobile déclarée sur deux supports compte sur les deux.
    let nbMobile = 0;
    for (const [supId, s] of supports) {
        const ops = mobileBySupport.get(supId);
        if (!ops) continue;
        s.mob = compactMobileSites(ops);
        nbMobile++;
    }
    log(`${mobileStations.size} stations mobiles, ${nbMobile} supports FH portant un site mobile`);

    // 5. Antennes : azimut, hauteur, dimension, type, et support qui les porte.
    const antennas = new Map();
    for await (const get of rows(dataZip, "SUP_ANTENNE.txt")) {
        const sta = get("STA_NM_ANFR");
        const key = `${sta}:${idOf(get("AER_ID"))}`;
        if (!antennaKeys.has(key)) continue;
        const ownSupport = idOf(get("SUP_ID"));
        antennas.set(key, {
            az: parseNumber(get("AER_NB_AZIMUT")),
            h: parseNumber(get("AER_NB_ALT_BAS")),
            dim: parseNumber(get("AER_NB_DIMENSION")),
            tae: Number(idOf(get("TAE_ID")) ?? 0),
            sup: ownSupport !== null ? Number(ownSupport) : stationSupport.get(sta),
        });
    }
    log(`SUP_ANTENNE : ${antennas.size} antennes`);

    const refs = {
        exploitants: await readRef(refZip, "SUP_EXPLOITANT.txt", "ADM_ID", "ADM_LB_NOM"),
        natures: await readRef(refZip, "SUP_NATURE.txt", "NAT_ID", "NAT_LB_NOM"),
        proprietaires: await readRef(refZip, "SUP_PROPRIETAIRE.txt", "TPO_ID", "TPO_LB"),
        typesAntenne: await readRef(refZip, "SUP_TYPE_ANTENNE.txt", "TAE_ID", "TAE_LB"),
    };
    const communes = await loadCommunes().catch((err) => {
        console.warn(`Noms de communes indisponibles (${err.message}) : le code INSEE sera affiché.`);
        return {};
    });

    // Une antenne est « activée » à la date de l'export, pas à celle de l'import :
    // un mois rattrapé après coup verrait sinon toutes ses mises en service futures.
    const snapshot = buildSnapshot({ month, date, emitters, antennas, stations, supports, refs, communes, now: Date.parse(date) });
    const resolved = snapshot.links.filter((l) => l.stat & 1).length;
    log(`${snapshot.antennas.length} antennes, ${resolved} liaisons appariées, ${snapshot.links.length - resolved} antennes sans vis-à-vis`);

    const outFile = path.join(outDir, `${month}.json.gz`);
    // Écrit à côté puis renommé : le site ne doit jamais lire un instantané à moitié écrit.
    await pipeline(Readable.from([JSON.stringify(snapshot)]), createGzip(), createWriteStream(`${outFile}.tmp`));
    await rename(`${outFile}.tmp`, outFile);
    log(`Écrit : ${outFile}`);
    log(`Statistiques : ${await writeMonthStats(snapshot)}`);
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
    // Certaines ressources anciennes renvoient une page « 404 » HTML avec un statut 200.
    const fd = await open(file);
    const { buffer } = await fd.read(Buffer.alloc(2), 0, 2, 0);
    await fd.close();
    if (buffer.toString("latin1") !== "PK") throw new Error(`${url} : pas une archive zip (ressource disparue ?)`);
}

// Février 2018 : l'archive publiée contient les tables de référence et, à côté,
// une seconde archive qui porte les données. On importe alors celle-ci.
async function unnest(zipPath, tmp) {
    const dir = await unzipper.Open.file(zipPath);
    if (dir.files.some((f) => path.basename(f.path).toUpperCase() === "SUP_EMETTEUR.TXT")) return zipPath;
    const inner = dir.files.filter((f) => /\.zip$/i.test(f.path));
    if (inner.length !== 1) return zipPath;
    const innerPath = path.join(tmp, "data-inner.zip");
    await pipeline(inner[0].stream(), createWriteStream(innerPath));
    log(`Données lues dans l'archive incluse ${path.basename(inner[0].path)}`);
    return innerPath;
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
        const dataZip = path.join(tmp, "data.zip");
        const refZip = path.join(tmp, "ref.zip");
        log(`Téléchargement de l'export du ${exp.date}…`);
        await download(exp.dataUrl, dataZip);
        await download(exp.refUrl, refZip);
        await importArchives(await unnest(dataZip, tmp), refZip, exp);
    } finally {
        await rm(tmp, { recursive: true, force: true });
    }
}

// L'API de data.gouv.fr dépasse parfois 30 s (quatre mois en échec le 30/11/2026) :
// délai plus long et trois essais.
async function publishedExports() {
    for (let attempt = 1; ; attempt++) {
        try {
            const res = await fetch(DATASET_API, { signal: AbortSignal.timeout(120000) });
            if (!res.ok) throw new Error(`API data.gouv.fr : HTTP ${res.status}`);
            return listExports((await res.json()).resources);
        } catch (err) {
            if (attempt >= 3) throw err;
            log(`API data.gouv.fr : ${err.message}, nouvel essai dans 30 s`);
            await new Promise((r) => setTimeout(r, 30000));
        }
    }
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
    if (args.includes("--all")) {
        // Rattrapage : tous les mois publiés, du plus ancien au plus récent. Un mois
        // en échec (archive disparue, format illisible) n'arrête pas les suivants.
        const failed = [];
        for (const exp of (await publishedExports()).reverse()) {
            try {
                await importPublished(exp, { force });
            } catch (err) {
                failed.push(exp.month);
                console.error(`${exp.month} : ${err.message}`);
            }
        }
        log(failed.length ? `Terminé, ${failed.length} mois en échec : ${failed.join(" ")}` : "Terminé, aucun échec.");
        return;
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
            "Usage : import-anfr.mjs <…-export-etalab-data.zip> <…-export-etalab-ref.zip> | --latest | --month AAAAMM | --all [--force]",
        );
    }
    const m = /(\d{4})(\d{2})(\d{2})-export-etalab/.exec(path.basename(dataZip));
    if (!m) throw new Error("Le nom du fichier de données doit commencer par AAAAMMJJ-export-etalab.");
    const time = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return importArchives(dataZip, refZip, { month: exportMonth(time), date: `${m[1]}-${m[2]}-${m[3]}` });
}

main(process.argv.slice(2))
    .catch((err) => {
        console.error(`[${new Date().toISOString()}] Échec de l'import : ${err.message}`);
        process.exit(1);
    })
    // Nouveautés et historique, une seule fois même après --all : incrémental, il ne
    // recalcule que les mois nouveaux ou réimportés.
    .then(() => buildHistory({ dataDir, log }))
    .catch((err) => {
        console.error(`[${new Date().toISOString()}] Échec de l'historique : ${err.message}`);
        process.exit(1);
    });
