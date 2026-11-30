import assert from "node:assert/strict";
import { test } from "node:test";
import { readShareParams } from "../shareParams.js";

const MONTHS = ["202609", "202610"];

test("un lien complet est relu tel quel", () => {
    const init = readShareParams(
        { zone: "fr_974", op_init: "6|137", no_sup_init: "477586", date: "202609", vue: "-21.11520,55.53640,12", nouveautes: "1" },
        MONTHS,
    );
    assert.deepEqual(init, { zone: "fr_974", opInit: "6|137", noSupInit: 477586, date: "202609", view: [-21.1152, 55.5364, 12], changes: true });
});

test("sans paramètre : métropole et état par défaut", () => {
    assert.deepEqual(readShareParams({}, MONTHS), { zone: "fr_metro", opInit: null, noSupInit: null, date: null, view: null, changes: false });
});

test("les valeurs inconnues ou mal formées sont ignorées", () => {
    const init = readShareParams(
        { zone: "uk", op_init: "6|<script>", no_sup_init: "12a", date: "201001", vue: "48.8,2.3,25" },
        MONTHS,
    );
    assert.deepEqual(init, { zone: "fr_metro", opInit: null, noSupInit: null, date: null, view: null, changes: false });
});

test("une vue hors limites est ignorée", () => {
    for (const vue of ["91,2,10", "45,181,10", "45,2,3", "45;2;10"]) {
        assert.equal(readShareParams({ vue }, MONTHS).view, null, vue);
    }
});
