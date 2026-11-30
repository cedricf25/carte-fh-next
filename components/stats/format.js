const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const shortMonth = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" });
const longMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

const monthDate = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(4, 6)) - 1, 1));

export const fmtInt = (v) => (v === null || v === undefined ? "–" : integer.format(v));
export const fmtKm = (v) => (v === null || v === undefined ? "–" : `${decimal.format(v)} km`);
export const fmtPct = (v, digits = 1) =>
    v === null || v === undefined
        ? "–"
        : `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v * 100)} %`;
export const fmtMonth = (month) => shortMonth.format(monthDate(month));
export const fmtMonthLong = (month) => longMonth.format(monthDate(month));

/** « de mai 2015 », « d'octobre 2026 ». */
export const fromMonth = (month) => {
    const label = fmtMonthLong(month);
    return /^[aeiouéèêh]/i.test(label) ? `d'${label}` : `de ${label}`;
};

/** Écart signé, « +1 234 » ou « −56 ». */
export function fmtDelta(v, format = fmtInt) {
    if (v === null || v === undefined || Number.isNaN(v)) return "–";
    if (v === 0) return "=";
    return `${v > 0 ? "+" : "−"}${format(Math.abs(v))}`;
}
