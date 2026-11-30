import assert from "node:assert/strict";
import { test } from "node:test";
import { bearingDeg, destinationPoint } from "../geo.js";
import { STAT } from "../fhPairing.js";
import { buildSupportIndex, connectedNetwork, mainOperator } from "../networkGraph.js";
import { buildOrphanIndex, candidateScore, findOrphanCandidates } from "../orphanCandidates.js";
import { createGrid } from "../spatialGrid.js";
import { linksToGeoJson } from "../linksGeoJson.js";

const RESOLVED = STAT.RESOLVED | STAT.ACTIVE;
const link = (ope, a, b, lenKm = 10) => ({
    coords: [
        [45, 5],
        [45.1, 5.1],
    ],
    ope,
    syst: 0,
    band: 1024,
    stat: RESOLVED,
    lenKm,
    nos_sup: [a, b],
    nos_ant: [a * 10, b * 10],
});

// Chaîne Bouygues 1-2-3-4, une branche SFR 2-5, une antenne seule sur 6.
const LINKS = [
    link(6, 1, 2),
    link(6, 2, 3),
    link(6, 3, 4),
    link(137, 2, 5),
    { ...link(6, 6, 6), stat: STAT.UNRESOLVED | STAT.ACTIVE, nos_sup: [6], nos_ant: [60] },
];

test("le réseau connexe suit les supports d'un même exploitant", () => {
    const idx = buildSupportIndex(LINKS);
    const net = connectedNetwork(idx, 1, new Set([6]));
    assert.equal(net.links.length, 3);
    assert.deepEqual([...net.supports].sort(), [1, 2, 3, 4]);
    assert.equal(net.km, 30);
    assert.equal(net.truncated, false);
    assert.equal(connectedNetwork(idx, 2, new Set([137])).links.length, 1);
    assert.equal(connectedNetwork(idx, 6, new Set([6])).links.length, 0, "les antennes seules ne comptent pas");
});

test("le réseau connexe est tronqué au-delà de la limite, au plus près du départ", () => {
    const net = connectedNetwork(buildSupportIndex(LINKS), 1, new Set([6]), { maxLinks: 2 });
    assert.equal(net.truncated, true);
    assert.deepEqual(
        net.links.map((l) => l.nos_sup),
        [
            [1, 2],
            [2, 3],
        ],
    );
});

test("l'exploitant par défaut est le plus présent sur le support", () => {
    const idx = buildSupportIndex([...LINKS, link(137, 2, 7), link(137, 2, 8)]);
    assert.equal(mainOperator(idx, 2), 137);
    assert.equal(mainOperator(idx, 99), null);
});

test("la grille renvoie les éléments du cône de visée", () => {
    const pts = [[45, 5], [...destinationPoint(45, 5, 90, 50)], [...destinationPoint(45, 5, 270, 50)]];
    const grid = createGrid(pts, (p) => p, 0.05);
    const hits = grid.alongRay(45, 5, 90, 100, 5);
    assert.ok(hits.includes(pts[1]));
    assert.ok(!hits.includes(pts[2]));
    assert.equal(grid.near(45, 5, 1).length, 1);
});

// Antenne orpheline sur le support 1 ; vis-à-vis à 20 km avec 5° d'erreur de visée.
function orphanSnapshot() {
    const [lat2, lon2] = destinationPoint(45, 5, 60, 20);
    const back = bearingDeg(lat2, lon2, 45, 5);
    const ant = (id, sup, az, extra = {}) => ({ id, sup, adm: 6, syst: 0, az, bands: 1024, active: true, ...extra });
    return {
        supports: { 1: { lat: 45, lon: 5 }, 2: { lat: lat2, lon: lon2 } },
        antennas: [ant(1, 1, 64), ant(2, 2, back), ant(3, 2, back, { adm: 137 }), ant(4, 2, back, { bands: 2048 }), ant(5, 2, back + 40), ant(6, 2, back)],
        // L'antenne 6 est déjà appariée ailleurs.
        links: [{ ...link(6, 2, 9), nos_ant: [6, 99] }],
    };
}

test("les vis-à-vis probables sont classés et leurs pénalités expliquées", () => {
    const res = findOrphanCandidates(buildOrphanIndex(orphanSnapshot()), 1);
    const ids = res.candidates.map((c) => c.antenna.id);
    assert.deepEqual(ids, [2, 6, 3], "même exploitant orphelin, puis déjà apparié, puis autre exploitant");
    assert.ok(!ids.includes(4), "bandes sans rien de commun");
    assert.ok(!ids.includes(5), "visée trop éloignée");
    const best = res.candidates[0];
    assert.ok(Math.abs(best.errA - 4) < 0.1);
    assert.ok(best.score > 80 && best.score < 100);
    assert.equal(best.details.find((d) => d.critere === "Exploitant").penalite, 0);
    assert.equal(findOrphanCandidates(buildOrphanIndex(orphanSnapshot()), 12345), null);
});

test("une bande inconnue n'exclut pas mais pénalise", () => {
    const a = { id: 1, sup: 1, adm: 6, syst: 0, az: 90, bands: 1, lat: 45, lon: 5 };
    const [lat, lon] = destinationPoint(45, 5, 90, 10);
    const b = { id: 2, sup: 2, adm: 6, syst: 0, az: bearingDeg(lat, lon, 45, 5), bands: 1024, lat, lon, paired: false };
    const s = candidateScore(a, b);
    assert.equal(s.details.find((d) => d.critere === "Bande").penalite, 5);
});

test("l'export GeoJSON donne des lignes [lon, lat] avec leurs propriétés", () => {
    const geo = linksToGeoJson(
        {
            "10_20": {
                coords: [
                    [45, 5],
                    [45.1, 5.1],
                ],
                ope: 6,
                syst: 0,
                band: 1024 | 2048,
                stat: RESOLVED,
                nos_sup: [1, 2],
                nos_ant: [10, 20],
            },
            "30_": {
                coords: [
                    [45, 5],
                    [45.02, 5],
                ],
                ope: 137,
                syst: 2,
                band: 1,
                stat: STAT.UNRESOLVED | STAT.INACTIVE,
                nos_sup: [3],
                nos_ant: [30],
            },
        },
        { refs: { exploitants: { 6: "BOUYGUES TELECOM" } }, month: "202610" },
    );
    assert.equal(geo.type, "FeatureCollection");
    const [f1, f2] = geo.features;
    assert.deepEqual(f1.geometry.coordinates[0], [5, 45]);
    assert.equal(f1.properties.exploitant, "BOUYGUES TELECOM");
    assert.deepEqual(f1.properties.bandes, ["18 GHz", "23 GHz"]);
    assert.ok(f1.properties.longueur_km > 13 && f1.properties.longueur_km < 14);
    assert.equal(f2.properties.resolue, false);
    assert.equal(f2.properties.longueur_km, null);
    assert.equal(f2.properties.exploitant, "137");
});
