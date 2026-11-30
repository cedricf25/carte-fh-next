import { NextResponse } from "next/server";
import { DEFAULT_K, analyzeProfile, linkFrequencyGhz } from "../../../src/lib/fresnel.js";
import { distanceKm } from "../../../src/lib/geo.js";
import { boundedFloat, floatOrNull, monthParam } from "../../../src/lib/requestParams.js";
import { elevationLine } from "../../../src/services/elevationProfile.js";
import { getSnapshot } from "../../../src/services/snapshotStore.js";

/** Extrémités d'une liaison reconstituée : position et hauteurs tirées des antennes. */
async function linkEnds(q) {
    const snapshot = await getSnapshot(monthParam(q.get("date")));
    if (!snapshot) return null;
    const supIds = q.get("nos_sup").split(",").map(Number).slice(0, 2);
    const ants = q.get("nos_ant").split(",").map(Number).slice(0, 2).map((id) => snapshot.antennasById.get(id));
    const ends = supIds.map((id, i) => {
        const s = snapshot.supports[id];
        // Sans hauteur d'antenne déclarée, l'antenne est supposée en haut du support.
        const hAnt = ants[i]?.h > 0 ? ants[i].h : s?.h;
        return s ? { lat: s.lat, lon: s.lon, hSup: s.h, hAnt: hAnt ?? 0 } : null;
    });
    if (ends.length < 2 || ends.includes(null)) return null;
    // Même bande que la liaison reconstituée (src/lib/fhPairing.js).
    const [b1, b2] = ants.map((a) => a?.bands ?? 0);
    return { ends, freqGhz: linkFrequencyGhz(b1 & b2 || b1 | b2) };
}

/** Segment libre de l'outil de mesure : hauteurs d'antenne (m) et fréquence (GHz) facultatives. */
function freeEnds(q) {
    const lons = (q.get("lon") || "").split("|").map(floatOrNull);
    const lats = (q.get("lat") || "").split("|").map(floatOrNull);
    if (lons.length !== 2 || lats.length !== 2 || [...lons, ...lats].includes(null)) return null;
    // h1 est à l'extrémité ouest.
    const order = lons[0] <= lons[1] ? [0, 1] : [1, 0];
    const heights = [boundedFloat(q.get("h1"), 0, 2000) ?? 0, boundedFloat(q.get("h2"), 0, 2000) ?? 0];
    const ends = order.map((i, k) => ({ lat: lats[i], lon: lons[i], hSup: heights[k], hAnt: heights[k] }));
    return { ends, freqGhz: boundedFloat(q.get("freq"), 0.01, 300) };
}

export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const k = boundedFloat(q.get("k"), 0.25, 100) ?? DEFAULT_K;
    const bond = q.get("nos_sup") && q.get("nos_ant") ? await linkEnds(q) : freeEnds(q);
    if (!bond) return NextResponse.json({});
    const { ends, freqGhz } = bond;
    // Le profil se lit d'ouest en est, comme dans l'original.
    if (ends[0].lon > ends[1].lon) ends.reverse();
    const coords = await elevationLine(ends[0], ends[1]);
    if (!coords) return NextResponse.json({});

    const [lon0, lat0] = coords[0];
    const analysis = analyzeProfile({
        points: coords.map(([lon, lat, z]) => [distanceKm(lat0, lon0, lat, lon) * 1000, z]),
        alt1: coords[0][2] + ends[0].hAnt,
        alt2: coords.at(-1)[2] + ends[1].hAnt,
        freqGhz,
        k,
    });
    return NextResponse.json({
        elevation: {
            type: "Feature",
            h_ant_1: ends[0].hAnt,
            h_ant_2: ends[1].hAnt,
            h_sup_1: ends[0].hSup,
            h_sup_2: ends[1].hSup,
            freq_ghz: freqGhz,
            analysis,
            geometry: { type: "LineString", coordinates: coords },
        },
    });
}
