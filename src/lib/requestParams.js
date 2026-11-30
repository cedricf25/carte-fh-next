// Lecture défensive des paramètres envoyés par le client (contrat des scripts PHP d'origine).

export function intOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? n : null;
}

export function floatOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : null;
}

// Liste d'entiers séparés par `|`, ou null si le paramètre est absent.
export function intSet(value) {
    if (value === null || value === undefined) return null;
    return new Set(
        String(value)
            .split("|")
            .map((v) => Number.parseInt(v, 10))
            .filter(Number.isFinite),
    );
}

// AAAAMM ou null.
export function monthParam(value) {
    return /^\d{6}$/.test(String(value || "")) ? String(value) : null;
}

/** Emprise { west, east, north, south } des paramètres de même nom, ou null s'il en manque une. */
export function boundsParam(params) {
    const bounds = {};
    for (const k of ["west", "east", "north", "south"]) {
        bounds[k] = floatOrNull(params.get(k));
        if (bounds[k] === null) return null;
    }
    return bounds;
}

/** Nombre dans [min, max], ou null s'il est absent ou hors bornes. */
export function boundedFloat(value, min, max) {
    const n = floatOrNull(value);
    return n !== null && n >= min && n <= max ? n : null;
}
