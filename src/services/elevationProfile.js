import { distanceKm } from "../lib/geo.js";

// Profil altimétrique par le service d'altimétrie de la Géoplateforme IGN
// (remplace l'ancien wxs.ign.fr, fermé, qui demandait une clé).
const IGN_URL = "https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevationLine.json";
// En dessous, l'IGN renvoie une valeur « sans donnée » (mer, hors territoire).
const NO_DATA_BELOW = -50;
// Le RGE ALTI ne couvre ni la Nouvelle-Calédonie, ni la Polynésie, ni Wallis-et-Futuna :
// ces points passent par le MNT mondial Copernicus (90 m) d'Open-Meteo, qui donne 0 en mer.
const FALLBACK_URL = "https://api.open-meteo.com/v1/elevation";
const FALLBACK_BATCH = 100;

// Le profil libre se recalcule à chaque réglage de hauteur ou de fréquence : le
// relief, lui, ne change pas, inutile de redemander l'IGN.
const MAX_CACHED = 50;
const TTL_MS = 60 * 60 * 1000;
const cache = (globalThis.__carteFhElevations ??= new Map());

async function fetchLine(p1, p2) {
    const dist = distanceKm(p1.lat, p1.lon, p2.lat, p2.lon) * 1000;
    const sampling = Math.max(2, Math.min(720, Math.floor(dist / 50)));
    const url = `${IGN_URL}?resource=ign_rge_alti_wld&profile_mode=simple&sampling=${sampling}&lon=${p1.lon}|${p2.lon}&lat=${p1.lat}|${p2.lat}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const body = await res.json();
    if (!Array.isArray(body.elevations)) return null;
    const line = body.elevations.map((e) => [e.lon, e.lat, e.z < NO_DATA_BELOW ? null : e.z]);
    const missing = line.filter((p) => p[2] === null);
    if (missing.length) await fillFromFallback(missing).catch(() => {});
    // Sans réponse du secours, un point sans donnée est pris au niveau de la mer.
    for (const p of missing) p[2] ??= 0;
    return line;
}

/** Complète en place l'altitude des points [lon, lat, null] par le MNT mondial. */
async function fillFromFallback(points) {
    const batches = [];
    for (let i = 0; i < points.length; i += FALLBACK_BATCH) batches.push(points.slice(i, i + FALLBACK_BATCH));
    await Promise.all(
        batches.map(async (batch) => {
            const lat = batch.map((p) => p[1].toFixed(6)).join(",");
            const lon = batch.map((p) => p[0].toFixed(6)).join(",");
            const res = await fetch(`${FALLBACK_URL}?latitude=${lat}&longitude=${lon}`, { signal: AbortSignal.timeout(15000) });
            if (!res.ok) return;
            const { elevation } = await res.json();
            if (!Array.isArray(elevation) || elevation.length !== batch.length) return;
            batch.forEach((p, i) => {
                if (Number.isFinite(elevation[i])) p[2] = Math.max(0, elevation[i]);
            });
        }),
    );
}

/** Points [lon, lat, altitude] de p1 à p2, ou null si l'IGN ne répond pas. */
export async function elevationLine(p1, p2) {
    const key = `${p1.lon},${p1.lat}|${p2.lon},${p2.lat}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.line;
    const line = await fetchLine(p1, p2).catch(() => null);
    if (!line) return null;
    cache.delete(key);
    cache.set(key, { at: Date.now(), line });
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
    return line;
}
