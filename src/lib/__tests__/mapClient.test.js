import assert from "node:assert/strict";
import { test } from "node:test";
import { extendLine, distanceKm } from "../geo.js";
import { linkDash, linkOpacity, linkWeight, supportRadius } from "../linkStyle.js";
import { feedUrl, linksParams, shareQuery, statusCode, supportParams } from "../mapQuery.js";
import { stepMonth } from "../months.js";
import { ZONES } from "../operatorData.js";
import { buildOperators, initialSelection, selectedOperators, zoneOperators } from "../operators.js";
import { readShareParams } from "../shareParams.js";
import { operatorsByZone, zoneAt } from "../zones.js";

const ops = buildOperators({ 999: "Nouvel exploitant" });

test("les exploitants regroupés partagent un groupe, les autres ont le leur", () => {
    assert.equal(ops.groupOf(21), "21_23");
    assert.equal(ops.groupOf(23), "21_23");
    assert.equal(ops.get("21_23").name, "Orange");
    assert.equal(ops.get("6").color, "#0067ED");
    assert.equal(ops.get("999").name, "Nouvel exploitant");
    // ADM_ID inconnu : groupe créé à la volée, nommé par son numéro.
    assert.equal(ops.get(ops.groupOf(4242)).name, "4242");
});

test("groupe et couleur d'un ADM_ID, même inconnu de la table d'origine", () => {
    assert.equal(ops.groupOfAdm(23).id, "21_23");
    assert.equal(ops.colorOf(23), ops.get("21_23").color);
    assert.equal(ops.groupOfAdm(123456).name, "123456");
    assert.ok(ops.colorOf(123456));
});

test("liste « Autres » d'une zone : exploitants présents, sans ceux de tête ni doublon", () => {
    const list = zoneOperators(ops, "fr_metro", { fr_metro: [6, 21, 23, 2, 186, 247] });
    assert.deepEqual(list.main, ["6", "158_240", "21_23", "137", "39"]);
    assert.deepEqual(list.other, ["2", "186_247"]);
});

test("sélection initiale et ADM_ID envoyés", () => {
    const list = zoneOperators(ops, "fr_metro", { fr_metro: [2] });
    const checked = initialSelection(ops, list, "23|2");
    assert.deepEqual([...checked], ["21_23", "2"]);
    assert.deepEqual(selectedOperators(ops, list, checked, true), { adm: [21, 23, 2], all: false });
    assert.deepEqual(selectedOperators(ops, list, checked, false).adm, [21, 23]);
    const all = initialSelection(ops, list, null);
    assert.equal(selectedOperators(ops, list, all, true).all, true);
    assert.equal(selectedOperators(ops, list, all, false).all, false);
});

const FILTERS = {
    adm: [6, 21, 23],
    bands: 65535,
    active: "any",
    resolved: "yes",
    props: new Set([0, 12]),
    allProps: [0, 12],
    nats: new Set([4]),
    allNats: [0, 4],
    mobileOnly: true,
    limit: 300,
    date: "202610",
};

test("requête des liaisons au contrat de liens.php", () => {
    assert.equal(statusCode("yes", "no"), 6);
    assert.equal(statusCode("any", "any"), 15);
    const q = new URLSearchParams(linksParams(FILTERS, { west: 1, east: 2, north: 48, south: 47, zoom: 9 }));
    assert.equal(q.get("op_liste"), "6|21|23");
    assert.equal(q.get("status"), "13");
    assert.equal(q.get("prop_liste"), null, "tous les propriétaires cochés : pas de filtre");
    assert.equal(q.get("nat_liste"), "4");
    assert.equal(q.get("site_mobile"), "1");
    assert.equal(q.get("north"), "48");
    const s = new URLSearchParams(supportParams(FILTERS, 42));
    assert.equal(s.get("no_sup"), "42");
    assert.equal(s.get("liste_ant"), "1");
});

test("l'adresse partagée se relit à l'identique", () => {
    const q = shareQuery({
        zone: "fr_974",
        center: [-21.1152, 55.5364],
        zoom: 12,
        date: "202609",
        latestMonth: "202610",
        opInit: [6, 137],
        noSup: 477586,
        changes: true,
    });
    const init = readShareParams(Object.fromEntries(new URLSearchParams(q)), ["202609", "202610"]);
    assert.deepEqual(init, { zone: "fr_974", opInit: "6|137", noSupInit: 477586, date: "202609", view: [-21.1152, 55.5364, 12], changes: true });
    assert.equal(shareQuery({ zone: "fr_metro", center: [46, 2], zoom: 6, date: "202610", latestMonth: "202610" }), "zone=fr_metro&vue=46.00000,2.00000,6");
});

test("lien du flux", () => {
    assert.equal(feedUrl(null, "fr_metro"), "/flux");
    assert.equal(feedUrl([6], "fr_9778"), "/flux?op=6&dep=977|978");
});

test("style des liaisons", () => {
    assert.equal(linkDash(5), null);
    assert.equal(linkDash(9), "6,5");
    assert.ok(linkWeight(12, true) > linkWeight(12) && linkWeight(12) > linkWeight(8));
    const link = { nos_sup: [1, 2] };
    assert.equal(linkOpacity(link, "6", null), 1);
    assert.equal(linkOpacity(link, "6", { supports: [2], group: null }), 1);
    assert.equal(linkOpacity(link, "6", { supports: [3], group: null }), 0.22);
    assert.equal(linkOpacity(link, "6", { supports: [3], group: "6" }), 0.6);
    assert.equal(linkOpacity(link, "137", { supports: [2], group: "6" }), 0.22);
    assert.equal(supportRadius(1, 1, 1), 3 + 4 / 90);
    assert.equal(supportRadius(1, 1, 10), 3);
});

test("mois voisins", () => {
    const months = ["202401", "202410", "202501", "202510"];
    assert.equal(stepMonth(months, "202501", -1), "202410");
    assert.equal(stepMonth(months, "202510", 1), "202510");
    assert.equal(stepMonth(months, "202510", -12), "202410");
    assert.equal(stepMonth(months, "209901", -1), "202501");
});

test("outre-mer : exploitants actuels en tête, Digicel gardé pour les mois anciens", () => {
    const list = zoneOperators(ops, "fr_971", { fr_971: [306, 147, 203] });
    assert.equal(list.main[0], "306");
    assert.ok(list.main.includes("162"));
    assert.deepEqual(list.other, ["203"]);
    // Tout groupe de tête doit exister : le panneau en lit la couleur et le libellé.
    for (const zone of Object.keys(ZONES)) {
        for (const id of zoneOperators(ops, zone).main) assert.ok(ops.get(id), `${zone} : ${id}`);
    }
});

test("Wallis-et-Futuna : les deux îles sont dans la zone", () => {
    const snapshot = {
        supports: { 1: { lat: -13.2844, lon: -176.1742 }, 2: { lat: -14.2906, lon: -178.1511 } },
        antennas: [{ adm: 228, sup: 1 }, { adm: 21, sup: 2 }],
    };
    assert.deepEqual(operatorsByZone(snapshot).fr_986, [21, 228]);
});

test("zone visible et prolongation d'une visée", () => {
    assert.equal(zoneAt({ south: 47, west: 6, north: 48, east: 7 }), "fr_metro");
    assert.equal(zoneAt({ south: -60, west: -180, north: 60, east: 180 }), null);
    const p = extendLine([47, 6], [47.01, 6], 20);
    assert.ok(Math.abs(distanceKm(47, 6, ...p) - 20) < 0.01 && p[0] > 47);
});
