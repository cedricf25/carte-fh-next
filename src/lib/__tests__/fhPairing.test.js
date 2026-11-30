import assert from "node:assert/strict";
import { test } from "node:test";
import { bearingDeg, destinationPoint } from "../geo.js";
import { STAT, pairAntennas } from "../fhPairing.js";
import { queryLinks, segmentIntersects } from "../linksQuery.js";

const BAND_18 = 1 << 10;
const BAND_23 = 1 << 11;

function antenna(id, sup, lat, lon, az, extra = {}) {
    return { id, sup, adm: 6, syst: 0, lat, lon, az, bands: BAND_18, active: true, tpo: 4, nat: 21, ...extra };
}

// Deux antennes à 10 km qui se font face.
const [latB, lonB] = destinationPoint(45, 5, 60, 10);
const facing = () => [antenna(1, 100, 45, 5, 60), antenna(2, 200, latB, lonB, bearingDeg(latB, lonB, 45, 5))];

test("deux antennes qui se font face forment une liaison", () => {
    const links = pairAntennas(facing());
    assert.equal(links.length, 1);
    assert.deepEqual(links[0].nos_ant, [1, 2]);
    assert.equal(links[0].stat, STAT.RESOLVED | STAT.ACTIVE);
    assert.ok(Math.abs(links[0].lenKm - 10) < 0.01);
});

test("pas de liaison entre exploitants, bandes ou visées différents", () => {
    const [a, b] = facing();
    for (const other of [{ ...b, adm: 137 }, { ...b, bands: BAND_23 }, { ...b, az: b.az + 20 }]) {
        const links = pairAntennas([a, other]);
        assert.equal(links.filter((l) => l.stat & STAT.RESOLVED).length, 0);
        assert.equal(links.length, 2, "chaque antenne reste seule");
    }
});

test("une antenne sans vis-à-vis est tracée dans son azimut", () => {
    const [a] = facing();
    const [link] = pairAntennas([{ ...a, active: false }]);
    assert.equal(link.stat, STAT.UNRESOLVED | STAT.INACTIVE);
    assert.ok(Math.abs(bearingDeg(...link.coords[0], ...link.coords[1]) - 60) < 0.1);
});

test("une antenne n'appartient qu'à une liaison : la meilleure visée l'emporte", () => {
    const [a, b] = facing();
    const [latC, lonC] = destinationPoint(45, 5, 61.5, 10.5);
    const c = antenna(3, 300, latC, lonC, bearingDeg(latC, lonC, 45, 5));
    const resolved = pairAntennas([a, b, c]).filter((l) => l.stat & STAT.RESOLVED);
    assert.equal(resolved.length, 1);
    assert.deepEqual(resolved[0].nos_ant, [1, 2]);
});

test("intersection segment / emprise", () => {
    const b = { west: 0, east: 1, south: 0, north: 1 };
    assert.equal(segmentIntersects(-1, 0.5, 2, 0.5, b), true, "traverse sans extrémité dedans");
    assert.equal(segmentIntersects(2, 2, 3, 3, b), false);
});

test("queryLinks : supports et liaisons dans l'emprise, filtres d'exploitant et de bande", () => {
    const links = pairAntennas(facing());
    const supports = { 100: { lat: 45, lon: 5, tpo: 4 }, 200: { lat: latB, lon: lonB, tpo: 4 } };
    const bounds = { west: 4.9, east: 5.05, south: 44.95, north: 45.1 };
    const base = { ops: new Set([6]), bandCode: null, status: 15, props: null, nats: null, limit: 300, zoom: 12, bounds };
    const r = queryLinks({ links, supports }, base);
    assert.deepEqual(Object.keys(r.liens), ["1_2"]);
    assert.ok(r.supports.s100, "support dans l'emprise");
    assert.ok(!r.supports.s200, "support hors emprise");
    assert.equal(Object.keys(queryLinks({ links, supports }, { ...base, ops: new Set([137]) }).liens).length, 0);
    assert.equal(Object.keys(queryLinks({ links, supports }, { ...base, bandCode: BAND_23 }).liens).length, 0);
});
