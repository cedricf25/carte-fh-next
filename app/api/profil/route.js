import { NextResponse } from "next/server";
import { DEFAULT_K, analyzeProfile, linkFrequencyGhz } from "../../../src/lib/fresnel.js";
import { distanceKm } from "../../../src/lib/geo.js";
import { floatOrNull, monthParam } from "../../../src/lib/requestParams.js";
import { elevationLine } from "../../../src/services/elevationProfile.js";
import { getSnapshot } from "../../../src/services/snapshotStore.js";

const feature = (props, coordinates) => ({
    type: "Feature",
    ...props,
    geometry: { type: "LineString", coordinates },
});

// Paramètre numérique optionnel, ignoré hors de [min, max].
function bounded(value, min, max) {
    const n = floatOrNull(value);
    return n !== null && n >= min && n <= max ? n : null;
}

function analyze(coords, h1, h2, freqGhz, k) {
    const [lon0, lat0] = coords[0];
    const points = coords.map(([lon, lat, z]) => [distanceKm(lat0, lon0, lat, lon) * 1000, z]);
    return analyzeProfile({ points, alt1: coords[0][2] + h1, alt2: coords.at(-1)[2] + h2, freqGhz, k });
}

export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const k = bounded(q.get("k"), 0.25, 100) ?? DEFAULT_K;

    // Profil d'une liaison : extrémités et hauteurs tirées des antennes.
    if (q.get("nos_sup") && q.get("nos_ant")) {
        const snapshot = await getSnapshot(monthParam(q.get("date")));
        const supIds = q.get("nos_sup").split(",").map(Number);
        const antIds = q.get("nos_ant").split(",").map(Number);
        const ants = antIds.slice(0, 2).map((id) => snapshot?.antennasById.get(id));
        const ends = supIds.slice(0, 2).map((id, i) => {
            const s = snapshot?.supports[id];
            // Sans hauteur d'antenne déclarée, l'antenne est supposée en haut du support.
            const hAnt = ants[i]?.h > 0 ? ants[i].h : s?.h;
            return s ? { lat: s.lat, lon: s.lon, hSup: s.h, hAnt: hAnt ?? 0 } : null;
        });
        if (ends.length < 2 || ends.includes(null)) return NextResponse.json({});
        // Même bande que la liaison reconstituée (src/lib/fhPairing.js).
        const [b1, b2] = ants.map((a) => a?.bands ?? 0);
        const freqGhz = linkFrequencyGhz(b1 & b2 || b1 | b2);
        // Le profil se lit d'ouest en est, comme dans l'original.
        if (ends[0].lon > ends[1].lon) ends.reverse();
        const coords = await elevationLine(ends[0], ends[1]);
        if (!coords) return NextResponse.json({});
        return NextResponse.json({
            elevation: feature(
                {
                    h_ant_1: ends[0].hAnt,
                    h_ant_2: ends[1].hAnt,
                    h_sup_1: ends[0].hSup,
                    h_sup_2: ends[1].hSup,
                    freq_ghz: freqGhz,
                    analysis: analyze(coords, ends[0].hAnt, ends[1].hAnt, freqGhz, k),
                },
                coords,
            ),
        });
    }

    // Profil libre, depuis l'outil de mesure : hauteurs d'antenne (m, h1 à
    // l'extrémité ouest) et fréquence (GHz) facultatives.
    const lons = (q.get("lon") || "").split("|").map(floatOrNull);
    const lats = (q.get("lat") || "").split("|").map(floatOrNull);
    if (lons.length !== 2 || lats.length !== 2 || [...lons, ...lats].includes(null)) return NextResponse.json({});
    const pts = [
        { lat: lats[0], lon: lons[0] },
        { lat: lats[1], lon: lons[1] },
    ];
    if (pts[0].lon > pts[1].lon) pts.reverse();
    const h1 = bounded(q.get("h1"), 0, 2000) ?? 0;
    const h2 = bounded(q.get("h2"), 0, 2000) ?? 0;
    const freqGhz = bounded(q.get("freq"), 0.01, 300);
    const coords = await elevationLine(pts[0], pts[1]);
    if (!coords) return NextResponse.json({});
    // L'original doublait le premier et le dernier point : le client les retire.
    return NextResponse.json({
        elevation: feature(
            {
                h_ant_1: h1,
                h_ant_2: h2,
                h_sup_1: h1,
                h_sup_2: h2,
                freq_ghz: freqGhz,
                analysis: analyze(coords, h1, h2, freqGhz, k),
            },
            [coords[0], ...coords, coords.at(-1)],
        ),
    });
}
