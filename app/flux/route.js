import { atomFeed, feedEntry } from "../../src/lib/diffQuery.js";
import { parseDepartments } from "../../src/lib/departments.js";
import { intSet } from "../../src/lib/requestParams.js";
import { getDiff, listDiffMonths } from "../../src/services/historyStore.js";
import { getSnapshot } from "../../src/services/snapshotStore.js";

// Flux Atom des liaisons ajoutées et démontées, une entrée par mois importé.
// Filtres facultatifs : ?dep=70 (ou 2A, 971, 70|25…) et ?op=<ADM_ID> (ou 6|137).
const MONTHS_IN_FEED = 12;

export async function GET(request) {
    const q = request.nextUrl.searchParams;
    const deps = parseDepartments(q.get("dep"));
    const opsRaw = intSet(q.get("op"));
    const ops = opsRaw?.size ? opsRaw : null;
    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || request.nextUrl.origin).replace(/\/$/, "");

    const filterParts = [];
    if (deps) filterParts.push(`dep=${[...deps].join("|")}`);
    if (ops) filterParts.push(`op=${[...ops].join("|")}`);
    const query = filterParts.join("&");

    const entries = [];
    const months = (await listDiffMonths()).slice(-MONTHS_IN_FEED).reverse();
    for (const month of months) {
        const diff = await getDiff(month);
        const entry = diff && feedEntry(diff, { ops, deps }, { baseUrl, filterKey: query.replace(/[&=|]/g, "-") });
        if (entry) entries.push(entry);
    }

    const names = (await getSnapshot())?.refs.exploitants ?? {};
    const scope = [
        deps && `département${deps.size > 1 ? "s" : ""} ${[...deps].join(", ")}`,
        ops && [...ops].map((id) => names[id] ?? id).join(", "),
    ].filter(Boolean);
    const xml = atomFeed({
        id: `${baseUrl}/flux${query ? `?${query}` : ""}`,
        title: `Faisceaux hertziens : nouveautés ANFR${scope.length ? ` (${scope.join(" ; ")})` : ""}`,
        selfUrl: `${baseUrl}/flux${query ? `?${query}` : ""}`,
        siteUrl: `${baseUrl}/`,
        updated: entries[0]?.updated ?? new Date(0).toISOString(),
        entries,
    });
    return new Response(xml, {
        headers: { "Content-Type": "application/atom+xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
    });
}
