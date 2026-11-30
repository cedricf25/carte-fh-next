import { NextResponse } from "next/server";
import { linksToGeoJson } from "../../../src/lib/linksGeoJson.js";
import { queryLinks } from "../../../src/lib/linksQuery.js";
import { floatOrNull, intOrNull, intSet, monthParam } from "../../../src/lib/requestParams.js";
import { getSnapshot } from "../../../src/services/snapshotStore.js";

const EMPTY = { liens: {}, supports: {}, full: -1, limitation_act: false, nb_ant_max: 0, nb_ant_min: 0 };

export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const req = (q.get("req") || "").slice(0, 16);
    const bounds = {
        west: floatOrNull(q.get("west")),
        east: floatOrNull(q.get("east")),
        north: floatOrNull(q.get("north")),
        south: floatOrNull(q.get("south")),
    };
    const ops = intSet(q.get("op_liste"));
    const snapshot = await getSnapshot(monthParam(q.get("date")));
    if (!snapshot || !ops || Object.values(bounds).some((v) => v === null)) {
        return NextResponse.json({ ...EMPTY, ind_req: req });
    }
    const t0 = performance.now();
    const result = queryLinks(snapshot, {
        ops,
        bandCode: intOrNull(q.get("bande_code")),
        status: intOrNull(q.get("status")),
        props: intSet(q.get("prop_liste")),
        nats: intSet(q.get("nat_liste")),
        limit: intOrNull(q.get("limit")) ?? 0,
        zoom: intOrNull(q.get("zoom")),
        bounds,
        mobileOnly: q.get("site_mobile") === "1",
    });
    // Export des liaisons affichées, mêmes filtres et même limitation que la carte.
    if (q.get("format") === "geojson") {
        return new NextResponse(JSON.stringify(linksToGeoJson(result.liens, snapshot)), {
            headers: {
                "Content-Type": "application/geo+json; charset=utf-8",
                "Content-Disposition": `attachment; filename="carte-fh-${snapshot.month}.geojson"`,
            },
        });
    }
    return NextResponse.json({ ...result, ind_req: req, ex_time: Math.round(performance.now() - t0) });
}
