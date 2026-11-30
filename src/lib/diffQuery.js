import { linkTooltip, linkText, monthText } from "./changeText.js";
import { departmentOf } from "./departments.js";
import { countKinds } from "./snapshotDiff.js";
import { segmentIntersects } from "./linksQuery.js";

// Sélection dans un diff mensuel : surimpression de la carte et flux Atom.

/**
 * filters : { ops:Set|null, bandCode:int|null, deps:Set|null, kinds:Set|null } ;
 * null ne filtre rien. Une liaison est retenue si l'une de ses extrémités est dans
 * l'un des départements demandés.
 */
export function filterDiffLinks(diff, { ops = null, bandCode = null, deps = null, kinds = null } = {}) {
    return diff.links.filter(
        (l) =>
            (ops === null || ops.has(l.ope)) &&
            (bandCode === null || (l.band & bandCode) !== 0) &&
            (kinds === null || kinds.has(l.kind)) &&
            (deps === null || l.insee.some((c) => deps.has(departmentOf(c)))),
    );
}

const MAX_OVERLAY = 3000;

/** Réponse de /api/nouveautes : totaux du mois (filtres compris) et liaisons visibles. */
export function overlayResponse(diff, filters, bounds) {
    const selected = filterDiffLinks(diff, filters);
    const visible = bounds
        ? selected.filter((l) => segmentIntersects(l.coords[0][0], l.coords[0][1], l.coords.at(-1)[0], l.coords.at(-1)[1], bounds))
        : selected;
    return {
        month: diff.month,
        prev: diff.prev,
        totals: countKinds(selected),
        limited: visible.length > MAX_OVERLAY,
        liens: visible.slice(0, MAX_OVERLAY).map((l) => ({
            kind: l.kind,
            key: l.key,
            ope: l.ope,
            stat: l.stat,
            coords: l.coords,
            nos_sup: l.nos_sup,
            texte: linkTooltip(l, diff),
        })),
    };
}

// Zoom Leaflet qui montre à peu près une emprise de `spanDeg` degrés.
export function zoomForSpan(spanDeg) {
    if (!(spanDeg > 0)) return 13;
    return Math.max(5, Math.min(13, Math.floor(Math.log2(360 / spanDeg))));
}

/** Adresse de la carte au format de src/lib/shareParams.js (plus `nouveautes=1`). */
export function mapUrl(baseUrl, { date, view, noSup, ops }) {
    const p = [];
    if (view) p.push(`vue=${view[0].toFixed(5)},${view[1].toFixed(5)},${view[2]}`);
    if (date) p.push(`date=${date}`);
    if (ops?.size) p.push(`op_init=${[...ops].join("|")}`);
    if (noSup) p.push(`no_sup_init=${noSup}`);
    p.push("nouveautes=1");
    return `${baseUrl}/?${p.join("&")}`;
}

function viewOf(links) {
    let [s, w, n, e] = [90, 180, -90, -180];
    for (const l of links) {
        for (const [lat, lon] of l.coords) {
            s = Math.min(s, lat);
            n = Math.max(n, lat);
            w = Math.min(w, lon);
            e = Math.max(e, lon);
        }
    }
    return [(s + n) / 2, (w + e) / 2, zoomForSpan(Math.max(n - s, e - w))];
}

const escapeXml = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);

const MAX_ITEMS = 200;

/**
 * Entrée Atom d'un mois pour un filtre (liaisons ajoutées et démontées), ou null
 * si rien ne correspond. filterKey distingue les entrées d'un même mois.
 */
export function feedEntry(diff, filters, { baseUrl, filterKey }) {
    const links = filterDiffLinks(diff, { ...filters, kinds: new Set(["added", "removed"]) });
    if (links.length === 0) return null;
    const added = links.filter((l) => l.kind === "added");
    const removed = links.filter((l) => l.kind === "removed");
    const item = (l) => {
        const [lat, lon] = l.coords[0];
        // Une liaison démontée n'existe plus qu'au mois précédent.
        const date = l.kind === "removed" ? diff.prev : diff.month;
        const href = mapUrl(baseUrl, { date, view: [lat, lon, 13], noSup: l.nos_sup[0] });
        return `<li><a href="${escapeXml(href)}">${escapeXml(linkText(l, diff))}</a></li>`;
    };
    const section = (title, list) => {
        if (list.length === 0) return "";
        const more = list.length > MAX_ITEMS ? `<p>… et ${list.length - MAX_ITEMS} autres.</p>` : "";
        return `<h3>${title} (${list.length})</h3><ul>${list.slice(0, MAX_ITEMS).map(item).join("")}</ul>${more}`;
    };
    const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
    const intro = `<p>Export ANFR du ${diff.date}, comparé au mois importé précédent (${monthText(diff.prev)}).</p>`;
    return {
        id: `${baseUrl}/flux#${diff.month}${filterKey ? `-${filterKey}` : ""}`,
        title: `${monthText(diff.month)} : ${plural(added.length, "liaison ajoutée", "liaisons ajoutées")}, ${plural(removed.length, "démontée", "démontées")}`,
        updated: `${diff.date}T00:00:00Z`,
        link: mapUrl(baseUrl, { date: diff.month, view: viewOf(links), ops: filters.ops }),
        html: intro + section("Liaisons ajoutées", added) + section("Liaisons démontées", removed),
    };
}

/** Document Atom complet. */
export function atomFeed({ id, title, selfUrl, siteUrl, updated, entries }) {
    const body = entries
        .map(
            (e) => `  <entry>
    <id>${escapeXml(e.id)}</id>
    <title>${escapeXml(e.title)}</title>
    <updated>${escapeXml(e.updated)}</updated>
    <link rel="alternate" type="text/html" href="${escapeXml(e.link)}"/>
    <content type="html">${escapeXml(e.html)}</content>
  </entry>`,
        )
        .join("\n");
    return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="fr">
  <id>${escapeXml(id)}</id>
  <title>${escapeXml(title)}</title>
  <updated>${escapeXml(updated)}</updated>
  <link rel="self" type="application/atom+xml" href="${escapeXml(selfUrl)}"/>
  <link rel="alternate" type="text/html" href="${escapeXml(siteUrl)}"/>
  <author><name>carte-fh.fr</name></author>
${body}
</feed>
`;
}
