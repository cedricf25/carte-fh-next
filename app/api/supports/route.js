import { NextResponse } from "next/server";
import { intOrNull, intSet, monthParam } from "../../../src/lib/requestParams.js";
import { supportDetail } from "../../../src/lib/supportDetail.js";
import { getSnapshot, listMonths } from "../../../src/services/snapshotStore.js";

const NOT_FOUND = { no_sup: 0, coords: "", antennes: [], date_found: "" };

export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const supId = intOrNull(q.get("no_sup"));
    if (supId === null) return NextResponse.json(NOT_FOUND);
    const options = {
        ops: intSet(q.get("op_liste")),
        bandCode: intOrNull(q.get("bande_code")),
        status: intOrNull(q.get("status")),
        withAntennas: q.get("liste_ant") === "1",
    };

    // Comme l'original : le mois demandé d'abord, puis les autres du plus proche
    // au plus lointain, pour proposer de changer de date.
    const months = await listMonths();
    const wanted = monthParam(q.get("date")) || months.at(-1);
    const order = [...months].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || b - a);
    for (const month of order) {
        const detail = supportDetail(await getSnapshot(month), supId, options);
        if (detail) return NextResponse.json(detail);
    }
    return NextResponse.json(NOT_FOUND);
}
