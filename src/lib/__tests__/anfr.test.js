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

test("exports data.gouv.fr : un par mois, plus récent d'abord, URL hors jeu ignorée", async () => {
    const { listExports, ALLOWED_PREFIX } = await import("../anfrExports.js");
    const r = (folder, name, filesize, prefix = ALLOWED_PREFIX) => ({ url: `${prefix}${folder}/${name}`, filesize });
    const exports = listExports([
        r("20261106-083007", "20261031-export-etalab-data.zip", 65e6),
        r("20261106-083015", "20261031-export-etalab-ref.zip", 4810),
        r("20261006-082445", "20260930-export-etalab-data.zip", 66e6),
        r("20261006-082451", "20260930-export-etalab-ref.zip", 4805),
        r("20261206-080000", "20261130-export-etalab-data.zip", 65e6, "https://example.com/"),
    ]);
    assert.deepEqual(
        exports.map((e) => [e.month, e.date]),
        [
            ["202610", "2026-10-31"],
            ["202609", "2026-09-30"],
        ],
    );
});

test("exports anciens : noms variés, date JJMMAAAA, données mal nommées, référence empruntée", async () => {
    const { listExports, ALLOWED_PREFIX } = await import("../anfrExports.js");
    const r = (folder, name, filesize) => ({ url: `${ALLOWED_PREFIX}${folder}/${name}`, filesize });
    const exports = listExports([
        // début de mois : décrit le mois précédent
        r("20150603-100818", "20150602_DATA.zip", 21.9e6),
        r("20150603-100248", "20150602_Tables_de_reference.zip", 4102),
        r("20180605-135826", "31052018_Export_Etalab_Data.zip", 32.2e6),
        r("20180605-135833", "31052018_Export_Etalab_Ref.zip", 4000),
        // mars 2018 : les données portent le nom « Ref »
        r("20180306-112215", "20180228_Export_Etalab_Ref.zip", 31.1e6),
        r("20180306-111007", "Export_Etalab_Ref.zip", 4000),
        // sans date dans le nom : celle de la mise en ligne
        r("20200106-114948", "tables-supports-antennes-emetteurs-bandes-janvier-2020.zip", 41.9e6),
    ]);
    const byMonth = Object.fromEntries(exports.map((e) => [e.month, e]));
    assert.deepEqual(Object.keys(byMonth).sort(), ["201505", "201802", "201805", "201912"]);
    assert.equal(byMonth["201805"].date, "2018-05-31");
    assert.match(byMonth["201802"].dataUrl, /20180228_Export_Etalab_Ref\.zip$/);
    assert.equal(byMonth["201912"].refMonth, "201805", "référence du mois le plus proche");
});
