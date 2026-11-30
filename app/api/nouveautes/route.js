import { NextResponse } from "next/server";
import { overlayResponse } from "../../../src/lib/diffQuery.js";
import { boundsParam, intOrNull, intSet, monthParam } from "../../../src/lib/requestParams.js";
import { getDiff } from "../../../src/services/historyStore.js";
import { listMonths } from "../../../src/services/snapshotStore.js";

// Nouveautés du mois affiché, pour la surimpression de la carte. Reçoit les mêmes
// paramètres que /api/liens (le client réutilise linksParams) ; seuls les
// exploitants, les bandes et l'emprise servent ici.
export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const month = monthParam(q.get("date")) || (await listMonths()).at(-1);
    const diff = await getDiff(month);
    if (!diff) return NextResponse.json({ month: month ?? null, prev: null, totals: null, limited: false, liens: [] });
    const filters = { ops: intSet(q.get("op_liste")), bandCode: intOrNull(q.get("bande_code")) };
    return NextResponse.json(overlayResponse(diff, filters, boundsParam(q)));
}
