import { NextResponse } from "next/server";
import { buildOrphanIndex, findOrphanCandidates } from "../../../src/lib/orphanCandidates.js";
import { intOrNull, monthParam } from "../../../src/lib/requestParams.js";
import { getSnapshot } from "../../../src/services/snapshotStore.js";

const indexes = new WeakMap();

const antennaOut = (a, refs) => ({
    id: a.id,
    no_sup: a.sup,
    coords: [a.lat, a.lon],
    az: a.az,
    ope: a.adm,
    exploitant: refs.exploitants[a.adm] ?? String(a.adm),
    syst: a.syst,
    band: a.bands,
    appariee: a.paired,
});

// Vis-à-vis probables d'une antenne sans vis-à-vis : voir src/lib/orphanCandidates.js.
export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const id = intOrNull(q.get("id"));
    const snapshot = await getSnapshot(monthParam(q.get("date")));
    if (id === null || !snapshot) return NextResponse.json({ error: "Paramètre id manquant ou données absentes" }, { status: 400 });
    if (!indexes.has(snapshot)) indexes.set(snapshot, buildOrphanIndex(snapshot));
    const res = findOrphanCandidates(indexes.get(snapshot), id);
    if (!res) return NextResponse.json({ error: "Antenne introuvable", id, date: snapshot.month }, { status: 404 });
    return NextResponse.json({
        date: snapshot.month,
        antenne: antennaOut(res.antenna, snapshot.refs),
        candidats: res.candidates.map((c) => ({
            ...antennaOut(c.antenna, snapshot.refs),
            score: c.score,
            dist_km: Math.round(c.dist * 100) / 100,
            ecart_az: [Math.round(c.errA * 10) / 10, Math.round(c.errB * 10) / 10],
            details: c.details,
        })),
    });
}
