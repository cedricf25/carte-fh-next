import { NextResponse } from "next/server";
import { NETWORK, buildSupportIndex, connectedNetwork, mainOperator } from "../../../src/lib/networkGraph.js";
import { intOrNull, intSet, monthParam } from "../../../src/lib/requestParams.js";
import { getSnapshot } from "../../../src/services/snapshotStore.js";

const indexes = new WeakMap();

// Réseau connexe d'un exploitant à partir d'un support : voir src/lib/networkGraph.js.
export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const supId = intOrNull(q.get("no_sup"));
    const snapshot = await getSnapshot(monthParam(q.get("date")));
    if (supId === null || !snapshot) return NextResponse.json({ error: "Paramètre no_sup manquant ou données absentes" }, { status: 400 });
    if (!indexes.has(snapshot)) indexes.set(snapshot, buildSupportIndex(snapshot.links));
    const bySupport = indexes.get(snapshot);

    // Sans exploitant précisé, celui qui a le plus de bonds sur le support.
    let ops = intSet(q.get("op"));
    if (!ops || ops.size === 0) {
        const ope = mainOperator(bySupport, supId);
        ops = new Set(ope === null ? [] : [ope]);
    }
    const maxLinks = Math.max(1, Math.min(intOrNull(q.get("max")) ?? NETWORK.maxLinks, NETWORK.maxLinks));
    const net = connectedNetwork(bySupport, supId, ops, { maxLinks });
    return NextResponse.json({
        no_sup: supId,
        date: snapshot.month,
        ops: [...ops],
        nb_supports: net.supports.size,
        nb_liens: net.links.length,
        km: Math.round(net.km * 10) / 10,
        tronque: net.truncated,
        limite: maxLinks,
        liens: net.links.map((l) => ({ coords: l.coords, ope: l.ope, band: l.band, nos_sup: l.nos_sup, nos_ant: l.nos_ant })),
    });
}
