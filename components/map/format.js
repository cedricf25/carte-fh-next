// Nombres à la française pour l'interface de la carte.

export const formatNumber = (n, decimals = 0) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: decimals });

/** « 850 m », « 12,4 km ». */
export const formatDistance = (m, decimals = 1) => (m < 1000 ? `${Math.round(m)} m` : `${formatNumber(m / 1000, decimals)} km`);

/** « 450 MHz », « 18,7 GHz ». */
export const formatFrequency = (ghz) => (ghz < 1 ? `${Math.round(ghz * 1000)} MHz` : `${formatNumber(ghz, 2)} GHz`);
