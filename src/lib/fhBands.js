// Bandes de l'interface d'origine : l'indice est le bit du masque `bande_code`
// envoyé par le client (bit 0 = « Autres »). Bornes en GHz, centre de la bande
// déclarée à l'ANFR inclus dans [min, max[.
export const FH_BANDS = [
    { bit: 0, label: "Autres", min: null, max: null },
    { bit: 1, label: "150 MHz", min: 0.1, max: 0.3 },
    { bit: 2, label: "450 MHz", min: 0.3, max: 0.6 },
    { bit: 3, label: "1,4 GHz", min: 1.3, max: 1.6 },
    { bit: 4, label: "4 GHz", min: 3.4, max: 5 },
    { bit: 5, label: "6 GHz", min: 5.9, max: 7.125 },
    { bit: 6, label: "8 GHz", min: 7.125, max: 8.5 },
    { bit: 7, label: "11 GHz", min: 10, max: 11.7 },
    { bit: 8, label: "13 GHz", min: 12.7, max: 13.3 },
    { bit: 9, label: "14 GHz", min: 14.2, max: 15.4 },
    { bit: 10, label: "18 GHz", min: 17.7, max: 19.7 },
    { bit: 11, label: "23 GHz", min: 21.2, max: 23.6 },
    { bit: 12, label: "26 GHz", min: 24.2, max: 27.5 },
    { bit: 13, label: "32 GHz", min: 31, max: 33.4 },
    { bit: 14, label: "38 GHz", min: 36, max: 40.5 },
    { bit: 15, label: "70/80 GHz", min: 71, max: 86 },
];

/** Centre (GHz) d'une bande de FH_BANDS, null pour « Autres ». */
// Arrondi : 1,3 + 1,6 ne tombe pas juste en virgule flottante.
export const bandCenterGhz = (band) => (band.min === null ? null : Math.round(((band.min + band.max) / 2) * 1e4) / 1e4);

/** Libellés des bandes d'un masque `bande_code`. */
export function bandLabels(mask) {
    return FH_BANDS.filter((b) => mask & (1 << b.bit)).map((b) => b.label);
}

const UNIT_TO_GHZ = { K: 1e-6, M: 1e-3, G: 1 };

export function toGhz(value, unit) {
    const factor = UNIT_TO_GHZ[String(unit || "").trim().toUpperCase()];
    if (factor === undefined || !Number.isFinite(value)) return null;
    return value * factor;
}

// Masque d'une bande déclarée (début/fin dans l'unité ANFR K, M ou G).
export function bandMask(start, end, unit) {
    const s = toGhz(start, unit);
    const e = toGhz(end, unit);
    if (s === null || e === null) return 1;
    const center = (s + e) / 2;
    const band = FH_BANDS.find((b) => b.min !== null && center >= b.min && center < b.max);
    return 1 << (band ? band.bit : 0);
}
