// Portage de `liens.php` (carte d'origine) : sélection des liaisons et supports
// visibles dans l'emprise de la carte, avec la même limitation d'affichage.

import { linkOnMobileSite } from "./mobileSites.js";

const OUT_LEFT = 1;
const OUT_RIGHT = 2;
const OUT_BOTTOM = 4;
const OUT_TOP = 8;

function outCode(lon, lat, b) {
    let code = 0;
    if (lon < b.west) code |= OUT_LEFT;
    else if (lon > b.east) code |= OUT_RIGHT;
    if (lat < b.south) code |= OUT_BOTTOM;
    else if (lat > b.north) code |= OUT_TOP;
    return code;
}

// Cohen-Sutherland : le segment traverse-t-il l'emprise ?
export function segmentIntersects(lat1, lon1, lat2, lon2, b) {
    let c1 = outCode(lon1, lat1, b);
    let c2 = outCode(lon2, lat2, b);
    for (let guard = 0; guard < 20; guard++) {
        if (!(c1 | c2)) return true;
        if (c1 & c2) return false;
        const out = c1 || c2;
        let lon;
        let lat;
        if (out & OUT_TOP) {
            lon = lon1 + ((lon2 - lon1) * (b.north - lat1)) / (lat2 - lat1);
            lat = b.north;
        } else if (out & OUT_BOTTOM) {
            lon = lon1 + ((lon2 - lon1) * (b.south - lat1)) / (lat2 - lat1);
            lat = b.south;
        } else if (out & OUT_RIGHT) {
            lat = lat1 + ((lat2 - lat1) * (b.east - lon1)) / (lon2 - lon1);
            lon = b.east;
        } else {
            lat = lat1 + ((lat2 - lat1) * (b.west - lon1)) / (lon2 - lon1);
            lon = b.west;
        }
        if (out === c1) {
            lon1 = lon;
            lat1 = lat;
            c1 = outCode(lon1, lat1, b);
        } else {
            lon2 = lon;
            lat2 = lat;
            c2 = outCode(lon2, lat2, b);
        }
    }
    return false;
}

const statusMatches = (stat, status) => status === null || ((stat & status & 3) !== 0 && (stat & status & 12) !== 0);
const bandMatches = (band, bandCode) => bandCode === null || (band & bandCode) !== 0;

/**
 * params : { ops:Set, bandCode, status, props:Set|null, nats:Set|null, limit, zoom, bounds, mobileOnly }
 * Les filtres valant null ne filtrent rien.
 */
export function queryLinks(snapshot, params) {
    const { ops, bandCode, status, props, nats, limit, zoom, bounds, mobileOnly = false } = params;
    const supportOk = (link, i) => (props === null || props.has(link.props[i])) && (nats === null || nats.has(link.nats[i]));
    const visible = (l) => segmentIntersects(l.coords[0][0], l.coords[0][1], l.coords.at(-1)[0], l.coords.at(-1)[1], bounds);

    // 1. Nombre de liaisons visibles par support : il sert à classer les supports
    //    et à dimensionner leur marqueur.
    const counts = new Map();
    const candidates = [];
    for (const l of snapshot.links) {
        if (!ops.has(l.ope)) continue;
        if (mobileOnly && !linkOnMobileSite(l, snapshot.supports)) continue;
        candidates.push(l);
        if (!visible(l) || !statusMatches(l.stat, status) || !bandMatches(l.band, bandCode)) continue;
        for (let i = l.nos_sup.length - 1; i >= 0; i--) {
            if (supportOk(l, i)) counts.set(l.nos_sup[i], (counts.get(l.nos_sup[i]) || 0) + 1);
        }
    }

    // 2. Limitation : on garde les supports les plus chargés, sans couper un palier
    //    d'égalité au milieu.
    let ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    let limitationAct = false;
    if (limit > 0 && limit < ranked.length) {
        let prev = 0;
        let i = 0;
        for (; i < ranked.length; i++) {
            if (i >= limit && ranked[i][1] < prev) {
                limitationAct = true;
                break;
            }
            prev = ranked[i][1];
        }
        ranked = ranked.slice(0, i);
    }
    const kept = new Map(ranked);

    // 3. Supports dans l'emprise et liaisons qui touchent un support retenu. Les
    //    liaisons plus courtes que ce que le zoom rend lisible sont mises de côté.
    const dMin = zoom === null ? null : (7 * 28284) / Math.pow(2, zoom + 8);
    const state = new Map();
    const supportsOut = {};
    const finalLinks = {};
    const shortLinks = {};
    for (const l of candidates) {
        let added = false;
        for (let i = l.nos_sup.length - 1; i >= 0; i--) {
            const sup = l.nos_sup[i];
            if (!kept.has(sup)) continue;
            if (!state.has(sup)) {
                const s = snapshot.supports[sup];
                const inside = s && outCode(s.lon, s.lat, bounds) === 0;
                state.set(sup, inside);
                if (inside) supportsOut[`s${sup}`] = { coords: [s.lat, s.lon], nb_ant: kept.get(sup), prop: s.tpo };
            }
            if (added || !visible(l) || !statusMatches(l.stat, status) || !bandMatches(l.band, bandCode)) continue;
            const code = l.nos_ant.length > 1 ? l.nos_ant.join("_") : `${l.nos_ant[0]}_`;
            const out = { coords: l.coords, ope: l.ope, syst: l.syst, band: l.band, stat: l.stat, nos_sup: l.nos_sup, nos_ant: l.nos_ant };
            if (dMin === null || l.lenKm >= dMin) finalLinks[code] = out;
            else shortLinks[code] = out;
            added = true;
        }
    }

    const nbFinal = Object.keys(finalLinks).length;
    const nbShort = Object.keys(shortLinks).length;
    if (dMin === null || limit === 0 || nbFinal + nbShort <= 3 * limit) Object.assign(finalLinks, shortLinks);
    else limitationAct = true;

    const insideCounts = ranked.filter(([sup]) => state.get(sup)).map(([, n]) => n);
    return {
        liens: finalLinks,
        supports: supportsOut,
        // 1 et non 0 : il n'y a pas d'archive KML à proposer au téléchargement.
        full: 1,
        limitation_act: limitationAct,
        nb_ant_max: insideCounts[0] ?? 0,
        nb_ant_min: insideCounts.at(-1) ?? 0,
    };
}
