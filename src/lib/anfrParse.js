// Lecture des fichiers « export etalab » de l'ANFR (data.gouv.fr) :
// CSV séparé par `;`, encodé en latin1, décimales à virgule, dates jj/mm/aaaa,
// coordonnées en degrés/minutes/secondes.

// Les fichiers sont en latin1, mais quelques lignes y ont été saisies en UTF-8
// (16 dans SUP_SUPPORT d'octobre 2026) : lues en latin1, elles donnent « montÃ©e ».
// Un octet de tête UTF-8 suivi d'un octet de continuation n'a pas de sens en
// latin1 (ce sont des caractères de contrôle C1) : on redécode alors la ligne.
const UTF8_SEQUENCE = /[\xC2-\xF4][\x80-\xBF]/;

export function fixEncoding(line) {
    if (!UTF8_SEQUENCE.test(line)) return line;
    const decoded = Buffer.from(line, "latin1").toString("utf8");
    return decoded.includes("�") ? line : decoded;
}

export function splitLine(line) {
    return fixEncoding(line.replace(/\r$/, "")).split(";");
}

export function parseNumber(value) {
    if (value === undefined || value === null) return null;
    const s = String(value).trim().replace(",", ".");
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}

// Renvoie un horodatage (ms) ou null.
export function parseDate(value) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || "").trim());
    if (!m) return null;
    const t = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return Number.isFinite(t) ? t : null;
}

export function dmsToDecimal(deg, min, sec, hemisphere) {
    const d = parseNumber(deg);
    if (d === null) return null;
    const value = d + (parseNumber(min) ?? 0) / 60 + (parseNumber(sec) ?? 0) / 3600;
    const h = String(hemisphere || "").trim().toUpperCase();
    return h === "S" || h === "W" ? -value : value;
}

// Systèmes affichés par la carte ; l'indice est le code `syst` de l'interface d'origine.
export const FH_SYSTEMS = ["FH", "FH ABI", "BLR 3 GHZ"];

export function systemCode(label) {
    const i = FH_SYSTEMS.indexOf(String(label || "").trim().toUpperCase());
    return i === -1 ? null : i;
}
