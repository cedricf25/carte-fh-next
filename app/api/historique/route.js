import { NextResponse } from "next/server";
import { intOrNull } from "../../../src/lib/requestParams.js";
import { supportHistory } from "../../../src/lib/supportHistory.js";
import { getHistory } from "../../../src/services/historyStore.js";

// Historique des antennes d'un support, pour la fiche support. API à part pour ne
// pas toucher au contrat JSON de supports.php.
export async function GET(request) {
    const supId = intOrNull(request.nextUrl.searchParams.get("no_sup"));
    const history = supId === null ? null : await getHistory();
    const detail = history && supportHistory(history, supId);
    return NextResponse.json(detail || { no_sup: supId ?? 0, antennes: [] });
}
