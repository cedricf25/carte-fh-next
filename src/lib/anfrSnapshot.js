import { pairAntennas } from "./fhPairing.js";

/**
 * Assemble l'instantané servi par la carte à partir des tables ANFR déjà filtrées
 * sur les émetteurs FH.
 *
 * - emitters : Map EMR_ID → { sta, aer, syst, service, bands }
 * - antennas : Map `${sta}:${aer}` → { az, h, dim, tae, sup }
 * - stations : Map STA_NM_ANFR → ADM_ID
 * - supports : Map SUP_ID → { lat, lon, nat, tpo, h, adr, cp, insee, mob? }, où `mob`
 *   (absent des instantanés antérieurs) liste les sites mobiles : [[ADM_ID, masque], …]
 *
 * Une antenne porte souvent plusieurs émetteurs (polarisations, canaux) : elle se
 * reconnaît au couple (station, AER_ID), AER_ID n'étant unique qu'au sein d'une
 * station, et prend pour identifiant le plus petit EMR_ID de ses émetteurs, lui
 * unique et stable d'un import à l'autre. Ses bandes sont l'union de celles de ses
 * émetteurs, et elle est active dès que l'un d'eux a une date de mise en service passée.
 */
export function buildSnapshot({ month, date, emitters, antennas, stations, supports, refs, communes, now = Date.now() }) {
    const grouped = new Map();
    for (const [emrId, e] of emitters) {
        const key = `${e.sta}:${e.aer}`;
        const ant = antennas.get(key);
        const adm = stations.get(e.sta);
        const sup = ant ? supports.get(ant.sup) : undefined;
        if (!ant || adm === undefined || !sup) continue;
        let g = grouped.get(key);
        if (!g) {
            g = {
                id: emrId,
                sup: ant.sup,
                adm,
                syst: e.syst,
                lat: sup.lat,
                lon: sup.lon,
                az: ant.az,
                h: ant.h,
                dim: ant.dim,
                tae: ant.tae,
                tpo: sup.tpo,
                nat: sup.nat,
                bands: 0,
                active: false,
            };
            grouped.set(key, g);
        }
        if (emrId < g.id) g.id = emrId;
        g.bands |= e.bands;
        g.active = g.active || (e.service !== null && e.service <= now);
    }
    const list = [...grouped.values()];
    for (const a of list) if (a.bands === 0) a.bands = 1;

    const links = pairAntennas(list).map((l) => ({
        ...l,
        coords: l.coords.map(([lat, lon]) => [round(lat), round(lon)]),
        lenKm: Math.round(l.lenKm * 100) / 100,
    }));

    const usedSupports = {};
    const usedCommunes = {};
    for (const a of list) {
        if (usedSupports[a.sup]) continue;
        const s = supports.get(a.sup);
        usedSupports[a.sup] = s;
        if (s.insee && communes?.[s.insee]) usedCommunes[s.insee] = communes[s.insee];
    }

    return {
        version: 1,
        month,
        date,
        refs,
        communes: usedCommunes,
        supports: usedSupports,
        antennas: list.map(({ lat, lon, tpo, nat, ...a }) => a),
        links,
    };
}

const round = (v) => Math.round(v * 1e6) / 1e6;
