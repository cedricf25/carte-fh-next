import assert from "node:assert/strict";
import { test } from "node:test";
import { dmsToDecimal, fixEncoding, parseDate, parseNumber, splitLine, systemCode } from "../anfrParse.js";
import { bandMask } from "../fhBands.js";

test("décimales à virgule et champs vides", () => {
    assert.equal(parseNumber("150,4"), 150.4);
    assert.equal(parseNumber(""), null);
    assert.equal(parseNumber("abc"), null);
});

test("dates jj/mm/aaaa", () => {
    assert.equal(parseDate("26/07/1996"), Date.UTC(1996, 6, 26));
    assert.equal(parseDate(""), null);
});

test("coordonnées DMS, hémisphères sud et ouest négatifs", () => {
    assert.ok(Math.abs(dmsToDecimal("45", "41", "43", "N") - 45.695278) < 1e-6);
    assert.ok(Math.abs(dmsToDecimal("0", "20", "57", "W") + 0.349167) < 1e-6);
});

test("ligne saisie en UTF-8 dans un fichier latin1", () => {
    const utf8ReadAsLatin1 = Buffer.from("montée", "utf8").toString("latin1");
    assert.equal(fixEncoding(utf8ReadAsLatin1), "montée");
    assert.equal(fixEncoding("montée"), "montée");
    assert.deepEqual(splitLine("a;b\r"), ["a", "b"]);
});

test("systèmes retenus", () => {
    assert.equal(systemCode("FH"), 0);
    assert.equal(systemCode("FH ABI"), 1);
    assert.equal(systemCode("BLR 3 GHZ"), 2);
    assert.equal(systemCode("LTE 800"), null);
});

test("bandes FH selon l'unité", () => {
    assert.equal(bandMask(6700, 7075, "M"), 1 << 5);
    assert.equal(bandMask(18.4, 18.6, "G"), 1 << 10);
    assert.equal(bandMask(71, 76, "G"), 1 << 15);
    assert.equal(bandMask(42, 43, "G"), 1);
    assert.equal(bandMask(null, null, "G"), 1);
});

test("exports data.gouv.fr : paires complètes, plus récente d'abord, URL hors jeu ignorée", async () => {
    const { listExports, ALLOWED_PREFIX } = await import("../anfrExports.js");
    const r = (stamp, kind, modified = "2026-11-06T08:30:15Z", prefix = ALLOWED_PREFIX) => ({
        url: `${prefix}20261106-083015/${stamp}-export-etalab-${kind}.zip`,
        last_modified: modified,
    });
    const exports = listExports([
        r("20260930", "data"),
        r("20260930", "ref"),
        r("20261031", "data"),
        r("20261031", "ref"),
        r("20261130", "data"),
        r("20261231", "data", undefined, "https://example.com/"),
        r("20261231", "ref", undefined, "https://example.com/"),
    ]);
    assert.deepEqual(
        exports.map((e) => e.month),
        ["202610", "202609"],
    );
    assert.equal(exports[0].date, "2026-10-31");
});
