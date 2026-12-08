import { createHash } from "node:crypto";
import { appendFile, mkdir, open, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { addVisit, compactAggregates, createAggregates } from "../lib/visitStats.js";
import { aiBotName, classifyVisitor } from "../lib/visitorKind.js";
import { visitsDir } from "./dataFiles.js";

// Journal des visites : un fichier NDJSON par mois sous DATA_DIR/visits, sans cookie
// ni adresse IP conservée. Un visiteur est une empreinte (IP, User-Agent) salée et
// renouvelée chaque jour : impossible de le suivre d'un jour à l'autre.

const SALT = process.env.ANALYTICS_SALT || "carte-fh-default-salt";
const RETENTION_DAYS = Number(process.env.ANALYTICS_RETENTION_DAYS || 90);
const DAY = 24 * 3600 * 1000;
const FILE_RE = /^visits-(\d{4})-(\d{2})\.ndjson$/;

const fileFor = (ts) => path.join(visitsDir(), `visits-${new Date(ts).toISOString().slice(0, 7)}.ndjson`);

let dirReady = null;
const ensureDir = () => (dirReady ??= mkdir(visitsDir(), { recursive: true }));

function dailyVisitorHash(ip, userAgent) {
    const day = new Date().toISOString().slice(0, 10);
    return createHash("sha256").update(`${SALT}|${day}|${ip}|${userAgent}`).digest("hex").slice(0, 16);
}

// nginx-proxy-manager pose X-Real-IP ; le premier élément de X-Forwarded-For, lui,
// vient du client et peut être inventé.
function clientIp(headers) {
    return headers.get("x-real-ip") || headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "0.0.0.0";
}

// geoip-lite charge sa base en mémoire à la première visite. L'image n'embarque que
// la base des pays (6 Mo, voir docker/Dockerfile) : sans la base des villes, geoip-lite
// se rabat dessus au lieu de garder plus de 100 Mo en mémoire.
let geoip;
async function countryOf(ip, headerCountry) {
    if (headerCountry && headerCountry !== "XX") return headerCountry.toUpperCase();
    try {
        geoip ??= (await import("geoip-lite")).default;
        return geoip.lookup(ip)?.country || null;
    } catch {
        return null;
    }
}

export function recordVisit(pathname, headers) {
    const ua = headers.get("user-agent") || "";
    const ip = clientIp(headers);
    const headerCountry = headers.get("cf-ipcountry") || headers.get("x-country");
    const kind = classifyVisitor(ua);
    const event = {
        ts: Date.now(),
        visitor: dailyVisitorHash(ip, ua),
        kind,
        botName: kind === "ai" ? aiBotName(ua) : null,
        path: pathname,
        country: null,
        referrer: headers.get("referer") || null,
    };
    queueMicrotask(async () => {
        try {
            event.country = await countryOf(ip, headerCountry);
            await append(event);
        } catch (err) {
            console.error("[visites] écriture impossible", err);
        }
    });
}

async function append(event) {
    await ensureDir();
    await appendFile(fileFor(event.ts), JSON.stringify(event) + "\n", "utf8");
    maybePurge();
}

let lastPurge = 0;
function maybePurge() {
    if (Date.now() - lastPurge < DAY) return;
    lastPurge = Date.now();
    purgeOldFiles().catch((err) => console.error("[visites] purge impossible", err));
}

async function purgeOldFiles() {
    const cutoff = Date.now() - RETENTION_DAYS * DAY;
    for (const f of await readdir(visitsDir()).catch(() => [])) {
        const m = FILE_RE.exec(f);
        if (m && Date.UTC(Number(m[1]), Number(m[2]), 1) < cutoff) await unlink(path.join(visitsDir(), f));
    }
}

// Totaux par jour tenus à jour au fil des lectures : chaque fichier est relu à partir
// de l'endroit où la lecture précédente s'était arrêtée, seules les nouvelles lignes
// sont analysées. Un fichier raccourci ou remplacé fait tout reprendre de zéro.
const CHUNK = 8 * 1024 * 1024;
let aggregates = createAggregates();
let offsets = new Map();
let refreshing = null;

async function readNewLines(file, from, size) {
    const fd = await open(file);
    try {
        const buffer = Buffer.alloc(Math.min(CHUNK, size - from));
        let offset = from;
        while (offset < size) {
            const { bytesRead } = await fd.read(buffer, 0, Math.min(buffer.length, size - offset), offset);
            const end = buffer.subarray(0, bytesRead).lastIndexOf(0x0a);
            // Ligne en cours d'écriture : elle sera lue à la prochaine actualisation.
            if (end < 0) break;
            for (const line of buffer.toString("utf8", 0, end).split("\n")) {
                if (!line) continue;
                try {
                    addVisit(aggregates, JSON.parse(line));
                } catch {
                    // ligne tronquée par un arrêt brutal pendant l'écriture
                }
            }
            offset += end + 1;
        }
        return offset;
    } finally {
        await fd.close();
    }
}

async function refresh() {
    const files = (await readdir(visitsDir()).catch(() => [])).filter((f) => FILE_RE.test(f)).sort();
    const sizes = new Map();
    for (const f of files) sizes.set(f, (await stat(path.join(visitsDir(), f))).size);
    if ([...offsets].some(([f, offset]) => sizes.has(f) && sizes.get(f) < offset)) {
        aggregates = createAggregates();
        offsets = new Map();
    }
    for (const f of files) {
        const from = offsets.get(f) ?? 0;
        if (sizes.get(f) > from) offsets.set(f, await readNewLines(path.join(visitsDir(), f), from, sizes.get(f)));
    }
    compactAggregates(aggregates, { keepDays: Math.max(RETENTION_DAYS, 90) + 1 });
}

/** Totaux par jour des visites journalisées, à résumer par summarizeAggregates. */
export async function visitAggregates() {
    // Deux affichages simultanés partagent la même actualisation.
    refreshing ??= refresh().finally(() => (refreshing = null));
    await refreshing;
    return aggregates;
}
