import assert from "node:assert/strict";
import { test } from "node:test";
import { STAT } from "../fhPairing.js";
import { diffSnapshots, linkKey } from "../snapshotDiff.js";
import { antennasBySupport, applyDiff, initHistory } from "../antennaHistory.js";
import { antennaStates } from "../snapshotDiff.js";
import { supportHistory } from "../supportHistory.js";
import { departmentOf, parseDepartments } from "../departments.js";
import { feedEntry, filterDiffLinks, overlayResponse, zoomForSpan } from "../diffQuery.js";
import { changeText } from "../changeText.js";

const BAND_18 = 1 << 10;
const BAND_23 = 1 << 11;
const OK = STAT.RESOLVED | STAT.ACTIVE;
const ALONE = STAT.UNRESOLVED | STAT.ACTIVE;

const ant = (id, sup, extra = {}) => ({ id, sup, adm: 6, syst: 0, az: 90, h: 20, dim: 0.6, tae: 1, bands: BAND_18, active: true, ...extra });
const link = (ants, sups, extra = {}) => ({
    coords: sups.map((s) => [45 + s / 1000, 5 + s / 1000]),
    ope: 6,
    syst: 0,
    band: BAND_18,
    stat: ants.length > 1 ? OK : ALONE,
    lenKm: 10,
    nos_sup: sups,
    nos_ant: ants,
    props: sups.map(() => 4),
    nats: sups.map(() => 21),
    ...extra,
});
const SUPPORTS = Object.fromEntries([1, 2, 3, 4, 5].map((s) => [s, { lat: 45 + s / 1000, lon: 5 + s / 1000, insee: s === 5 ? "2A004" : "70550" }]));
const snap = (month, antennas, links) => ({
    month,
    date: `${month.slice(0, 4)}-${month.slice(4)}-01`,
    refs: { exploitants: { 6: "Orange", 137: "Bouygues" } },
    communes: { 70550: "Vesoul", "2A004": "Ajaccio" },
    supports: SUPPORTS,
    antennas,
    links,
});

// Mois 1 : 10-11 (liaison), 20-21 (liaison), 30 seule, 40-41 (liaison).
const before = snap("202609", [ant(10, 1), ant(11, 2), ant(20, 1), ant(21, 3), ant(30, 4), ant(40, 1), ant(41, 5)], [
    link([10, 11], [1, 2]),
    link([20, 21], [1, 3]),
    link([30], [4]),
    link([40, 41], [1, 5]),
]);
// Mois 2 : 10-11 passe en 23 GHz et 11 monte à 25 m ; 20-21 démontée ; 30 trouve
// son vis-à-vis 31 ; 41 remplacée par 42 ; 50-51 nouvelle.
const after = snap("202610", [
    ant(10, 1, { bands: BAND_23 }),
    ant(11, 2, { bands: BAND_23, h: 25 }),
    ant(30, 4),
    ant(31, 3),
    ant(40, 1),
    ant(42, 5),
    ant(50, 2),
    ant(51, 5),
], [
    link([10, 11], [1, 2], { band: BAND_23 }),
    link([30, 31], [4, 3]),
    link([40, 42], [1, 5]),
    link([50, 51], [2, 5]),
]);

test("la clé d'une liaison est celle de ses antennes triées", () => {
    assert.equal(linkKey([11, 10]), "10_11");
    assert.equal(linkKey([30]), "30_");
});

test("liaisons ajoutées, démontées et modifiées", () => {
    const d = diffSnapshots(before, after);
    const byKey = Object.fromEntries(d.links.map((l) => [l.key, l]));
    assert.deepEqual(d.totals, { added: 1, removed: 1, modified: 3 });
    assert.equal(byKey["50_51"].kind, "added");
    assert.equal(byKey["20_21"].kind, "removed");
    // La liaison démontée garde ses coordonnées et son exploitant d'avant.
    assert.deepEqual(byKey["20_21"].coords, before.links[1].coords);
    assert.equal(byKey["20_21"].ope, 6);
    assert.deepEqual(byKey["10_11"].changes, [
        ["band", BAND_18, BAND_23],
        ["h", 20, 25],
    ]);
    assert.deepEqual(byKey["30_31"].changes[0], ["pairing", "unresolved", "resolved"]);
    assert.deepEqual(byKey["30_31"].prevKeys, ["30_"]);
    assert.deepEqual(byKey["40_42"].changes[0], ["pairing", "resolved", "repaired"]);
    // Les anciennes clés remplacées ne comptent pas comme démontées.
    assert.equal(byKey["30_"], undefined);
    assert.equal(byKey["40_41"], undefined);
    assert.deepEqual(byKey["50_51"].insee, ["70550", "2A004"]);
    assert.equal(d.exploitants[6], "Orange");
    assert.equal(d.communes["2A004"], "Ajaccio");
});

test("antennes ajoutées, retirées et modifiées", () => {
    const d = diffSnapshots(before, after);
    assert.deepEqual(d.antennas.added.map((a) => a[0]).sort((a, b) => a - b), [31, 42, 50, 51]);
    assert.deepEqual(d.antennas.removed.map((a) => a[0]).sort((a, b) => a - b), [20, 21, 41]);
    const mod = Object.fromEntries(d.antennas.modified);
    assert.deepEqual(mod[11], [
        ["h", 20, 25],
        ["bands", BAND_18, BAND_23],
    ]);
    assert.deepEqual(mod[30], [["peer", null, 3]]);
});

