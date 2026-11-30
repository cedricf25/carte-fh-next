import { operatorsByZone } from "../lib/zones.js";
import { getSnapshot, listMonths } from "./snapshotStore.js";

// Les libellés à placer en tête de liste, comme dans l'interface d'origine.
const PINNED_PROPS = [0, 12];
const PINNED_NATURES = [0, 999999999, 51];

function orderedEntries(refs, usedIds, pinned, fallback = {}) {
    const label = (id) => refs[id] ?? fallback[id] ?? String(id);
    const ids = [...usedIds];
    const head = pinned.filter((id) => ids.includes(id));
    const rest = ids.filter((id) => !pinned.includes(id)).sort((a, b) => label(a).localeCompare(label(b), "fr"));
    return [...head, ...rest].map((id) => [id, label(id)]);
}

const zoneCache = new WeakMap();

/** Ce dont la page a besoin pour générer l'interface, ou null sans données. */
export async function getPageData() {
    const months = await listMonths();
    const snapshot = await getSnapshot();
    if (!snapshot) return null;

    const usedProps = new Set([0, 12]);
    const usedNatures = new Set([0]);
    for (const s of Object.values(snapshot.supports)) {
        usedProps.add(s.tpo);
        usedNatures.add(s.nat);
    }
    if (!zoneCache.has(snapshot)) zoneCache.set(snapshot, operatorsByZone(snapshot));

    return {
        months,
        date: new Date(snapshot.date).toLocaleDateString("fr-FR", { timeZone: "UTC" }),
        props: orderedEntries(snapshot.refs.proprietaires, usedProps, PINNED_PROPS, { 0: "Inconnu" }),
        natures: orderedEntries(snapshot.refs.natures, usedNatures, PINNED_NATURES),
        exploitants: snapshot.refs.exploitants,
        zoneOps: zoneCache.get(snapshot),
    };
}
