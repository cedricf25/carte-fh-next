import assert from "node:assert/strict";
import { test } from "node:test";
import { addMobileSite, compactMobileSites, linkOnMobileSite, mobileSitesDetail, mobileTechMask, techNames } from "../mobileSites.js";
import { supportDetail } from "../supportDetail.js";

test("libellés des réseaux mobiles publics, de 2015 à 2026", () => {
    assert.deepEqual(techNames(mobileTechMask("GSM 900")), ["2G"]);
    assert.deepEqual(techNames(mobileTechMask("GSM 1800")), ["2G"]);
    assert.deepEqual(techNames(mobileTechMask("UMTS 2100")), ["3G"]);
    assert.deepEqual(techNames(mobileTechMask("LTE 700")), ["4G"]);
    assert.deepEqual(techNames(mobileTechMask("5G NR 3500")), ["5G"]);
    assert.deepEqual(techNames(mobileTechMask(" lte  2600 ")), ["4G"]);
});

test("émetteurs multi-systèmes des anciens exports", () => {
    assert.deepEqual(techNames(mobileTechMask("GSM 900/GSM 1800")), ["2G"]);
    assert.deepEqual(techNames(mobileTechMask("GSM 900/UMTS 2100")), ["2G", "3G"]);
});

test("systèmes écartés : privés, ferroviaire, boucle locale, expérimentations, FH", () => {
    for (const label of ["GSM R", "LTE 2600 P", "LTE 700 P", "BLR LTE 3500", "5G NR 3400-3800 Expe", "5G NR 26 GHz Expe", "LTE 1400 Expe", "5G Broadcast Expe", "FH", "PMR", "", undefined]) {
        assert.equal(mobileTechMask(label), 0, String(label));
    }
});

test("cumul par support et par opérateur, forme compacte et détail", () => {
    const bySupport = new Map();
    addMobileSite(bySupport, 10, 23, mobileTechMask("LTE 800"));
    addMobileSite(bySupport, 10, 23, mobileTechMask("5G NR 3500"));
    addMobileSite(bySupport, 10, 6, mobileTechMask("UMTS 900"));
    addMobileSite(bySupport, 11, 137, 0);
    addMobileSite(bySupport, 12, undefined, 4);
    assert.deepEqual([...bySupport.keys()], [10]);
    const mob = compactMobileSites(bySupport.get(10));
    assert.deepEqual(mob, [
        [6, 2],
        [23, 12],
    ]);
    assert.deepEqual(mobileSitesDetail(mob, { 23: "ORANGE" }), [
        { adm: 6, nom: "6", techs: ["3G"] },
        { adm: 23, nom: "ORANGE", techs: ["4G", "5G"] },
    ]);
    assert.deepEqual(mobileSitesDetail(undefined), []);
});

test("liaison avec une extrémité sur un site mobile, instantané ancien sans `mob`", () => {
    const supports = { 1: { mob: [[23, 4]] }, 2: {}, 3: { mob: [] } };
    assert.equal(linkOnMobileSite({ nos_sup: [2, 1] }, supports), true);
    assert.equal(linkOnMobileSite({ nos_sup: [2, 3] }, supports), false);
    assert.equal(linkOnMobileSite({ nos_sup: [9] }, supports), false);
});

test("fiche support : sites_mobiles, vide pour un instantané sans le champ", () => {
    const refs = { exploitants: { 23: "ORANGE", 137: "SFR" }, proprietaires: {}, typesAntenne: {} };
    const base = { lat: 45, lon: 5, adr: "", cp: "", insee: "", tpo: 0, nat: 0, h: 30 };
    const mob = [
        [23, 12],
        [137, 4],
    ];
    const snapshot = { month: "202610", refs, communes: {}, supports: { 1: { ...base, mob }, 2: base } };
    const options = { ops: null, bandCode: null, status: null, withAntennas: false };
    assert.deepEqual(supportDetail(snapshot, 1, options).sites_mobiles, [
        { adm: 23, nom: "ORANGE", techs: ["4G", "5G"] },
        { adm: 137, nom: "SFR", techs: ["4G"] },
    ]);
    assert.deepEqual(supportDetail(snapshot, 2, options).sites_mobiles, []);
});
