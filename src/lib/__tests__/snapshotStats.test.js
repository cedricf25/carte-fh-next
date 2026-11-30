import assert from "node:assert/strict";
import { test } from "node:test";
import { STAT } from "../fhPairing.js";
import { computeStats, median, primaryBand } from "../snapshotStats.js";
import { OTHERS, bandShareSeries, niceTicks, operatorSeries, splitOnGaps, topOperators, yearTicks } from "../statsSeries.js";

const BAND_18 = 1 << 10;
const BAND_80 = 1 << 15;
const PAIRED_ON = STAT.RESOLVED | STAT.ACTIVE;
const PAIRED_OFF = STAT.RESOLVED | STAT.INACTIVE;
const ALONE = STAT.UNRESOLVED | STAT.ACTIVE;

const link = (ope, band, stat, lenKm) => ({ ope, band, stat, lenKm });

const snapshot = {
    month: "202610",
    date: "2026-10-31",
    refs: { exploitants: { 6: "ORANGE", 137: "FREE MOBILE" } },
    antennas: new Array(10).fill({}),
    links: [
        link(6, BAND_18, PAIRED_ON, 10),
        link(6, BAND_18 | BAND_80, PAIRED_OFF, 2),
        link(137, BAND_80, PAIRED_ON, 1),
        link(137, BAND_80, PAIRED_ON, 3),
        link(137, BAND_18, ALONE, 3),
        link(99, 1, ALONE, 3),
    ],
};

test("bande principale : la plus haute, « Autres » seulement si seule", () => {
    assert.equal(primaryBand(BAND_18), 10);
    assert.equal(primaryBand(BAND_18 | BAND_80 | 1), 15);
    assert.equal(primaryBand(1), 0);
    assert.equal(primaryBand(0), 0);
});

test("médiane", () => {
    assert.equal(median([]), null);
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([4, 1, 2, 3]), 2.5);
});

test("statistiques d'un instantané", () => {
    const s = computeStats(snapshot);
    assert.equal(s.month, "202610");
    assert.equal(s.antennas, 10);
    assert.equal(s.links, 4);
    assert.equal(s.unpaired, 2);
    assert.equal(s.pairingRate, 0.8);
    assert.equal(s.activeShare, 0.75);
    assert.equal(s.totalKm, 16);
    assert.equal(s.meanKm, 4);
    assert.equal(s.medianKm, 2.5);

    const [first, second, third] = s.operators;
    assert.deepEqual(first, { id: 6, name: "ORANGE", links: 2, km: 12, active: 1, unpaired: 0, meanKm: 6 });
    assert.deepEqual(second, { id: 137, name: "FREE MOBILE", links: 2, km: 4, active: 2, unpaired: 1, meanKm: 2 });
    // Un exploitant absent des références garde un nom lisible.
    assert.equal(third.name, "Exploitant 99");
    assert.equal(third.links, 0);
    assert.equal(third.meanKm, null);

    assert.deepEqual(s.bands, [
        { bit: 10, label: "18 GHz", links: 1, meanKm: 10, medianKm: 10 },
        { bit: 15, label: "70/80 GHz", links: 3, meanKm: 2, medianKm: 2 },
    ]);
});

test("instantané vide", () => {
    const s = computeStats({ month: "201505", date: "2015-06-02", refs: {}, antennas: [], links: [] });
    assert.equal(s.links, 0);
    assert.equal(s.pairingRate, null);
    assert.equal(s.meanKm, null);
    assert.deepEqual(s.operators, []);
});

const month = (m, operators, bands = [], links = 0) => ({ month: m, operators, bands, links });

test("principaux exploitants classés à leur pic, le reste dans « Autres »", () => {
    const series = [
        month("201505", [
            { id: 1, name: "A", links: 50 },
            { id: 2, name: "B", links: 5 },
            { id: 3, name: "C", links: 20 },
        ]),
        month("202610", [
            { id: 2, name: "B2", links: 60 },
            { id: 3, name: "C", links: 10 },
        ]),
    ];
    assert.deepEqual(topOperators(series, 2), [
        { id: 2, name: "B2" },
        { id: 1, name: "A" },
    ]);
    const { rows } = operatorSeries(series, 2);
    assert.deepEqual(rows[0].values, { 1: 50, 2: 5, [OTHERS]: 20 });
    assert.deepEqual(rows[1].values, { 1: 0, 2: 60, [OTHERS]: 10 });
});

test("parts de bandes, une bande absente un mois vaut 0", () => {
    const series = [
        month("201505", [], [{ bit: 10, label: "18 GHz", links: 4 }], 4),
        month("202610", [], [{ bit: 10, label: "18 GHz", links: 1 }, { bit: 15, label: "70/80 GHz", links: 3 }], 4),
    ];
    const { bands, rows } = bandShareSeries(series);
    assert.deepEqual(bands.map((b) => b.bit), [10, 15]);
    assert.deepEqual(rows[0].values, { 10: 1, 15: 0 });
    assert.deepEqual(rows[1].values, { 10: 0.25, 15: 0.75 });
});

test("tronçons : les mois non consécutifs sont séparés", () => {
    assert.deepEqual(splitOnGaps(["202608", "202609", "202610"]), { solid: [[0, 1, 2]], gaps: [] });
    assert.deepEqual(splitOnGaps(["201912", "202001", "202609", "202610"]), {
        solid: [
            [0, 1],
            [2, 3],
        ],
        gaps: [[1, 2]],
    });
    assert.deepEqual(splitOnGaps([]), { solid: [], gaps: [] });
});

test("graduations rondes", () => {
    assert.deepEqual(niceTicks(46653), [0, 20000, 40000, 60000]);
    assert.deepEqual(niceTicks(0.92), [0, 0.25, 0.5, 0.75, 1]);
    assert.deepEqual(niceTicks(0), [0, 1]);
});

test("années graduées", () => {
    const t = (y, m) => Date.UTC(y, m - 1, 15);
    assert.deepEqual(yearTicks(t(2015, 5), t(2026, 10), 6), [2016, 2018, 2020, 2022, 2024, 2026]);
    assert.deepEqual(yearTicks(t(2025, 1), t(2026, 10), 6), [2026]);
    assert.deepEqual(yearTicks(t(2026, 9), t(2026, 10), 6), []);
});
