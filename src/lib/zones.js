// Emprises des zones du sélecteur (liste_ope_zones de l'original). Le serveur s'en sert
// pour dire au client quels exploitants ont des antennes dans chaque zone, le client
// pour basculer de zone quand la carte n'en montre plus qu'une.
export const ZONE_BOUNDS = {
    fr_metro: [[41, -5.7], [51.5, 10]],
    fr_971: [[15.78, -61.9], [16.54, -60.9]],
    fr_972: [[14.35, -61.3], [14.9, -60.7]],
    fr_973: [[2, -54.7], [5.9, -51.4]],
    fr_974: [[-21.43, 55.15], [-20.83, 55.9]],
    fr_975: [[46.72, -56.5], [47.17, -56.08]],
    fr_976: [[-13.1, 44.9], [-12.55, 45.33]],
    fr_9778: [[17.87, -63.17], [18.13, -62.78]],
    fr_986: [[-14.4, -178.25], [-13.17, -176.09]],
    fr_987: [[-28, -155], [-7, -134]],
    fr_988: [[-23, 163.3], [-19.4, 168.1]],
};

const inBounds = ([[s, w], [n, e]], lat, lon) => lat >= s && lat <= n && lon >= w && lon <= e;

const overlaps = ([[s, w], [n, e]], b) => !(w > b.east || e < b.west || s > b.north || n < b.south);

/** La zone visible si la vue { south, west, north, east } n'en recouvre qu'une, sinon null. */
export function zoneAt(view) {
    const hits = Object.keys(ZONE_BOUNDS).filter((z) => overlaps(ZONE_BOUNDS[z], view));
    return hits.length === 1 ? hits[0] : null;
}

/** { zone: [ADM_ID, …] } : exploitants ayant au moins une antenne FH dans la zone. */
export function operatorsByZone(snapshot) {
    const out = {};
    for (const [zone, bounds] of Object.entries(ZONE_BOUNDS)) {
        const ops = new Set();
        for (const a of snapshot.antennas) {
            if (ops.has(a.adm)) continue;
            const s = snapshot.supports[a.sup];
            if (s && inBounds(bounds, s.lat, s.lon)) ops.add(a.adm);
        }
        out[zone] = [...ops].sort((x, y) => x - y);
    }
    return out;
}
