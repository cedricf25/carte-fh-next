import assert from "node:assert/strict";
import { test } from "node:test";
import { FH_BANDS, bandCenterGhz } from "../fhBands.js";
import { boundedFloat, boundsParam, intSet, monthParam } from "../requestParams.js";

const params = (q) => new URLSearchParams(q);

test("emprise : les quatre bords ou rien", () => {
    assert.deepEqual(boundsParam(params("west=1&east=2.5&north=48&south=-3")), { west: 1, east: 2.5, north: 48, south: -3 });
    assert.equal(boundsParam(params("west=1&east=2&north=48")), null);
    assert.equal(boundsParam(params("west=a&east=2&north=48&south=47")), null);
});

test("nombre borné", () => {
    assert.equal(boundedFloat("1.5", 0, 2), 1.5);
    assert.equal(boundedFloat("3", 0, 2), null);
    assert.equal(boundedFloat("", 0, 2), null);
});

test("listes et mois", () => {
    assert.deepEqual([...intSet("6|137|x")], [6, 137]);
    assert.equal(intSet(null), null);
    assert.equal(monthParam("202610"), "202610");
    assert.equal(monthParam("2026-10"), null);
});

test("centre des bandes, arrondi", () => {
    const centers = Object.fromEntries(FH_BANDS.map((b) => [b.label, bandCenterGhz(b)]));
    assert.equal(centers.Autres, null);
    assert.equal(centers["1,4 GHz"], 1.45);
    assert.equal(centers["6 GHz"], 6.5125);
    assert.equal(centers["18 GHz"], 18.7);
});
