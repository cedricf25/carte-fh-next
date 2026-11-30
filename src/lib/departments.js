// Département d'un support, tiré du code INSEE de sa commune : deux caractères en
// métropole (Corse comprise, 2A et 2B), trois outre-mer (971 à 978, 984 à 989).
export function departmentOf(insee) {
    const code = String(insee || "").toUpperCase();
    if (!/^[0-9][0-9AB][0-9]{3}$/.test(code)) return null;
    return code.startsWith("97") || code.startsWith("98") ? code.slice(0, 3) : code.slice(0, 2);
}

const DEP_RE = /^(\d{2}|2A|2B|9[78]\d)$/;

/**
 * Liste de départements séparés par `|` ou `,` (paramètre `dep`), ou null si absente
 * ou vide. « 20 », l'ancien code de la Corse, vaut 2A et 2B.
 */
export function parseDepartments(value) {
    if (value === null || value === undefined) return null;
    const out = new Set();
    for (const raw of String(value).split(/[|,]/)) {
        const d = raw.trim().toUpperCase();
        if (d === "20") {
            out.add("2A");
            out.add("2B");
        } else if (DEP_RE.test(d)) out.add(d);
    }
    return out.size ? out : null;
}
