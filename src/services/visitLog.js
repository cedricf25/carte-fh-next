import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, readdir, unlink } from "node:fs/promises";
import path from "node:path";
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

/** Visites des `days` derniers jours, en ne lisant que les fichiers des mois concernés. */
export async function readVisits(days) {
    const fromMonth = new Date(Date.now() - days * DAY).toISOString().slice(0, 7);
    const files = (await readdir(visitsDir()).catch(() => []))
        .map((f) => FILE_RE.exec(f))
        .filter((m) => m && `${m[1]}-${m[2]}` >= fromMonth)
        .map((m) => m[0]);
    const events = [];
    for (const f of files) {
        for (const line of (await readFile(path.join(visitsDir(), f), "utf8")).split("\n")) {
            if (!line) continue;
            try {
                events.push(JSON.parse(line));
            } catch {
                // ligne tronquée par un arrêt brutal pendant l'écriture
            }
        }
    }
    return events;
}