test("l'historique replie les diffs : premier et dernier mois, changements datés, retours", () => {
    const third = snap("202611", [...after.antennas, ant(20, 1)], [...after.links, link([20], [1])]);
    const history = initHistory("202609", before.date, antennaStates(before), before.refs.exploitants);
    applyDiff(history, diffSnapshots(before, after));
    applyDiff(history, diffSnapshots(after, third));
    const a = history.antennas;
    assert.deepEqual(history.months, ["202609", "202610", "202611"]);
    assert.equal(a[10].f, "202609");
    assert.equal(a[10].l, "202611");
    assert.deepEqual(a[11].c, [
        ["202610", "h", 20, 25],
        ["202610", "bands", BAND_18, BAND_23],
    ]);
    assert.equal(a[21].l, "202609");
    assert.deepEqual(a[21].c, [["202610", "gone"]]);
    assert.equal(a[50].f, "202610");
    // 20 revient seule : retour daté et vis-à-vis perdu.
    assert.equal(a[20].l, "202611");
    assert.deepEqual(a[20].c, [["202610", "gone"], ["202611", "back"], ["202611", "peer", 3, null]]);
    assert.throws(() => applyDiff(history, diffSnapshots(before, after)), /attend 202609/);

    const bySup = antennasBySupport(history);
    assert.deepEqual([...bySup.get(1)].sort((x, y) => x - y), [10, 20, 40]);
    const s = supportHistory({ ...history, bySupport: bySup }, 3);
    assert.equal(s.depuis, "202609");
    assert.match(s.texte_depuis, /premier export importé \(09\/2026\)/);
    const a21 = s.antennes.find((x) => x.id === 21);
    assert.equal(a21.presente, false);
    assert.equal(a21.dernier_mois, "202609");
    assert.equal(s.antennes[0].presente, true, "les antennes présentes d'abord");
    assert.equal(supportHistory({ ...history, bySupport: bySup }, 999), null);
});

test("départements : métropole, Corse et outre-mer", () => {
    assert.equal(departmentOf("70550"), "70");
    assert.equal(departmentOf("01053"), "01");
    assert.equal(departmentOf("2A004"), "2A");
    assert.equal(departmentOf("2b033"), "2B");
    assert.equal(departmentOf("97411"), "974");
    assert.equal(departmentOf("98818"), "988");
    assert.equal(departmentOf(""), null);
    assert.deepEqual([...parseDepartments("70|2a,974")], ["70", "2A", "974"]);
    assert.deepEqual([...parseDepartments("20")], ["2A", "2B"]);
    assert.equal(parseDepartments("xx|7"), null);
    assert.equal(parseDepartments(null), null);
});

test("filtres du diff : exploitant, bande, département, nature", () => {
    const d = diffSnapshots(before, after);
    assert.equal(filterDiffLinks(d, { ops: new Set([137]) }).length, 0);
    assert.equal(filterDiffLinks(d, { bandCode: BAND_23 }).length, 1);
    assert.deepEqual(
        filterDiffLinks(d, { deps: new Set(["2A"]) }).map((l) => l.key),
        ["40_42", "50_51"],
    );
    const overlay = overlayResponse(d, {}, { west: 0, east: 1, north: 1, south: 0 });
    assert.equal(overlay.liens.length, 0);
    assert.deepEqual(overlay.totals, d.totals);
    const all = overlayResponse(d, {}, null);
    const removed = all.liens.find((l) => l.kind === "removed");
    assert.match(removed.texte[0], /^Démontée : Orange · FH 18 GHz · Vesoul \(70\) ↔ Vesoul \(70\) · 10 km$/);
});

test("entrée de flux : liens vers la carte au bon mois", () => {
    const d = diffSnapshots(before, after);
    const e = feedEntry(d, { ops: null, deps: null }, { baseUrl: "https://carte-fh.fr", filterKey: "" });
    assert.equal(e.title, "10/2026 : 1 liaison ajoutée, 1 démontée");
    assert.equal(e.updated, "2026-10-01T00:00:00Z");
    assert.match(e.link, /^https:\/\/carte-fh\.fr\/\?vue=[\d.]+,[\d.]+,\d+&date=202610&nouveautes=1$/);
    // La liaison démontée renvoie au mois précédent, où elle existe encore.
    assert.match(e.html, /date=202609&amp;no_sup_init=1&amp;nouveautes=1/);
    assert.equal(feedEntry(d, { ops: new Set([137]), deps: null }, { baseUrl: "", filterKey: "op-137" }), null);
    assert.equal(zoomForSpan(0.01), 13);
    assert.equal(zoomForSpan(10), 5);
});

test("libellés des changements", () => {
    assert.equal(changeText(["h", 20, 25.5]), "hauteur : 20 → 25,5 m");
    assert.equal(changeText(["active", false, true]), "activée");
    assert.equal(changeText(["adm", 6, 137], { 6: "Orange", 137: "Bouygues" }), "exploitant : Orange → Bouygues");
    assert.equal(changeText(["peer", null, 12]), "vis-à-vis : aucun → support 12");
});
