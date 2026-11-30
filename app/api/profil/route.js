import { NextResponse } from "next/server";
import { distanceKm } from "../../../src/lib/geo.js";
import { floatOrNull, monthParam } from "../../../src/lib/requestParams.js";
import { getSnapshot } from "../../../src/services/snapshotStore.js";

// Profil altimétrique d'un bond, par le service d'altimétrie de la Géoplateforme
// IGN (remplace l'ancien wxs.ign.fr, fermé, qui demandait une clé).
const IGN_URL = "https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevationLine.json";
// En dessous, l'IGN renvoie une valeur « sans donnée » (mer, hors territoire).
const NO_DATA_BELOW = -50;

async function elevationLine(p1, p2) {
    const dist = distanceKm(p1.lat, p1.lon, p2.lat, p2.lon) * 1000;
    const sampling = Math.max(2, Math.min(720, Math.floor(dist / 50)));
    const url = `${IGN_URL}?resource=ign_rge_alti_wld&profile_mode=simple&sampling=${sampling}&lon=${p1.lon}|${p2.lon}&lat=${p1.lat}|${p2.lat}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const body = await res.json();
    if (!Array.isArray(body.elevations)) return null;
    return body.elevations.map((e) => [e.lon, e.lat, e.z < NO_DATA_BELOW ? 0 : e.z]);
}

const feature = (heights, coordinates) => ({
    type: "Feature",
    ...heights,
    geometry: { type: "LineString", coordinates },
});

export async function GET(request) {
    const q = request.nextUrl.searchParams;

    // Profil d'une liaison : extrémités et hauteurs tirées des antennes.
    if (q.get("nos_sup") && q.get("nos_ant")) {
        const snapshot = await getSnapshot(monthParam(q.get("date")));
        const supIds = q.get("nos_sup").split(",").map(Number);
        const antIds = q.get("nos_ant").split(",").map(Number);
        const ends = supIds.slice(0, 2).map((id, i) => {
            const s = snapshot?.supports[id];
            const a = snapshot?.antennasById.get(antIds[i]);
            return s ? { lat: s.lat, lon: s.lon, hSup: s.h, hAnt: a?.h ?? 0 } : null;
        });
        if (ends.length < 2 || ends.includes(null)) return NextResponse.json({});
        // Le profil se lit d'ouest en est, comme dans l'original.
        if (ends[0].lon > ends[1].lon) ends.reverse();
        const coords = await elevationLine(ends[0], ends[1]).catch(() => null);
        if (!coords) return NextResponse.json({});
        return NextResponse.json({
            elevation: feature(
                { h_ant_1: ends[0].hAnt, h_ant_2: ends[1].hAnt, h_sup_1: ends[0].hSup, h_sup_2: ends[1].hSup },
                coords,
            ),
        });
    }

    // Profil libre, depuis l'outil de mesure.
    const lons = (q.get("lon") || "").split("|").map(floatOrNull);
    const lats = (q.get("lat") || "").split("|").map(floatOrNull);
    if (lons.length !== 2 || lats.length !== 2 || [...lons, ...lats].includes(null)) return NextResponse.json({});
    const pts = [
        { lat: lats[0], lon: lons[0] },
        { lat: lats[1], lon: lons[1] },
    ];
    if (pts[0].lon > pts[1].lon) pts.reverse();
    const coords = await elevationLine(pts[0], pts[1]).catch(() => null);
    if (!coords) return NextResponse.json({});
    // L'original doublait le premier et le dernier point : le client les retire.
    return NextResponse.json({
        elevation: feature({ h_ant_1: 0, h_ant_2: 0, h_sup_1: 0, h_sup_2: 0 }, [coords[0], ...coords, coords.at(-1)]),
    });
}
